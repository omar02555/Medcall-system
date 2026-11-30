-- MEDCALL Phase 3: Public Booking, Player Registration, Bookings, and Medical Questionnaires
-- Tables: public.players, public.bookings, public.booking_history, public.medical_questionnaires
-- Private rate-limiting table: private.public_booking_rate_limits
-- Public RPCs: public.get_public_campaign_by_token, public.submit_public_booking
-- Admin RPCs: public.admin_cancel_booking, public.admin_reschedule_booking

-- 1. Expand audit_logs entity_type constraint for Phase 3 entities
alter table public.audit_logs
  drop constraint if exists audit_logs_entity_type_chk,
  add constraint audit_logs_entity_type_chk check (
    entity_type in (
      'ADMIN_PROFILE',
      'CLUB',
      'SPORT',
      'CLUB_SPORT',
      'CAMPAIGN',
      'CAMPAIGN_SESSION',
      'APPOINTMENT_SLOT',
      'PLAYER',
      'BOOKING',
      'MEDICAL_QUESTIONNAIRE',
      'SYSTEM'
    )
  );

-- 2. Private normalization helper for identity document deduplication
create or replace function private.normalize_identity_doc(p_doc text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(btrim(coalesce(p_doc, '')), '[\s-]+', '', 'g'));
$$;

-- 3. Players table
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  player_code text not null default ('PLY-' || upper(encode(extensions.gen_random_bytes(4), 'hex'))),
  full_name text not null,
  date_of_birth date not null,
  gender text not null,
  identity_document_type text not null,
  identity_document_number text not null,
  identity_document_normalized text generated always as (
    upper(regexp_replace(btrim(identity_document_number), '[\s-]+', '', 'g'))
  ) stored,
  phone text not null,
  sports_level text not null default 'RECREATIONAL',
  guardian_name text,
  guardian_phone text,
  guardian_relationship text,
  potential_duplicate_flag boolean not null default false,
  potential_duplicate_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint players_code_fmt_chk check (player_code ~ '^PLY-[A-Z0-9]{6,16}$'),
  constraint players_full_name_len_chk check (char_length(btrim(full_name)) between 3 and 180),
  constraint players_dob_range_chk check (date_of_birth >= '1930-01-01' and date_of_birth <= (current_date + 1)),
  constraint players_gender_chk check (gender in ('MALE', 'FEMALE')),
  constraint players_doc_type_chk check (
    identity_document_type in ('NATIONAL_ID', 'BIRTH_CERTIFICATE', 'PASSPORT', 'OTHER')
  ),
  constraint players_doc_num_len_chk check (char_length(btrim(identity_document_number)) between 4 and 40),
  constraint players_phone_len_chk check (char_length(btrim(phone)) between 7 and 30),
  constraint players_sports_level_chk check (sports_level in ('RECREATIONAL', 'COMPETITIVE', 'PROFESSIONAL')),
  constraint players_guardian_name_len_chk check (guardian_name is null or char_length(btrim(guardian_name)) <= 180),
  constraint players_guardian_phone_len_chk check (guardian_phone is null or char_length(btrim(guardian_phone)) <= 30),
  constraint players_guardian_rel_len_chk check (guardian_relationship is null or char_length(btrim(guardian_relationship)) <= 80),
  constraint players_player_code_key unique (player_code)
);

create unique index if not exists players_identity_doc_norm_uq
  on public.players (identity_document_type, identity_document_normalized);

create index if not exists players_phone_idx
  on public.players (phone);

create index if not exists players_name_dob_idx
  on public.players (lower(btrim(full_name)), date_of_birth);

create index if not exists players_created_at_idx
  on public.players (created_at desc);

-- 4. Bookings table
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_reference text not null default (
    'MC-' || to_char(now() at time zone 'Africa/Cairo', 'YYYYMM') || '-' || upper(encode(extensions.gen_random_bytes(4), 'hex'))
  ),
  player_id uuid not null references public.players(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  session_id uuid not null references public.campaign_sessions(id) on delete restrict,
  slot_id uuid not null references public.appointment_slots(id) on delete restrict,
  club_id uuid not null references public.clubs(id) on delete restrict,
  sport_id uuid not null references public.sports(id) on delete restrict,
  sports_level text not null default 'RECREATIONAL',
  age_at_examination integer not null,
  status text not null default 'CONFIRMED',
  cancellation_reason text,
  cancelled_at timestamptz,
  cancelled_by uuid references public.admin_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_reference_fmt_chk check (booking_reference ~ '^MC-[0-9]{6}-[A-Z0-9]{6,12}$'),
  constraint bookings_sports_level_chk check (sports_level in ('RECREATIONAL', 'COMPETITIVE', 'PROFESSIONAL')),
  constraint bookings_age_chk check (age_at_examination between 3 and 100),
  constraint bookings_status_chk check (status in ('CONFIRMED', 'CANCELLED')),
  constraint bookings_cancellation_reason_chk check (
    cancellation_reason is null or char_length(btrim(cancellation_reason)) <= 500
  ),
  constraint bookings_reference_key unique (booking_reference)
);

create unique index if not exists bookings_one_active_per_player_campaign_uq
  on public.bookings (player_id, campaign_id)
  where status = 'CONFIRMED';

