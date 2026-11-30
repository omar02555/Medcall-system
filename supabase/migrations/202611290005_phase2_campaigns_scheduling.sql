-- MEDCALL Phase 2: Campaign Management & Scheduling Engine
-- Tables: public.campaigns, public.campaign_sessions, public.appointment_slots
-- Enforces BR-01 through BR-18, Africa/Cairo business rules, max capacity 40,
-- overlap/duplicate protection, RLS policies, and audit logging.

-- 1. Tables
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete restrict,
  campaign_name text not null,
  campaign_code text not null,
  description text,
  location text,
  start_date date not null,
  end_date date not null,
  status text not null default 'DRAFT',
  is_active boolean not null default true,
  booking_token text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  created_by uuid references public.admin_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_name_len_chk check (char_length(btrim(campaign_name)) between 2 and 180),
  constraint campaigns_code_fmt_chk check (campaign_code ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'),
  constraint campaigns_description_len_chk check (description is null or char_length(btrim(description)) <= 2000),
  constraint campaigns_location_len_chk check (location is null or char_length(btrim(location)) <= 300),
  constraint campaigns_date_range_chk check (end_date >= start_date),
  constraint campaigns_status_chk check (status in ('DRAFT', 'PUBLISHED', 'COMPLETED', 'CANCELLED')),
  constraint campaigns_code_key unique (campaign_code),
  constraint campaigns_booking_token_key unique (booking_token)
);

create index if not exists campaigns_club_id_idx
  on public.campaigns (club_id);

create index if not exists campaigns_status_dates_idx
  on public.campaigns (status, start_date, end_date);

create index if not exists campaigns_created_by_idx
  on public.campaigns (created_by);

create table if not exists public.campaign_sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  sport_id uuid not null references public.sports(id) on delete restrict,
  session_date date not null,
  start_time time not null,
  end_time time not null,
  slot_duration_minutes integer not null,
  max_capacity integer not null default 40,
  status text not null default 'OPEN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_sessions_time_range_chk check (end_time > start_time),
  constraint campaign_sessions_duration_chk check (slot_duration_minutes between 5 and 240),
  constraint campaign_sessions_max_capacity_chk check (max_capacity between 1 and 40),
  constraint campaign_sessions_status_chk check (status in ('OPEN', 'CLOSED', 'CANCELLED'))
);

create index if not exists campaign_sessions_campaign_date_idx
  on public.campaign_sessions (campaign_id, session_date, start_time);

create index if not exists campaign_sessions_sport_id_idx
  on public.campaign_sessions (sport_id);

create index if not exists campaign_sessions_date_idx
  on public.campaign_sessions (session_date);

create table if not exists public.appointment_slots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.campaign_sessions(id) on delete restrict,
  start_time time not null,
  end_time time not null,
  capacity integer not null default 40,
  booked_count integer not null default 0,
  status text not null default 'AVAILABLE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointment_slots_time_range_chk check (end_time > start_time),
  constraint appointment_slots_capacity_chk check (capacity between 1 and 40),
  constraint appointment_slots_booked_count_chk check (booked_count >= 0 and booked_count <= capacity),
  constraint appointment_slots_status_chk check (status in ('AVAILABLE', 'FULL', 'CLOSED')),
  constraint appointment_slots_session_time_uq unique (session_id, start_time, end_time)
);

create index if not exists appointment_slots_session_start_idx
  on public.appointment_slots (session_id, start_time);

-- 2. Business-rule validation and normalization triggers
create or replace function private.validate_and_normalize_campaign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club_status text;
  v_has_valid_schedule boolean;
  v_has_out_of_range_sessions boolean;
