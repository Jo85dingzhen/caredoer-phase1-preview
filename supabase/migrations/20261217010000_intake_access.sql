-- Apply after the original schema. Also works if the earlier INSERT grant was skipped.
-- Limit Data API writes to form fields, leaving status, timestamps and IDs to PostgreSQL.
begin;
alter table public.profiles enable row level security;
alter table public.intake_requests enable row level security;
revoke all on table public.profiles, public.intake_requests from public, anon, authenticated;
grant select (id, role, display_name, preferred_language),
      update (display_name, preferred_language) on public.profiles to authenticated;
grant insert (user_id, zip, service, preferred_language, contact_email, contact_phone,
              message, consent, consent_version) on public.intake_requests to anon, authenticated;
grant select (id, user_id, zip, service, preferred_language, contact_email, contact_phone,
              message, consent_version, status, created_at, updated_at),
      update (status) on public.intake_requests to authenticated;

-- Preserve the original owner/staff SELECT and staff-only UPDATE policies.
-- A signed-in submission must be visible to its owner. Guests may not claim a user ID.
alter policy "intakes: consented public insert" on public.intake_requests
  to anon, authenticated
  with check (consent is true and status = 'new' and user_id is not distinct from auth.uid());
notify pgrst, 'reload schema';
commit;