create index if not exists bookings_player_id_idx
  on public.bookings (player_id, created_at desc);

create index if not exists bookings_campaign_status_idx
  on public.bookings (campaign_id, status);

create index if not exists bookings_session_id_idx
  on public.bookings (session_id);

create index if not exists bookings_slot_status_idx
  on public.bookings (slot_id, status);

create index if not exists bookings_club_id_idx
  on public.bookings (club_id);

create index if not exists bookings_sport_id_idx
  on public.bookings (sport_id);

create index if not exists bookings_created_at_idx
  on public.bookings (created_at desc);

-- 5. Booking History table (reschedules, cancellations, registration & questionnaire updates)
create table if not exists public.booking_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  event_type text not null,
  old_session_id uuid references public.campaign_sessions(id) on delete restrict,
  old_slot_id uuid references public.appointment_slots(id) on delete restrict,
  new_session_id uuid references public.campaign_sessions(id) on delete restrict,
  new_slot_id uuid references public.appointment_slots(id) on delete restrict,
  changed_by uuid references public.admin_profiles(id) on delete restrict,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint booking_history_event_type_chk check (
    event_type in (
      'BOOKING_CREATED',
      'BOOKING_RESCHEDULED',
      'BOOKING_CANCELLED',
      'REGISTRATION_UPDATED',
      'QUESTIONNAIRE_UPDATED'
    )
  )
);

create index if not exists booking_history_booking_id_idx
  on public.booking_history (booking_id, created_at desc);

-- 6. Medical Questionnaires table (versioned, 1:1 with booking, separate from players)
create table if not exists public.medical_questionnaires (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  questionnaire_version text not null default 'v1.0',
  answers jsonb not null,
  accuracy_declaration boolean not null,
  medical_data_consent boolean not null,
  guardian_consent boolean not null default false,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medical_questionnaires_booking_id_key unique (booking_id),
  constraint medical_questionnaires_answers_obj_chk check (jsonb_typeof(answers) = 'object'),
  constraint medical_questionnaires_accuracy_chk check (accuracy_declaration = true),
  constraint medical_questionnaires_privacy_chk check (medical_data_consent = true)
);

-- 7. Private rate-limiting table for public booking abuse protection
create table if not exists private.public_booking_rate_limits (
  id bigserial primary key,
  rate_key text not null,
  campaign_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists public_booking_rate_limits_key_created_idx
  on private.public_booking_rate_limits (rate_key, created_at desc);

-- 8. Update slot validation trigger so:
--    a) direct client edits cannot spoof booked_count, while trusted RPCs sync it via GUC
--    b) slot status automatically stays AVAILABLE / FULL in sync with capacity vs booked_count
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
    if current_setting('app.allow_booked_count_sync', true) is distinct from 'on' then
      new.booked_count := old.booked_count;
    end if;

    if new.session_id is distinct from old.session_id then
      raise exception 'Appointment slot cannot be moved to another session';
    end if;

    if new.status in ('AVAILABLE', 'FULL') and v_session.status <> 'OPEN' then
      raise exception 'Cannot reopen slot while its session is not open';
    end if;

    if new.capacity < new.booked_count then
      raise exception 'Slot capacity cannot be reduced below existing bookings';
    end if;

    if new.status <> 'CLOSED' then
      if new.booked_count >= new.capacity then
        new.status := 'FULL';
      else
        new.status := 'AVAILABLE';
      end if;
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

-- 9. Normalization, updated_at, and audit triggers for players, bookings, questionnaires
create or replace function private.normalize_player()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.full_name := btrim(new.full_name);
  new.identity_document_number := btrim(new.identity_document_number);
  new.phone := btrim(new.phone);
  new.guardian_name := nullif(btrim(new.guardian_name), '');
  new.guardian_phone := nullif(btrim(new.guardian_phone), '');
  new.guardian_relationship := nullif(btrim(new.guardian_relationship), '');
  new.potential_duplicate_notes := nullif(btrim(new.potential_duplicate_notes), '');
  return new;
end;
$$;

create or replace trigger players_normalize_biu
  before insert or update on public.players
  for each row execute function private.normalize_player();

create or replace trigger players_updated_at_bu
  before update on public.players
  for each row execute function private.set_updated_at();

create or replace trigger bookings_updated_at_bu
  before update on public.bookings
  for each row execute function private.set_updated_at();

create or replace trigger medical_questionnaires_updated_at_bu
  before update on public.medical_questionnaires
  for each row execute function private.set_updated_at();

create or replace function private.audit_players_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  if current_setting('app.skip_phase3_row_audit', true) = 'on' then
    return new;
  end if;

  v_actor := private.resolve_audit_admin_id();
  if tg_op = 'UPDATE' and v_actor is not null then
    insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
    values (
      v_actor,
      'PLAYER_UPDATED',
      'PLAYER',
      new.id,
      jsonb_build_object(
        'player_code', new.player_code,
        'full_name', new.full_name,
        'phone', new.phone,
        'potential_duplicate_flag', new.potential_duplicate_flag
      )
    );
  end if;
  return new;
end;
$$;

