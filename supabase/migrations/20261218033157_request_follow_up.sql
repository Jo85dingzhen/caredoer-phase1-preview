-- Status history has the same visibility as its request. Notes never do.
begin;
alter table public.intake_requests
  add column status_history jsonb not null default '[]'::jsonb;
grant select (status_history) on public.intake_requests to authenticated;

-- Only the database writes the history. Do not guess earlier transitions on legacy rows.
create function public.record_intake_transition()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.status_history = '[]'::jsonb and old.status <> 'new' then
    new.status_history := jsonb_build_array(
      jsonb_build_object('status',old.status,'at',old.updated_at));
  end if;
  new.status_history := new.status_history ||
    jsonb_build_array(jsonb_build_object('status',new.status,'at',now()));
  return new;
end;
$$;
revoke all on function public.record_intake_transition() from public, anon, authenticated;
create trigger intake_requests_record_transition
before update of status on public.intake_requests
for each row when (old.status is distinct from new.status)
execute function public.record_intake_transition();

-- Separate, append-only notes. A note never changes the status timestamp.
create table public.intake_staff_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.intake_requests(id) on delete cascade,
  author_id uuid default auth.uid() references auth.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 500 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index intake_staff_notes_recent on public.intake_staff_notes(request_id, created_at desc, id desc);
create index intake_staff_notes_author on public.intake_staff_notes(author_id);
alter table public.intake_staff_notes enable row level security;
revoke all on public.intake_staff_notes from public, anon, authenticated;
grant select, insert (id,request_id,body) on public.intake_staff_notes to authenticated;
create policy "staff read notes" on public.intake_staff_notes for select to authenticated
  using ((select public.is_staff()));
create policy "staff add own notes" on public.intake_staff_notes for insert to authenticated
  with check ((select public.is_staff()) and author_id = (select auth.uid()));
notify pgrst, 'reload schema';
commit;
