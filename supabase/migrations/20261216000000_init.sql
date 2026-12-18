-- CareDoDo initial schema. Run in the Supabase SQL editor as a project owner.
-- Never put a service_role key in the static site.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'family' check (role in ('family', 'caredoer', 'staff', 'admin')),
  display_name text,
  preferred_language text,
  created_at timestamptz not null default now()
);

create table public.intake_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  zip text not null check (zip ~ '^[0-9]{5}$'),
  service text,
  preferred_language text,
  contact_email text,
  contact_phone text,
  message text,
  consent boolean not null check (consent = true),
  consent_version text not null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  zip text not null check (zip ~ '^[0-9]{5}$'),
  city text,
  service text,
  status text not null default '待确认' check (status in ('待确认', 'pilot', 'active', 'paused')),
  -- Use an approval reference, not a person's name or other PII.
  approved_by text,
  effective_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zip, service)
);

create index intake_requests_user_id_created_at_idx on public.intake_requests (user_id, created_at desc);
create index service_areas_zip_idx on public.service_areas (zip);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger intake_requests_set_updated_at before update on public.intake_requests for each row execute function public.set_updated_at();
create trigger service_areas_set_updated_at before update on public.service_areas for each row execute function public.set_updated_at();

-- This function deliberately bypasses profile RLS only to answer a role check.
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('staff', 'admin'));
$$;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- This function deliberately bypasses profile RLS only to answer an admin-role check.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'requested_role', 'family');
  insert into public.profiles (id, role)
  values (new.id, case when requested_role = 'caredoer' then 'caredoer' else 'family' end);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- A user may update their display fields but never their own role.
create or replace function public.prevent_profile_role_change()
returns trigger language plpgsql set search_path = public as $$
begin
  -- The SQL Editor runs as the database owner; browser callers must be admins.
  if old.role is distinct from new.role and not public.is_admin() and current_user <> 'postgres' then
    raise exception 'role can only be changed by an administrator';
  end if;
  return new;
end;
$$;
create trigger profiles_prevent_role_change before update on public.profiles for each row execute function public.prevent_profile_role_change();

alter table public.profiles enable row level security;
alter table public.intake_requests enable row level security;
alter table public.service_areas enable row level security;

create policy "profiles: read own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles: update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Roles are intentionally changed only by a project administrator in the SQL Editor.
revoke update on table public.profiles from anon, authenticated;
grant update (display_name, preferred_language) on table public.profiles to authenticated;

create policy "intakes: user reads own" on public.intake_requests for select to authenticated using (user_id = auth.uid());
create policy "intakes: consented public insert" on public.intake_requests for insert to anon, authenticated with check (consent = true and status = 'new' and (user_id is null or user_id = auth.uid()));
create policy "intakes: staff read all" on public.intake_requests for select to authenticated using (public.is_staff());
create policy "intakes: staff update all" on public.intake_requests for update to authenticated using (public.is_staff()) with check (public.is_staff());
revoke update on table public.intake_requests from anon, authenticated;
grant update (status) on table public.intake_requests to authenticated;

-- service_areas contains only operational, non-PII coverage data. Keep names and customer data out of it.
create policy "service areas: public read" on public.service_areas for select to anon, authenticated using (true);
create policy "service areas: admin insert" on public.service_areas for insert to authenticated with check (public.is_admin());
create policy "service areas: admin update" on public.service_areas for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "service areas: admin delete" on public.service_areas for delete to authenticated using (public.is_admin());

-- Limit public PostgREST reads to the non-PII fields used by ZIP lookup.
revoke all on table public.service_areas from anon, authenticated;
grant select (zip, city, service, status, approved_by, effective_date) on table public.service_areas to anon, authenticated;
grant insert, update, delete on table public.service_areas to authenticated;