create or replace function private.audit_questionnaires_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  if current_setting('app.skip_phase3_row_audit', true) = 'on' then
    return new;
  end if;

  v_actor := private.resolve_audit_admin_id();
  if tg_op = 'UPDATE' and v_actor is not null then
    insert into public.booking_history (
      booking_id,
      event_type,
      changed_by,
      notes,
      metadata
    ) values (
      new.booking_id,
      'QUESTIONNAIRE_UPDATED',
      v_actor,
      'Administrator updated medical questionnaire',
      jsonb_build_object(
        'questionnaire_version', new.questionnaire_version,
        'previous_answers', old.answers,
        'new_answers', new.answers
      )
    );

    insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
    values (
      v_actor,
      'QUESTIONNAIRE_UPDATED',
      'MEDICAL_QUESTIONNAIRE',
      new.id,
      jsonb_build_object(
        'booking_id', new.booking_id,
        'questionnaire_version', new.questionnaire_version
      )
    );
  end if;
  return new;
end;
$$;

create or replace trigger players_audit_au
  after update on public.players
  for each row execute function private.audit_players_changes();

create or replace trigger medical_questionnaires_audit_au
  after update on public.medical_questionnaires
  for each row execute function private.audit_questionnaires_changes();

-- 10. Public Safe Campaign Lookup RPC (returns ZERO player/admin PII)
create or replace function public.get_public_campaign_by_token(p_booking_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(coalesce(p_booking_token, ''));
  v_campaign record;
  v_sessions jsonb;
  v_sports jsonb;
  v_has_available_slots boolean := false;
begin
  if char_length(v_token) < 16 then
    return jsonb_build_object('available', false, 'reason', 'INVALID_OR_NOT_FOUND');
  end if;

  select
    c.id,
    c.campaign_name,
    c.campaign_code,
    c.description,
    c.location,
    c.start_date,
    c.end_date,
    c.status,
    c.is_active,
    cl.id as club_id,
    cl.club_name,
    cl.club_code,
    cl.logo_url
  into v_campaign
  from public.campaigns c
  join public.clubs cl on cl.id = c.club_id
  where c.booking_token = v_token
  limit 1;

  if v_campaign.id is null or v_campaign.status <> 'PUBLISHED' or not v_campaign.is_active then
    return jsonb_build_object('available', false, 'reason', 'INVALID_OR_UNAVAILABLE');
  end if;

  select exists (
    select 1
    from public.campaign_sessions cs
    join public.appointment_slots sl on sl.session_id = cs.id
    where cs.campaign_id = v_campaign.id
      and cs.status = 'OPEN'
      and sl.status = 'AVAILABLE'
      and sl.booked_count < sl.capacity
  ) into v_has_available_slots;

  select coalesce(jsonb_agg(sess_obj order by sess_date, sess_start), '[]'::jsonb)
  into v_sessions
  from (
    select
      cs.session_date as sess_date,
      cs.start_time as sess_start,
      jsonb_build_object(
        'id', cs.id,
        'sport_id', sp.id,
        'sport_name_ar', sp.sport_name_ar,
        'sport_name_en', sp.sport_name_en,
        'sport_code', sp.sport_code,
        'session_date', cs.session_date,
        'start_time', cs.start_time,
        'end_time', cs.end_time,
        'slots', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', sl.id,
              'start_time', sl.start_time,
              'end_time', sl.end_time,
              'capacity', sl.capacity,
              'booked_count', sl.booked_count,
              'remaining_capacity', greatest(0, sl.capacity - sl.booked_count),
              'status', case
                when sl.status = 'CLOSED' then 'CLOSED'
                when sl.booked_count >= sl.capacity then 'FULL'
                else 'AVAILABLE'
              end
            )
            order by sl.start_time
          )
          from public.appointment_slots sl
          where sl.session_id = cs.id
            and sl.status <> 'CLOSED'
        ), '[]'::jsonb)
      ) as sess_obj
    from public.campaign_sessions cs
    join public.sports sp on sp.id = cs.sport_id
    where cs.campaign_id = v_campaign.id
      and cs.status = 'OPEN'
      and exists (
        select 1
        from public.appointment_slots sl2
        where sl2.session_id = cs.id
          and sl2.status <> 'CLOSED'
      )
  ) sub;

  select coalesce(jsonb_agg(sp_obj order by sport_name_ar), '[]'::jsonb)
  into v_sports
  from (
    select distinct
      sp.id,
      sp.sport_name_ar,
      jsonb_build_object(
        'id', sp.id,
        'sport_name_ar', sp.sport_name_ar,
        'sport_name_en', sp.sport_name_en,
        'sport_code', sp.sport_code
      ) as sp_obj
    from public.campaign_sessions cs
    join public.sports sp on sp.id = cs.sport_id
    where cs.campaign_id = v_campaign.id
      and cs.status = 'OPEN'
      and exists (
        select 1
        from public.appointment_slots sl
        where sl.session_id = cs.id
          and sl.status = 'AVAILABLE'
          and sl.booked_count < sl.capacity
      )
  ) s;

  if not v_has_available_slots then
    return jsonb_build_object(
      'available', false,
      'reason', 'NO_AVAILABLE_SLOTS',
      'campaign', jsonb_build_object(
        'campaign_name', v_campaign.campaign_name,
        'club_name', v_campaign.club_name,
        'start_date', v_campaign.start_date,
        'end_date', v_campaign.end_date,
        'location', v_campaign.location
      )
    );
  end if;

  return jsonb_build_object(
    'available', true,
    'campaign', jsonb_build_object(
      'id', v_campaign.id,
      'campaign_name', v_campaign.campaign_name,
      'campaign_code', v_campaign.campaign_code,
      'description', v_campaign.description,
      'location', v_campaign.location,
      'start_date', v_campaign.start_date,
      'end_date', v_campaign.end_date,
      'club_name', v_campaign.club_name,
      'club_code', v_campaign.club_code,
      'logo_url', v_campaign.logo_url
    ),
    'sports', v_sports,
    'sessions', v_sessions
  );