begin
  new.campaign_name := btrim(new.campaign_name);
  new.campaign_code := upper(btrim(new.campaign_code));
  new.description := nullif(btrim(new.description), '');
  new.location := nullif(btrim(new.location), '');

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, private.resolve_audit_admin_id());

    select status into v_club_status
    from public.clubs
    where id = new.club_id;

    if v_club_status is null then
      raise exception 'Selected club does not exist';
    end if;

    if v_club_status <> 'ACTIVE' then
      raise exception 'Campaigns can only be created for active clubs';
    end if;

    if new.status = 'PUBLISHED' then
      raise exception 'A campaign cannot be published without valid sessions and generated appointment slots';
    end if;
  elsif tg_op = 'UPDATE' then
    new.booking_token := old.booking_token;
    new.created_by := old.created_by;

    if new.club_id is distinct from old.club_id then
      if exists (select 1 from public.campaign_sessions cs where cs.campaign_id = new.id) then
        raise exception 'Cannot change the campaign club after sessions have been created';
      end if;

      select status into v_club_status from public.clubs where id = new.club_id;
      if v_club_status <> 'ACTIVE' then
        raise exception 'Campaigns can only be assigned to active clubs';
      end if;
    end if;

    if old.status = 'CANCELLED' and new.status is distinct from 'CANCELLED' then
      raise exception 'A cancelled campaign cannot be reopened';
    end if;

    if old.status = 'COMPLETED' and new.status is distinct from 'COMPLETED' then
      raise exception 'A completed campaign cannot change status';
    end if;

    if new.status = 'CANCELLED' then
      new.is_active := false;
    end if;

    if new.start_date > old.start_date or new.end_date < old.end_date then
      select exists (
        select 1
        from public.campaign_sessions cs
        where cs.campaign_id = new.id
          and cs.status <> 'CANCELLED'
          and (cs.session_date < new.start_date or cs.session_date > new.end_date)
      ) into v_has_out_of_range_sessions;

      if v_has_out_of_range_sessions then
        raise exception 'Cannot shrink campaign dates while active sessions exist outside the new range';
      end if;
    end if;

    if old.status is distinct from 'PUBLISHED' and new.status = 'PUBLISHED' then
      if not new.is_active then
        raise exception 'Activate campaign availability before publishing';
      end if;

      select exists (
        select 1
        from public.campaign_sessions cs
        join public.appointment_slots sl on sl.session_id = cs.id
        where cs.campaign_id = new.id
          and cs.status = 'OPEN'
          and sl.status = 'AVAILABLE'
      ) into v_has_valid_schedule;

      if not v_has_valid_schedule then
        raise exception 'Campaign cannot be published without at least one open session and generated appointment slots';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.validate_campaign_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign record;
  v_sport_status text;
  v_sport_linked boolean;
  v_has_out_of_bounds_slots boolean;
begin
  select id, club_id, start_date, end_date, status
  into v_campaign
  from public.campaigns
  where id = new.campaign_id;

  if v_campaign.id is null then
    raise exception 'Campaign not found';
  end if;

  if v_campaign.status in ('CANCELLED', 'COMPLETED') then
    raise exception 'Cannot add or modify sessions inside a cancelled or completed campaign';
  end if;

  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    raise exception 'Session cannot be moved to another campaign';
  end if;

  if new.session_date < v_campaign.start_date or new.session_date > v_campaign.end_date then
    raise exception 'Session date must fall within the campaign start and end dates';
  end if;

  select exists (
    select 1
    from public.club_sports cs
    where cs.club_id = v_campaign.club_id
      and cs.sport_id = new.sport_id
  ) into v_sport_linked;

  if not v_sport_linked then
    raise exception 'Selected sport is not linked to the campaign club';
  end if;

  if tg_op = 'INSERT' or new.sport_id is distinct from old.sport_id then
    select status into v_sport_status from public.sports where id = new.sport_id;
    if v_sport_status <> 'ACTIVE' then
      raise exception 'Selected sport must be active';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if new.start_time > old.start_time or new.end_time < old.end_time then
      select exists (
        select 1
        from public.appointment_slots sl
        where sl.session_id = new.id
          and (sl.start_time < new.start_time or sl.end_time > new.end_time)
      ) into v_has_out_of_bounds_slots;

      if v_has_out_of_bounds_slots then
        raise exception 'Cannot narrow session hours because generated appointment slots exist outside the new range';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create or replace function private.cascade_session_cancel_to_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from 'CANCELLED' and new.status = 'CANCELLED' then
    update public.appointment_slots
    set status = 'CLOSED'
    where session_id = new.id
      and status = 'AVAILABLE';
  end if;
  return new;
end;
$$;

create or replace function private.validate_appointment_slot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session record;
  v_campaign_status text;
  v_overlap_exists boolean;
