-- MEDCALL Medical Campaign Management System
-- Phase 1 Foundation Schema, Normalization, Audit Triggers, and Row Level Security

-- 1. Non-exposed private schema for security helpers and audit triggers
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- 2. Core tables
create table if not exists public.admin_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null default 'ADMIN',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_profiles_full_name_len_chk check (char_length(btrim(full_name)) between 2 and 120),
  constraint admin_profiles_email_format_chk check (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
  constraint admin_profiles_role_chk check (role in ('ADMIN')),
  constraint admin_profiles_email_key unique (email)
);

create index if not exists admin_profiles_active_role_idx
  on public.admin_profiles (id)
  where is_active = true and role = 'ADMIN';

create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  club_name text not null,
  club_code text not null,
  logo_url text,
  address text,
  contact_person text,
  contact_phone text,
  description text,
  status text not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clubs_club_name_len_chk check (char_length(btrim(club_name)) between 2 and 150),
  constraint clubs_club_code_fmt_chk check (club_code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  constraint clubs_logo_url_chk check (logo_url is null or logo_url ~ '^https?://'),
  constraint clubs_address_len_chk check (address is null or char_length(btrim(address)) <= 300),
  constraint clubs_contact_person_len_chk check (contact_person is null or char_length(btrim(contact_person)) <= 120),
  constraint clubs_contact_phone_len_chk check (contact_phone is null or char_length(btrim(contact_phone)) <= 30),
  constraint clubs_description_len_chk check (description is null or char_length(btrim(description)) <= 1000),
  constraint clubs_status_chk check (status in ('ACTIVE', 'INACTIVE')),
  constraint clubs_club_code_key unique (club_code)
);

create unique index if not exists clubs_club_name_lower_uq
  on public.clubs (lower(btrim(club_name)));

create index if not exists clubs_status_created_idx
  on public.clubs (status, created_at desc);