end;
$$;

-- 11. Atomic Public Booking Submission RPC (concurrency-safe, 40-player cap enforced)
create or replace function public.submit_public_booking(
  p_booking_token text,
  p_session_id uuid,
  p_slot_id uuid,
  p_full_name text,
  p_date_of_birth date,
  p_gender text,
  p_identity_document_type text,
  p_identity_document_number text,
  p_phone text,
  p_sports_level text,
  p_guardian_name text default null,
  p_guardian_phone text default null,
  p_guardian_relationship text default null,
  p_questionnaire_answers jsonb default '{}'::jsonb,
  p_accuracy_declaration boolean default false,
  p_medical_data_consent boolean default false,
  p_guardian_consent boolean default false,
  p_questionnaire_version text default 'v1.0',
  p_honeypot text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := btrim(coalesce(p_booking_token, ''));
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_doc_type text := upper(btrim(coalesce(p_identity_document_type, '')));
  v_doc_number text := btrim(coalesce(p_identity_document_number, ''));
  v_doc_norm text;
  v_phone text := btrim(coalesce(p_phone, ''));
  v_gender text := upper(btrim(coalesce(p_gender, '')));
  v_sports_level text := upper(btrim(coalesce(p_sports_level, 'RECREATIONAL')));
  v_guardian_name text := nullif(btrim(coalesce(p_guardian_name, '')), '');
  v_guardian_phone text := nullif(btrim(coalesce(p_guardian_phone, '')), '');
  v_guardian_rel text := nullif(btrim(coalesce(p_guardian_relationship, '')), '');
  v_campaign record;
  v_session record;
  v_slot record;
  v_sport record;
  v_club record;
  v_age integer;
  v_confirmed_in_slot integer;
  v_player_id uuid;
  v_existing_player record;
  v_potential_match record;
  v_potential_dup_flag boolean := false;
  v_potential_dup_notes text := null;
  v_booking_id uuid;
  v_booking_ref text;
  v_recent_attempts integer;
  v_rate_key text;
begin
  -- Anti-spam honeypot check
  if btrim(coalesce(p_honeypot, '')) <> '' then
    raise exception 'BOOKING_REJECTED_SPAM';
  end if;

  -- Basic input validation
  if char_length(v_token) < 16 then
    raise exception 'CAMPAIGN_UNAVAILABLE';
  end if;

  if char_length(v_full_name) < 3 or char_length(v_full_name) > 180 then
    raise exception 'INVALID_PLAYER_NAME';
  end if;

  if p_date_of_birth is null or p_date_of_birth < '1930-01-01' or p_date_of_birth > (now() at time zone 'Africa/Cairo')::date then
    raise exception 'INVALID_DATE_OF_BIRTH';
  end if;

  if v_gender not in ('MALE', 'FEMALE') then
    raise exception 'INVALID_GENDER';
  end if;

  if v_doc_type not in ('NATIONAL_ID', 'BIRTH_CERTIFICATE', 'PASSPORT', 'OTHER') then
    raise exception 'INVALID_DOCUMENT_TYPE';
  end if;

  v_doc_norm := private.normalize_identity_doc(v_doc_number);
  if char_length(v_doc_norm) < 4 or char_length(v_doc_number) > 40 then
    raise exception 'INVALID_DOCUMENT_NUMBER';
  end if;

  if v_doc_type = 'NATIONAL_ID' and v_doc_norm !~ '^[0-9]{14}$' then
    raise exception 'INVALID_NATIONAL_ID_FORMAT';
  end if;

  if char_length(v_phone) < 7 or char_length(v_phone) > 30 then
    raise exception 'INVALID_PHONE';
  end if;

  if v_sports_level not in ('RECREATIONAL', 'COMPETITIVE', 'PROFESSIONAL') then
    raise exception 'INVALID_SPORTS_LEVEL';
  end if;

  if p_accuracy_declaration is distinct from true or p_medical_data_consent is distinct from true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  if p_questionnaire_answers is null or jsonb_typeof(p_questionnaire_answers) <> 'object' or not (
    p_questionnaire_answers ? 'medical_history' and
    p_questionnaire_answers ? 'cardiovascular' and
    p_questionnaire_answers ? 'respiratory' and
    p_questionnaire_answers ? 'musculoskeletal' and
    p_questionnaire_answers ? 'nervous' and
    p_questionnaire_answers ? 'lifestyle'
  ) then
    raise exception 'INCOMPLETE_QUESTIONNAIRE';
  end if;

  -- Resolve campaign strictly from token
  select * into v_campaign
  from public.campaigns
  where booking_token = v_token
  limit 1;

  if v_campaign.id is null or v_campaign.status <> 'PUBLISHED' or not v_campaign.is_active then
    raise exception 'CAMPAIGN_UNAVAILABLE';
  end if;

  select * into v_club from public.clubs where id = v_campaign.club_id;

  -- Rate limiting (max 15 attempts per 5 minutes per normalized doc/phone key)
  v_rate_key := v_doc_type || ':' || v_doc_norm || '|' || regexp_replace(v_phone, '\s+', '', 'g');
  select count(*) into v_recent_attempts
  from private.public_booking_rate_limits
  where rate_key = v_rate_key
    and created_at >= now() - interval '5 minutes';

  if v_recent_attempts >= 15 then
    raise exception 'RATE_LIMIT_EXCEEDED';
  end if;

  insert into private.public_booking_rate_limits (rate_key, campaign_id)
  values (v_rate_key, v_campaign.id);

  -- Lock target slot first to serialize concurrent reservations for this slot
  select * into v_slot
  from public.appointment_slots
  where id = p_slot_id
  for update;

  if v_slot.id is null or v_slot.session_id <> p_session_id then
    raise exception 'SLOT_NOT_FOUND';
  end if;

  select * into v_session
  from public.campaign_sessions
  where id = v_slot.session_id;

  if v_session.id is null or v_session.campaign_id <> v_campaign.id or v_session.status <> 'OPEN' then
    raise exception 'SESSION_UNAVAILABLE';
  end if;

  select * into v_sport from public.sports where id = v_session.sport_id;

  if v_slot.status = 'CLOSED' then
    raise exception 'SLOT_CLOSED';
  end if;

  if v_slot.capacity > 40 then
    raise exception 'SLOT_CAPACITY_INVALID';
  end if;

  -- Authoritative confirmed bookings count check inside transaction lock
  select count(*)::integer into v_confirmed_in_slot
  from public.bookings
  where slot_id = v_slot.id
    and status = 'CONFIRMED';

  if v_confirmed_in_slot >= v_slot.capacity or v_confirmed_in_slot >= 40 or v_slot.status = 'FULL' then
    raise exception 'SLOT_FULL';
  end if;

  -- Age calculation strictly at examination date
  v_age := extract(year from age(v_session.session_date, p_date_of_birth))::integer;
  if v_age < 3 or v_age > 100 then
    raise exception 'INVALID_DATE_OF_BIRTH';
  end if;

  -- Guardian policy for underage players (< 18 at examination date)
  if v_age < 18 then
    if v_guardian_name is null or char_length(v_guardian_name) < 3 then
      raise exception 'GUARDIAN_INFO_REQUIRED';
    end if;
    if v_guardian_phone is null or char_length(v_guardian_phone) < 7 then
      raise exception 'GUARDIAN_INFO_REQUIRED';
    end if;
    if v_guardian_rel is null then
      raise exception 'GUARDIAN_INFO_REQUIRED';
    end if;
    if p_guardian_consent is distinct from true then
      raise exception 'GUARDIAN_CONSENT_REQUIRED';
    end if;
  end if;

  -- Suppress redundant admin-only row update audit triggers during atomic public submission
  perform set_config('app.skip_phase3_row_audit', 'on', true);

  -- Exact normalized identity-document matching
  select * into v_existing_player
  from public.players
  where identity_document_type = v_doc_type
    and identity_document_normalized = v_doc_norm
  for update;

  if v_existing_player.id is not null then
    v_player_id := v_existing_player.id;

    -- Prevent duplicate active booking in the same campaign
    if exists (
      select 1
      from public.bookings b
      where b.player_id = v_player_id
        and b.campaign_id = v_campaign.id
        and b.status = 'CONFIRMED'
    ) then
      raise exception 'DUPLICATE_CAMPAIGN_BOOKING';
    end if;

    update public.players
    set full_name = v_full_name,
        date_of_birth = p_date_of_birth,
        gender = v_gender,
        phone = v_phone,
        sports_level = v_sports_level,
        guardian_name = coalesce(v_guardian_name, guardian_name),
        guardian_phone = coalesce(v_guardian_phone, guardian_phone),
        guardian_relationship = coalesce(v_guardian_rel, guardian_relationship)
    where id = v_player_id;
  else
    -- Flag potential name+DOB or phone matches for admin review without auto-merging
    select id, player_code, full_name
    into v_potential_match
    from public.players
    where (lower(btrim(full_name)) = lower(v_full_name) and date_of_birth = p_date_of_birth)
       or phone = v_phone
    order by created_at asc
    limit 1;

    if v_potential_match.id is not null then
      v_potential_dup_flag := true;
      v_potential_dup_notes := 'Potential match with existing player ' || v_potential_match.player_code || ' (' || v_potential_match.full_name || ')';
    end if;

    insert into public.players (
      full_name,
      date_of_birth,
      gender,
      identity_document_type,
      identity_document_number,
      phone,
      sports_level,
      guardian_name,
      guardian_phone,
      guardian_relationship,
      potential_duplicate_flag,
      potential_duplicate_notes
    ) values (
      v_full_name,
      p_date_of_birth,
      v_gender,
      v_doc_type,
      v_doc_number,
      v_phone,
      v_sports_level,
      v_guardian_name,
      v_guardian_phone,
      v_guardian_rel,
      v_potential_dup_flag,
      v_potential_dup_notes
    )
    returning id into v_player_id;
  end if;

  -- Create confirmed booking
  insert into public.bookings (
    player_id,
    campaign_id,
    session_id,
    slot_id,
    club_id,
    sport_id,
    sports_level,
    age_at_examination,
    status
  ) values (
    v_player_id,
    v_campaign.id,
    v_session.id,
    v_slot.id,
    v_campaign.club_id,
    v_session.sport_id,
    v_sports_level,
    v_age,
    'CONFIRMED'
  )
  returning id, booking_reference into v_booking_id, v_booking_ref;

  -- Store versioned medical questionnaire linked 1:1 to this booking
  insert into public.medical_questionnaires (
    booking_id,
    questionnaire_version,
    answers,
    accuracy_declaration,
    medical_data_consent,
    guardian_consent
  ) values (
    v_booking_id,
    coalesce(nullif(btrim(p_questionnaire_version), ''), 'v1.0'),
    p_questionnaire_answers,
    true,
    true,
    case when v_age < 18 then true else coalesce(p_guardian_consent, false) end
  );

  -- Synchronize slot booked_count and FULL/AVAILABLE status cleanly
  perform set_config('app.allow_booked_count_sync', 'on', true);
  update public.appointment_slots
  set booked_count = v_confirmed_in_slot + 1,
      status = case when (v_confirmed_in_slot + 1) >= capacity then 'FULL' else 'AVAILABLE' end
  where id = v_slot.id;
  perform set_config('app.allow_booked_count_sync', 'off', true);

  -- Record booking history and audit log
  insert into public.booking_history (
    booking_id,
    event_type,
    new_session_id,
    new_slot_id,
    notes,
    metadata
  ) values (
    v_booking_id,
    'BOOKING_CREATED',
    v_session.id,
    v_slot.id,
    'Public player registration and medical questionnaire submitted',
    jsonb_build_object(
      'booking_reference', v_booking_ref,
      'age_at_examination', v_age,
      'potential_duplicate_flag', v_potential_dup_flag
    )
  );

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    null,
    'PUBLIC_BOOKING_CONFIRMED',
    'BOOKING',
    v_booking_id,
    jsonb_build_object(
      'booking_reference', v_booking_ref,
      'campaign_name', v_campaign.campaign_name,
      'club_name', v_club.club_name,
      'sport_name_ar', v_sport.sport_name_ar,
      'sport_name_en', v_sport.sport_name_en,
      'session_date', v_session.session_date,
      'slot_start', v_slot.start_time,
      'slot_end', v_slot.end_time
    )
  );

  perform set_config('app.skip_phase3_row_audit', 'off', true);

  return jsonb_build_object(
    'booking_reference', v_booking_ref,
    'player_name', v_full_name,
    'club_name', v_club.club_name,
    'campaign_name', v_campaign.campaign_name,
    'sport_name_ar', v_sport.sport_name_ar,
    'sport_name_en', v_sport.sport_name_en,
    'session_date', v_session.session_date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time,
    'location', v_campaign.location,
    'age_at_examination', v_age,
    'sports_level', v_sports_level
  );