begin
  perform pg_advisory_xact_lock(hashtext('session_slots:' || new.session_id::text));

  select id, campaign_id, start_time, end_time, status
  into v_session
  from public.campaign_sessions
  where id = new.session_id;

  if v_session.id is null then
    raise exception 'Session not found';
  end if;

  select status into v_campaign_status
  from public.campaigns
  where id = v_session.campaign_id;

  if tg_op = 'INSERT' then
    if v_session.status <> 'OPEN' then
      raise exception 'Slots can only be generated for open sessions';
    end if;
    if v_campaign_status in ('CANCELLED', 'COMPLETED') then
      raise exception 'Cannot generate slots for a cancelled or completed campaign';
    end if;
    new.booked_count := 0;
  elsif tg_op = 'UPDATE' then
    new.booked_count := old.booked_count;

    if new.session_id is distinct from old.session_id then
      raise exception 'Appointment slot cannot be moved to another session';
    end if;

    if new.status = 'AVAILABLE' and v_session.status <> 'OPEN' then
      raise exception 'Cannot reopen slot while its session is not open';
    end if;

    if new.capacity < new.booked_count then
      raise exception 'Slot capacity cannot be reduced below existing bookings';
    end if;
  end if;

  if new.start_time < v_session.start_time or new.end_time > v_session.end_time then
    raise exception 'Appointment slot times must fall within session start and end times';
  end if;

  select exists (
    select 1
    from public.appointment_slots sl
    where sl.session_id = new.session_id
      and sl.id <> new.id
      and sl.start_time < new.end_time
      and sl.end_time > new.start_time
  ) into v_overlap_exists;

  if v_overlap_exists then
    raise exception 'Appointment slot overlaps with an existing slot in this session'
      using errcode = '23P01';
  end if;

  return new;
end;
$$;

create or replace trigger campaigns_validate_biu
  before insert or update on public.campaigns
  for each row execute function private.validate_and_normalize_campaign();

create or replace trigger campaigns_updated_at_bu
  before update on public.campaigns
  for each row execute function private.set_updated_at();

create or replace trigger campaign_sessions_validate_biu
  before insert or update on public.campaign_sessions
  for each row execute function private.validate_campaign_session();

create or replace trigger campaign_sessions_updated_at_bu
  before update on public.campaign_sessions
  for each row execute function private.set_updated_at();

create or replace trigger campaign_sessions_cancel_cascade_au
  after update on public.campaign_sessions
  for each row execute function private.cascade_session_cancel_to_slots();

create or replace trigger appointment_slots_validate_biu
  before insert or update on public.appointment_slots
  for each row execute function private.validate_appointment_slot();

create or replace trigger appointment_slots_updated_at_bu
  before update on public.appointment_slots
  for each row execute function private.set_updated_at();

-- 3. Transactional audit log triggers
create or replace function private.audit_campaigns_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'CAMPAIGN_CREATED';
  elsif old.status is distinct from new.status then
    v_action := case new.status
      when 'PUBLISHED' then 'CAMPAIGN_PUBLISHED'
      when 'COMPLETED' then 'CAMPAIGN_COMPLETED'
      when 'CANCELLED' then 'CAMPAIGN_CANCELLED'
      else 'CAMPAIGN_UPDATED'
    end;
  elsif old.is_active is distinct from new.is_active then
    v_action := case when new.is_active then 'CAMPAIGN_ACTIVATED' else 'CAMPAIGN_DEACTIVATED' end;
  else
    v_action := 'CAMPAIGN_UPDATED';
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    private.resolve_audit_admin_id(),
    v_action,
    'CAMPAIGN',
    new.id,
    jsonb_build_object(
      'campaign_name', new.campaign_name,
      'campaign_code', new.campaign_code,
      'club_id', new.club_id,
      'start_date', new.start_date,
      'end_date', new.end_date,
      'status', new.status,
      'is_active', new.is_active
    )
  );

  return new;
end;
$$;

create or replace function private.audit_campaign_sessions_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_sport_name_ar text;
  v_sport_name_en text;
  v_campaign_name text;