create table if not exists public.sports (
  id uuid primary key default gen_random_uuid(),
  sport_name_en text not null,
  sport_name_ar text not null,
  sport_code text not null,
  description text,
  status text not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sports_name_en_len_chk check (char_length(btrim(sport_name_en)) between 2 and 120),
  constraint sports_name_ar_len_chk check (char_length(btrim(sport_name_ar)) between 2 and 120),
  constraint sports_sport_code_fmt_chk check (sport_code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  constraint sports_description_len_chk check (description is null or char_length(btrim(description)) <= 1000),
  constraint sports_status_chk check (status in ('ACTIVE', 'INACTIVE')),
  constraint sports_sport_code_key unique (sport_code)
);

create unique index if not exists sports_name_en_lower_uq
  on public.sports (lower(btrim(sport_name_en)));

create unique index if not exists sports_name_ar_norm_uq
  on public.sports (btrim(sport_name_ar));

create index if not exists sports_status_created_idx
  on public.sports (status, created_at desc);

create table if not exists public.club_sports (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete restrict,
  sport_id uuid not null references public.sports(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint club_sports_club_id_sport_id_key unique (club_id, sport_id)
);

create index if not exists club_sports_club_id_idx
  on public.club_sports (club_id);

create index if not exists club_sports_sport_id_idx
  on public.club_sports (sport_id);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.admin_profiles(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_action_len_chk check (char_length(btrim(action)) between 2 and 80),
  constraint audit_logs_entity_type_chk check (
    entity_type in ('ADMIN_PROFILE', 'CLUB', 'SPORT', 'CLUB_SPORT', 'SYSTEM')
  )
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create index if not exists audit_logs_admin_id_idx
  on public.audit_logs (admin_id);

create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity_type, entity_id);

-- 3. Security helper inside private schema (never exposed via PostgREST)
create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.admin_profiles ap
      where ap.id = (select auth.uid())
        and ap.is_active = true
        and ap.role = 'ADMIN'
    );
$$;

revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated, service_role;

-- 4. Normalization and timestamp triggers
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.normalize_admin_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  new.full_name := btrim(new.full_name);
  new.email := lower(btrim(new.email));

  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email then
      raise exception 'Administrator email cannot be changed directly';
    end if;

    v_uid := (select auth.uid());
    if v_uid is not null and v_uid = new.id and old.is_active = true and new.is_active = false then
      raise exception 'An administrator cannot deactivate their own active account';
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.normalize_club()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.club_name := btrim(new.club_name);
  new.club_code := upper(btrim(new.club_code));
  new.logo_url := nullif(btrim(new.logo_url), '');
  new.address := nullif(btrim(new.address), '');
  new.contact_person := nullif(btrim(new.contact_person), '');
  new.contact_phone := nullif(btrim(new.contact_phone), '');
  new.description := nullif(btrim(new.description), '');
  return new;
end;
$$;

create or replace function private.normalize_sport()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.sport_name_en := btrim(new.sport_name_en);
  new.sport_name_ar := btrim(new.sport_name_ar);
  new.sport_code := upper(btrim(new.sport_code));
  new.description := nullif(btrim(new.description), '');
  return new;
end;
$$;

create or replace trigger admin_profiles_normalize_biu
  before insert or update on public.admin_profiles
  for each row execute function private.normalize_admin_profile();

create or replace trigger admin_profiles_updated_at_bu
  before update on public.admin_profiles
  for each row execute function private.set_updated_at();

create or replace trigger clubs_normalize_biu
  before insert or update on public.clubs
  for each row execute function private.normalize_club();

create or replace trigger clubs_updated_at_bu
  before update on public.clubs
  for each row execute function private.set_updated_at();

create or replace trigger sports_normalize_biu
  before insert or update on public.sports
  for each row execute function private.normalize_sport();

create or replace trigger sports_updated_at_bu
  before update on public.sports
  for each row execute function private.set_updated_at();

-- 5. Transactional audit log triggers (automatic, tamper-resistant)
create or replace function private.resolve_audit_admin_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_setting text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    v_setting := nullif(current_setting('app.actor_admin_id', true), '');
    if v_setting is not null then
      begin
        v_uid := v_setting::uuid;
      exception when others then
        v_uid := null;
      end;
    end if;
  end if;

  if v_uid is not null and exists (select 1 from public.admin_profiles ap where ap.id = v_uid) then
    return v_uid;
  end if;

  return null;
end;
$$;

create or replace function private.audit_clubs_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_details jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := 'CLUB_CREATED';
    v_details := jsonb_build_object(
      'club_name', new.club_name,
      'club_code', new.club_code,
      'status', new.status
    );
  elsif tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      v_action := case when new.status = 'INACTIVE' then 'CLUB_DEACTIVATED' else 'CLUB_ACTIVATED' end;
    else
      v_action := 'CLUB_UPDATED';
    end if;

    v_details := jsonb_build_object(
      'club_name', new.club_name,
      'club_code', new.club_code,
      'previous_status', old.status,
      'status', new.status,
      'previous_club_name', old.club_name,
      'previous_club_code', old.club_code
    );
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (private.resolve_audit_admin_id(), v_action, 'CLUB', new.id, v_details);

  return new;
end;
$$;

create or replace function private.audit_sports_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_details jsonb;
begin
  if tg_op = 'INSERT' then
    v_action := 'SPORT_CREATED';
    v_details := jsonb_build_object(
      'sport_name_ar', new.sport_name_ar,
      'sport_name_en', new.sport_name_en,
      'sport_code', new.sport_code,
      'status', new.status
    );
  elsif tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      v_action := case when new.status = 'INACTIVE' then 'SPORT_DEACTIVATED' else 'SPORT_ACTIVATED' end;
    else
      v_action := 'SPORT_UPDATED';
    end if;

    v_details := jsonb_build_object(
      'sport_name_ar', new.sport_name_ar,
      'sport_name_en', new.sport_name_en,
      'sport_code', new.sport_code,
      'previous_status', old.status,
      'status', new.status
    );
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (private.resolve_audit_admin_id(), v_action, 'SPORT', new.id, v_details);

  return new;
end;
$$;

create or replace function private.audit_club_sports_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.club_sports;
  v_action text;
  v_club record;
  v_sport record;
begin
  if tg_op = 'INSERT' then
    v_row := new;
    v_action := 'CLUB_SPORT_ASSIGNED';
  else
    v_row := old;
    v_action := 'CLUB_SPORT_REMOVED';
  end if;

  select club_name, club_code into v_club from public.clubs where id = v_row.club_id;
  select sport_name_ar, sport_name_en, sport_code into v_sport from public.sports where id = v_row.sport_id;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    private.resolve_audit_admin_id(),
    v_action,
    'CLUB_SPORT',
    v_row.id,
    jsonb_build_object(
      'club_id', v_row.club_id,
      'club_name', v_club.club_name,
      'club_code', v_club.club_code,
      'sport_id', v_row.sport_id,
      'sport_name_ar', v_sport.sport_name_ar,
      'sport_name_en', v_sport.sport_name_en,
      'sport_code', v_sport.sport_code
    )
  );

  return coalesce(new, old);