end;
$$;

-- 12. Admin Cancel Booking RPC (atomic slot capacity release + history + audit log)
create or replace function public.admin_cancel_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_booking record;
  v_confirmed_count integer;
begin
  if not private.is_active_admin() then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  v_admin_id := (select auth.uid());

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  if v_booking.status = 'CANCELLED' then
    raise exception 'Booking is already cancelled';
  end if;

  perform 1
  from public.appointment_slots
  where id = v_booking.slot_id
  for update;

  update public.bookings
  set status = 'CANCELLED',
      cancellation_reason = nullif(btrim(coalesce(p_reason, '')), ''),
      cancelled_at = now(),
      cancelled_by = v_admin_id
  where id = v_booking.id;

  select count(*)::integer into v_confirmed_count
  from public.bookings
  where slot_id = v_booking.slot_id
    and status = 'CONFIRMED';

  perform set_config('app.allow_booked_count_sync', 'on', true);
  update public.appointment_slots
  set booked_count = v_confirmed_count,
      status = case
        when status = 'CLOSED' then 'CLOSED'
        when v_confirmed_count >= capacity then 'FULL'
        else 'AVAILABLE'
      end
  where id = v_booking.slot_id;
  perform set_config('app.allow_booked_count_sync', 'off', true);

  insert into public.booking_history (
    booking_id,
    event_type,
    old_session_id,
    old_slot_id,
    changed_by,
    notes,
    metadata
  ) values (
    v_booking.id,
    'BOOKING_CANCELLED',
    v_booking.session_id,
    v_booking.slot_id,
    v_admin_id,
    nullif(btrim(coalesce(p_reason, '')), ''),
    jsonb_build_object('booking_reference', v_booking.booking_reference)
  );

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_admin_id,
    'BOOKING_CANCELLED',
    'BOOKING',
    v_booking.id,
    jsonb_build_object(
      'booking_reference', v_booking.booking_reference,
      'reason', nullif(btrim(coalesce(p_reason, '')), '')
    )
  );

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'status', 'CANCELLED',
    'slot_booked_count', v_confirmed_count
  );