begin
  if tg_op = 'INSERT' then
    v_action := 'SESSION_CREATED';
  elsif old.status is distinct from new.status then
    v_action := case new.status
      when 'CANCELLED' then 'SESSION_CANCELLED'
      when 'CLOSED' then 'SESSION_CLOSED'
      when 'OPEN' then 'SESSION_REOPENED'
      else 'SESSION_UPDATED'
    end;
  else
    v_action := 'SESSION_UPDATED';
  end if;

  select sport_name_ar, sport_name_en into v_sport_name_ar, v_sport_name_en
  from public.sports where id = new.sport_id;

  select campaign_name into v_campaign_name
  from public.campaigns where id = new.campaign_id;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    private.resolve_audit_admin_id(),
    v_action,
    'CAMPAIGN_SESSION',
    new.id,
    jsonb_build_object(
      'campaign_id', new.campaign_id,
      'campaign_name', v_campaign_name,
      'sport_id', new.sport_id,
      'sport_name_ar', v_sport_name_ar,
      'sport_name_en', v_sport_name_en,
      'session_date', new.session_date,
      'start_time', new.start_time,
      'end_time', new.end_time,
      'slot_duration_minutes', new.slot_duration_minutes,
      'max_capacity', new.max_capacity,
      'status', new.status
    )
  );

  return new;
end;
$$;

create or replace function private.audit_appointment_slots_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    if current_setting('app.skip_slot_insert_audit', true) = 'on' then
      return new;
    end if;
    v_action := 'SLOT_CREATED';
  elsif old.status is distinct from new.status then
    v_action := case new.status
      when 'CLOSED' then 'SLOT_CLOSED'
      when 'AVAILABLE' then 'SLOT_REOPENED'
      else 'SLOT_UPDATED'
    end;
  else
    v_action := 'SLOT_UPDATED';
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    private.resolve_audit_admin_id(),
    v_action,
    'APPOINTMENT_SLOT',
    new.id,
    jsonb_build_object(
      'session_id', new.session_id,
      'start_time', new.start_time,
      'end_time', new.end_time,
      'capacity', new.capacity,
      'previous_capacity', case when tg_op = 'UPDATE' then old.capacity else null end,
      'status', new.status
    )
  );

  return new;
end;
$$;

create or replace trigger campaigns_audit_aiu
  after insert or update on public.campaigns
  for each row execute function private.audit_campaigns_changes();

create or replace trigger campaign_sessions_audit_aiu
  after insert or update on public.campaign_sessions
  for each row execute function private.audit_campaign_sessions_changes();

create or replace trigger appointment_slots_audit_aiu
  after insert or update on public.appointment_slots
  for each row execute function private.audit_appointment_slots_changes();

-- Helper in private schema to log summarized slot generation batches
create or replace function private.record_slot_generation_audit(
  p_session_id uuid,
  p_campaign_id uuid,
  p_created_count integer,
  p_skipped_count integer,
  p_duration_minutes integer,
  p_capacity integer,
  p_remaining_minutes integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign_name text;
begin
  if not private.is_active_admin() then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  select campaign_name into v_campaign_name
  from public.campaigns
  where id = p_campaign_id;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    private.resolve_audit_admin_id(),
    'SLOTS_GENERATED',
    'CAMPAIGN_SESSION',
    p_session_id,
    jsonb_build_object(
      'campaign_id', p_campaign_id,
      'campaign_name', v_campaign_name,
      'session_id', p_session_id,
      'created_count', p_created_count,
      'skipped_count', p_skipped_count,
      'slot_duration_minutes', p_duration_minutes,
      'capacity', p_capacity,
      'remaining_minutes', p_remaining_minutes
    )
  );
end;
$$;