end;
$$;

create or replace function private.audit_admin_profiles_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'ADMIN_CREATED';
  elsif old.is_active is distinct from new.is_active then
    v_action := case when new.is_active then 'ADMIN_ACTIVATED' else 'ADMIN_DEACTIVATED' end;
  else
    v_action := 'ADMIN_UPDATED';
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    coalesce(private.resolve_audit_admin_id(), new.id),
    v_action,
    'ADMIN_PROFILE',
    new.id,
    jsonb_build_object(
      'full_name', new.full_name,
      'email', new.email,
      'role', new.role,
      'is_active', new.is_active
    )
  );

  return new;
end;
$$;

create or replace trigger clubs_audit_aiu
  after insert or update on public.clubs
  for each row execute function private.audit_clubs_changes();

create or replace trigger sports_audit_aiu
  after insert or update on public.sports
  for each row execute function private.audit_sports_changes();

create or replace trigger club_sports_audit_aid
  after insert or delete on public.club_sports
  for each row execute function private.audit_club_sports_changes();

create or replace trigger admin_profiles_audit_aiu
  after insert or update on public.admin_profiles
  for each row execute function private.audit_admin_profiles_changes();

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active_admin() to authenticated, service_role;

-- 6. Least-privilege grants
revoke all on public.admin_profiles from public, anon, authenticated;
revoke all on public.clubs from public, anon, authenticated;
revoke all on public.sports from public, anon, authenticated;
revoke all on public.club_sports from public, anon, authenticated;
revoke all on public.audit_logs from public, anon, authenticated;

grant select, update on public.admin_profiles to authenticated;
grant select, insert, update on public.clubs to authenticated;
grant select, insert, update on public.sports to authenticated;
grant select, insert, delete on public.club_sports to authenticated;
grant select on public.audit_logs to authenticated;

grant all on public.admin_profiles, public.clubs, public.sports, public.club_sports, public.audit_logs to service_role;

-- 7. Row Level Security (RLS)
alter table public.admin_profiles enable row level security;
alter table public.clubs enable row level security;
alter table public.sports enable row level security;
alter table public.club_sports enable row level security;
alter table public.audit_logs enable row level security;

-- admin_profiles policies: active admins read all; any signed-in user can inspect own row to confirm authorization status
create policy admin_profiles_select_policy
  on public.admin_profiles
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or id = (select auth.uid())
  );

create policy admin_profiles_update_policy
  on public.admin_profiles
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()) and role = 'ADMIN');

-- clubs policies
create policy clubs_select_policy
  on public.clubs
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy clubs_insert_policy
  on public.clubs
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy clubs_update_policy
  on public.clubs
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- sports policies
create policy sports_select_policy
  on public.sports
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy sports_insert_policy
  on public.sports
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy sports_update_policy
  on public.sports
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- club_sports policies
create policy club_sports_select_policy
  on public.club_sports
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy club_sports_insert_policy
  on public.club_sports
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy club_sports_delete_policy
  on public.club_sports
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- audit_logs policies (read-only for active admins; written exclusively by triggers/service_role)
create policy audit_logs_select_policy
  on public.audit_logs
  for select
  to authenticated
  using ((select private.is_active_admin()));