end;
$$;

-- 13. Admin Reschedule Booking RPC (deadlock-safe ordered slot locking + capacity enforcement)
create or replace function public.admin_reschedule_booking(
  p_booking_id uuid,
  p_new_slot_id uuid,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_booking record;
  v_player_dob date;
  v_old_slot record;
  v_new_slot record;
  v_new_session record;
  v_old_confirmed integer;
  v_new_confirmed integer;
  v_new_age integer;
  v_locked_id uuid;
begin
  if not private.is_active_admin() then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  v_admin_id := (select auth.uid());

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  if v_booking.status <> 'CONFIRMED' then
    raise exception 'Only confirmed bookings can be rescheduled';
  end if;

  if v_booking.slot_id = p_new_slot_id then
    raise exception 'New appointment slot must be different from current slot';
  end if;

  -- Lock slots in consistent UUID order to prevent deadlocks
  for v_locked_id in
    select id
    from public.appointment_slots
    where id in (v_booking.slot_id, p_new_slot_id)
    order by id
    for update
  loop
    null;
  end loop;

  select * into v_old_slot from public.appointment_slots where id = v_booking.slot_id;
  select * into v_new_slot from public.appointment_slots where id = p_new_slot_id;

  if v_new_slot.id is null then
    raise exception 'Target appointment slot not found';
  end if;

  select * into v_new_session from public.campaign_sessions where id = v_new_slot.session_id;
  if v_new_session.id is null or v_new_session.campaign_id <> v_booking.campaign_id then
    raise exception 'Rescheduled slot must belong to the same campaign';
  end if;

  if v_new_session.status <> 'OPEN' or v_new_slot.status = 'CLOSED' then
    raise exception 'Target session or appointment slot is closed';
  end if;

  select count(*)::integer into v_new_confirmed
  from public.bookings
  where slot_id = v_new_slot.id
    and status = 'CONFIRMED';

  if v_new_confirmed >= v_new_slot.capacity or v_new_confirmed >= 40 or v_new_slot.status = 'FULL' then
    raise exception 'SLOT_FULL';
  end if;

  select date_of_birth into v_player_dob from public.players where id = v_booking.player_id;
  v_new_age := extract(year from age(v_new_session.session_date, v_player_dob))::integer;

  update public.bookings
  set session_id = v_new_session.id,
      slot_id = v_new_slot.id,
      sport_id = v_new_session.sport_id,
      age_at_examination = v_new_age
  where id = v_booking.id;

  select count(*)::integer into v_old_confirmed
  from public.bookings
  where slot_id = v_old_slot.id
    and status = 'CONFIRMED';

  perform set_config('app.allow_booked_count_sync', 'on', true);

  update public.appointment_slots
  set booked_count = v_old_confirmed,
      status = case
        when status = 'CLOSED' then 'CLOSED'
        when v_old_confirmed >= capacity then 'FULL'
        else 'AVAILABLE'
      end
  where id = v_old_slot.id;

  update public.appointment_slots
  set booked_count = v_new_confirmed + 1,
      status = case
        when (v_new_confirmed + 1) >= capacity then 'FULL'
        else 'AVAILABLE'
      end
  where id = v_new_slot.id;

  perform set_config('app.allow_booked_count_sync', 'off', true);

  insert into public.booking_history (
    booking_id,
    event_type,
    old_session_id,
    old_slot_id,
    new_session_id,
    new_slot_id,
    changed_by,
    notes,
    metadata
  ) values (
    v_booking.id,
    'BOOKING_RESCHEDULED',
    v_booking.session_id,
    v_old_slot.id,
    v_new_session.id,
    v_new_slot.id,
    v_admin_id,
    nullif(btrim(coalesce(p_notes, '')), ''),
    jsonb_build_object(
      'booking_reference', v_booking.booking_reference,
      'old_start', v_old_slot.start_time,
      'old_end', v_old_slot.end_time,
      'new_start', v_new_slot.start_time,
      'new_end', v_new_slot.end_time,
      'new_session_date', v_new_session.session_date
    )
  );

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_admin_id,
    'BOOKING_RESCHEDULED',
    'BOOKING',
    v_booking.id,
    jsonb_build_object(
      'booking_reference', v_booking.booking_reference,
      'old_slot_id', v_old_slot.id,
      'new_slot_id', v_new_slot.id,
      'new_session_date', v_new_session.session_date
    )
  );

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'new_session_id', v_new_session.id,
    'new_slot_id', v_new_slot.id,
    'age_at_examination', v_new_age
  );