-- 4. Automatic Slot Generation RPC (SECURITY INVOKER — enforces RLS)
create or replace function public.generate_session_slots(
  p_session_id uuid,
  p_slot_duration_minutes integer default null,
  p_capacity integer default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session record;
  v_campaign_status text;
  v_duration integer;
  v_capacity integer;
  v_total_minutes integer;
  v_remaining_minutes integer;
  v_cursor_min integer;
  v_end_min integer;
  v_slot_end_min integer;
  v_cursor time;
  v_slot_end time;
  v_created_count integer := 0;
  v_skipped_count integer := 0;
  v_exact_exists boolean;
  v_overlap_exists boolean;
begin
  if not private.is_active_admin() then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('session_slots:' || p_session_id::text));

  select *
  into v_session
  from public.campaign_sessions
  where id = p_session_id
  for update;

  if v_session.id is null then
    raise exception 'Session not found';
  end if;

  if v_session.status <> 'OPEN' then
    raise exception 'Slots can only be generated for open sessions';
  end if;

  select status into v_campaign_status
  from public.campaigns
  where id = v_session.campaign_id;

  if v_campaign_status in ('CANCELLED', 'COMPLETED') then
    raise exception 'Cannot generate slots for a cancelled or completed campaign';
  end if;

  v_duration := coalesce(p_slot_duration_minutes, v_session.slot_duration_minutes);
  v_capacity := coalesce(p_capacity, v_session.max_capacity, 40);

  if v_duration < 5 or v_duration > 240 then
    raise exception 'Slot duration must be between 5 and 240 minutes';
  end if;

  if v_capacity < 1 or v_capacity > 40 then
    raise exception 'Slot capacity cannot exceed 40 players';
  end if;

  v_cursor_min := floor(extract(epoch from v_session.start_time) / 60)::integer;
  v_end_min := floor(extract(epoch from v_session.end_time) / 60)::integer;
  v_total_minutes := v_end_min - v_cursor_min;
  if v_total_minutes < v_duration then
    raise exception 'Session duration is shorter than the selected slot duration';
  end if;

  v_remaining_minutes := v_total_minutes % v_duration;

  perform set_config('app.skip_slot_insert_audit', 'on', true);

  while (v_cursor_min + v_duration) <= v_end_min loop
    v_slot_end_min := v_cursor_min + v_duration;
    v_cursor := make_time(v_cursor_min / 60, v_cursor_min % 60, 0);
    if v_slot_end_min = 1440 then
      v_slot_end := '24:00:00'::time;
    else
      v_slot_end := make_time(v_slot_end_min / 60, v_slot_end_min % 60, 0);
    end if;

    select exists (
      select 1
      from public.appointment_slots sl
      where sl.session_id = p_session_id
        and sl.start_time = v_cursor
        and sl.end_time = v_slot_end
    ) into v_exact_exists;

    if v_exact_exists then
      v_skipped_count := v_skipped_count + 1;
    else
      select exists (
        select 1
        from public.appointment_slots sl
        where sl.session_id = p_session_id
          and sl.start_time < v_slot_end
          and sl.end_time > v_cursor
      ) into v_overlap_exists;

      if v_overlap_exists then
        raise exception 'Cannot generate slots because an overlapping slot interval already exists in this session'
          using errcode = '23P01';
      end if;

      insert into public.appointment_slots (session_id, start_time, end_time, capacity, booked_count, status)
      values (p_session_id, v_cursor, v_slot_end, v_capacity, 0, 'AVAILABLE');

      v_created_count := v_created_count + 1;
    end if;

    v_cursor_min := v_slot_end_min;
  end loop;

  perform set_config('app.skip_slot_insert_audit', 'off', true);

  if v_created_count > 0 then
    perform private.record_slot_generation_audit(
      p_session_id,
      v_session.campaign_id,
      v_created_count,
      v_skipped_count,
      v_duration,
      v_capacity,
      v_remaining_minutes
    );
  end if;

  return jsonb_build_object(
    'session_id', p_session_id,
    'created_count', v_created_count,
    'skipped_count', v_skipped_count,
    'remaining_minutes', v_remaining_minutes,
    'slot_duration_minutes', v_duration,
    'capacity', v_capacity
  );
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active_admin() to authenticated, service_role;
grant execute on function private.record_slot_generation_audit(uuid, uuid, integer, integer, integer, integer, integer) to authenticated, service_role;

revoke all on function public.generate_session_slots(uuid, integer, integer) from public, anon;
grant execute on function public.generate_session_slots(uuid, integer, integer) to authenticated, service_role;

-- 5. Least-privilege grants
revoke all on public.campaigns, public.campaign_sessions, public.appointment_slots from public, anon, authenticated;

grant select, insert, update on public.campaigns to authenticated;
grant select, insert, update on public.campaign_sessions to authenticated;
grant select, insert, update on public.appointment_slots to authenticated;

grant all on public.campaigns, public.campaign_sessions, public.appointment_slots to service_role;

-- 6. Row Level Security (RLS)
alter table public.campaigns enable row level security;
alter table public.campaign_sessions enable row level security;
alter table public.appointment_slots enable row level security;

create policy campaigns_select_policy
  on public.campaigns
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy campaigns_insert_policy
  on public.campaigns
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy campaigns_update_policy
  on public.campaigns
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy campaign_sessions_select_policy
  on public.campaign_sessions
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy campaign_sessions_insert_policy
  on public.campaign_sessions
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy campaign_sessions_update_policy
  on public.campaign_sessions
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy appointment_slots_select_policy
  on public.appointment_slots
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy appointment_slots_insert_policy
  on public.appointment_slots
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy appointment_slots_update_policy
  on public.appointment_slots
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
