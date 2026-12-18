-- Local Supabase only. Run with psql -v ON_ERROR_STOP=1. All fixtures roll back.
begin;
insert into auth.users (id, raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001', '{"requested_role":"admin"}'),
 ('10000000-0000-4000-8000-000000000002', '{"requested_role":"caredoer"}'),
 ('10000000-0000-4000-8000-000000000003', '{}');
update public.profiles set role = 'staff' where id = '10000000-0000-4000-8000-000000000003';

set local role anon;
insert into public.intake_requests (zip, consent, consent_version)
values ('10002',true,'test-guest');
do $$
begin
  begin
    perform id from public.intake_requests;
    raise exception 'Anonymous intake read allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.intake_requests (zip, consent, consent_version) values ('10002',false,'test');
    raise exception 'Missing consent allowed';
  exception when insufficient_privilege or check_violation then null; end;
  begin
    insert into public.intake_requests (zip, consent, consent_version,user_id)
    values ('10002',true,'test','10000000-0000-4000-8000-000000000001');
    raise exception 'Guest attached another user';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
insert into public.intake_requests (user_id,zip,consent,consent_version)
values (auth.uid(),'10002',true,'test-owner');
do $$
begin
  if (select role from public.profiles where id = auth.uid()) is distinct from 'family'
    then raise exception 'Signup role check failed'; end if;
  if (select count(*) from public.intake_requests) <> 1 then raise exception 'Wrong owner visibility'; end if;
  update public.intake_requests set status='closed' where user_id=auth.uid();
  if found then raise exception 'Family updated status'; end if;
  begin
    update public.profiles set role='staff' where id=auth.uid();
    raise exception 'Role escalation allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.intake_requests (user_id,zip,consent,consent_version,status)
      values (auth.uid(),'10002',true,'test','closed');
    raise exception 'Initial status override allowed';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
begin
  if exists (select 1 from public.intake_requests) or (select count(*) from public.profiles) <> 1
    then raise exception 'Cross-account visibility'; end if;
  if (select role from public.profiles where id=auth.uid()) is distinct from 'caredoer'
    then raise exception 'CareDoer signup failed'; end if;
end $$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
do $$
begin
  update public.intake_requests set status='reviewing'
  where user_id='10000000-0000-4000-8000-000000000001';
  if not found then raise exception 'Staff cannot follow up'; end if;
  begin
    update public.intake_requests set contact_phone='test'
    where user_id='10000000-0000-4000-8000-000000000001';
    raise exception 'Staff changed contact fields';
  exception when insufficient_privilege then null; end;
end $$;
-- Staff notes are separate, append-only, and their author is assigned by the database.
insert into public.intake_staff_notes(request_id,body)
select id,'Call Friday' from public.intake_requests where consent_version='test-owner';
do $$
begin
  if (select count(*) from public.intake_staff_notes where author_id=auth.uid()) <> 1
    then raise exception 'Staff note missing'; end if;
  begin
    update public.intake_staff_notes set body='rewritten';
    raise exception 'Staff edited history';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.intake_staff_notes(request_id,body,author_id)
      select id,'spoof','10000000-0000-4000-8000-000000000001' from public.intake_requests;
    raise exception 'Staff spoofed author';
  exception when insufficient_privilege then null; end;
  begin
    update public.intake_requests set status_history='[]';
    raise exception 'History override allowed';
  exception when insufficient_privilege then null; end;
  update public.intake_requests set status='reviewing' where consent_version='test-owner';
end $$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$
begin
  if exists(select 1 from public.intake_staff_notes) then raise exception 'Note exposed to owner'; end if;
  if not exists(select 1 from public.intake_requests
    where jsonb_array_length(status_history)=1 and status_history->0->>'status'='reviewing'
    and status_history::text not like '%Call Friday%') then raise exception 'Invalid history'; end if;
  begin
    insert into public.intake_staff_notes(request_id,body) select id,'test' from public.intake_requests;
    raise exception 'Family created staff note';
  exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$
begin
  begin
    perform body from public.intake_staff_notes;
    raise exception 'Guest read staff notes';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