end;
$$;

-- 14. Admin Update Correctable Registration Info RPC (syncs player + booking + age + history + audit)
create or replace function public.admin_update_booking_registration(
  p_booking_id uuid,
  p_full_name text,
  p_date_of_birth date,
  p_gender text,
  p_identity_document_type text,
  p_identity_document_number text,
  p_phone text,
  p_sports_level text,
  p_guardian_name text default null,
  p_guardian_phone text default null,
  p_guardian_relationship text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_booking record;
  v_session_date date;
  v_age integer;
  v_doc_type text := upper(btrim(coalesce(p_identity_document_type, '')));
  v_doc_number text := btrim(coalesce(p_identity_document_number, ''));
  v_doc_norm text;
  v_gender text := upper(btrim(coalesce(p_gender, '')));
  v_sports_level text := upper(btrim(coalesce(p_sports_level, 'RECREATIONAL')));
begin
  if not private.is_active_admin() then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  v_admin_id := (select auth.uid());

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  select session_date into v_session_date
  from public.campaign_sessions
  where id = v_booking.session_id;

  v_doc_norm := private.normalize_identity_doc(v_doc_number);
  if v_doc_type = 'NATIONAL_ID' and v_doc_norm !~ '^[0-9]{14}$' then
    raise exception 'INVALID_NATIONAL_ID_FORMAT';
  end if;

  v_age := extract(year from age(v_session_date, p_date_of_birth))::integer;
  if v_age < 3 or v_age > 100 then
    raise exception 'INVALID_DATE_OF_BIRTH';
  end if;

  if v_age < 18 and (
    nullif(btrim(coalesce(p_guardian_name, '')), '') is null or
    nullif(btrim(coalesce(p_guardian_phone, '')), '') is null or
    nullif(btrim(coalesce(p_guardian_relationship, '')), '') is null
  ) then
    raise exception 'GUARDIAN_INFO_REQUIRED';
  end if;

  perform set_config('app.skip_phase3_row_audit', 'on', true);

  update public.players
  set full_name = btrim(p_full_name),
      date_of_birth = p_date_of_birth,
      gender = v_gender,
      identity_document_type = v_doc_type,
      identity_document_number = v_doc_number,
      phone = btrim(p_phone),
      sports_level = v_sports_level,
      guardian_name = nullif(btrim(coalesce(p_guardian_name, '')), ''),
      guardian_phone = nullif(btrim(coalesce(p_guardian_phone, '')), ''),
      guardian_relationship = nullif(btrim(coalesce(p_guardian_relationship, '')), '')
  where id = v_booking.player_id;

  update public.bookings
  set sports_level = v_sports_level,
      age_at_examination = v_age
  where id = v_booking.id;

  insert into public.booking_history (
    booking_id,
    event_type,
    changed_by,
    notes,
    metadata
  ) values (
    v_booking.id,
    'REGISTRATION_UPDATED',
    v_admin_id,
    coalesce(nullif(btrim(coalesce(p_notes, '')), ''), 'Administrator updated registration details'),
    jsonb_build_object(
      'booking_reference', v_booking.booking_reference,
      'age_at_examination', v_age,
      'sports_level', v_sports_level
    )
  );

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_admin_id,
    'REGISTRATION_UPDATED',
    'BOOKING',
    v_booking.id,
    jsonb_build_object(
      'booking_reference', v_booking.booking_reference,
      'player_id', v_booking.player_id,
      'full_name', btrim(p_full_name)
    )
  );

  perform set_config('app.skip_phase3_row_audit', 'off', true);

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'age_at_examination', v_age
  );
