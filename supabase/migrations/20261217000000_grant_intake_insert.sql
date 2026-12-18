-- Fix found by smoke test on 2026-12-16 against the live Supabase project:
-- anonymous inserts into public.intake_requests failed with HTTP 401 / 42501
-- "permission denied for table intake_requests" because the anon/authenticated
-- roles have no INSERT table privilege (RLS policies alone are not enough).
-- This grants INSERT only. The existing RLS policy still requires
-- consent = true, status = 'new', and user_id null or equal to auth.uid().
-- No SELECT is granted to anon, so submitted requests cannot be read back anonymously.
grant insert on table public.intake_requests to anon, authenticated;