end;
$$;

-- 15. Function & Table Privileges and Strict Row Level Security
revoke all on private.public_booking_rate_limits from public, anon, authenticated;
grant all on private.public_booking_rate_limits to service_role;

revoke all on function private.normalize_identity_doc(text) from public, anon, authenticated;
revoke all on function private.normalize_player() from public, anon, authenticated;
revoke all on function private.audit_players_changes() from public, anon, authenticated;
revoke all on function private.audit_questionnaires_changes() from public, anon, authenticated;

revoke all on function public.get_public_campaign_by_token(text) from public;
grant execute on function public.get_public_campaign_by_token(text) to anon, authenticated, service_role;

revoke all on function public.submit_public_booking(text, uuid, uuid, text, date, text, text, text, text, text, text, text, text, jsonb, boolean, boolean, boolean, text, text) from public;
grant execute on function public.submit_public_booking(text, uuid, uuid, text, date, text, text, text, text, text, text, text, text, jsonb, boolean, boolean, boolean, text, text) to anon, authenticated, service_role;

revoke all on function public.admin_cancel_booking(uuid, text) from public, anon;
grant execute on function public.admin_cancel_booking(uuid, text) to authenticated, service_role;

revoke all on function public.admin_reschedule_booking(uuid, uuid, text) from public, anon;
grant execute on function public.admin_reschedule_booking(uuid, uuid, text) to authenticated, service_role;

revoke all on function public.admin_update_booking_registration(uuid, text, date, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_update_booking_registration(uuid, text, date, text, text, text, text, text, text, text, text, text) to authenticated, service_role;

revoke all on public.players, public.bookings, public.booking_history, public.medical_questionnaires from public, anon, authenticated;

-- Admins can SELECT and UPDATE correctable fields; INSERTs go through atomic RPCs; NO DELETE allowed
grant select, update on public.players to authenticated;
grant select, update on public.bookings to authenticated;
grant select, insert on public.booking_history to authenticated;
grant select, update on public.medical_questionnaires to authenticated;

grant all on public.players, public.bookings, public.booking_history, public.medical_questionnaires to service_role;

alter table public.players enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_history enable row level security;
alter table public.medical_questionnaires enable row level security;

create policy players_select_policy
  on public.players
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy players_update_policy
  on public.players
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy bookings_select_policy
  on public.bookings
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy bookings_update_policy
  on public.bookings
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy booking_history_select_policy
  on public.booking_history
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy booking_history_insert_policy
  on public.booking_history
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy medical_questionnaires_select_policy
  on public.medical_questionnaires
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy medical_questionnaires_update_policy
  on public.medical_questionnaires
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
