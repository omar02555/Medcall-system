-- MEDCALL Phase 5 Update:
-- 1. Multiple contact persons per club (public.club_contacts)
-- 2. Campaign Medical Level classification (LEVEL_2 / LEVEL_3)
-- 3. Support INDIVIDUAL_DOCX in generated_documents & expose medical_level in public RPCs

-- ============================================================
-- 1. CLUB CONTACTS TABLE
-- ============================================================
create table if not exists public.club_contacts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  contact_name text not null,
  contact_phone text not null,
  role_title text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint club_contacts_name_len check (char_length(btrim(contact_name)) between 2 and 120),
  constraint club_contacts_phone_len check (char_length(btrim(contact_phone)) between 5 and 40)
);

create index if not exists club_contacts_club_id_idx
  on public.club_contacts (club_id, is_primary desc, created_at asc);

create or replace trigger club_contacts_set_updated_at
  before update on public.club_contacts
  for each row execute function private.set_updated_at();

revoke all on public.club_contacts from public, anon, authenticated;
grant select, insert, update, delete on public.club_contacts to authenticated;
grant all on public.club_contacts to service_role;

alter table public.club_contacts enable row level security;

drop policy if exists club_contacts_select_policy on public.club_contacts;
create policy club_contacts_select_policy
  on public.club_contacts
  for select
  to authenticated
  using ((select private.is_active_admin()));

drop policy if exists club_contacts_insert_policy on public.club_contacts;
create policy club_contacts_insert_policy
  on public.club_contacts
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

drop policy if exists club_contacts_update_policy on public.club_contacts;
create policy club_contacts_update_policy
  on public.club_contacts
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

drop policy if exists club_contacts_delete_policy on public.club_contacts;
create policy club_contacts_delete_policy
  on public.club_contacts
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Backfill existing primary contact fields into club_contacts idempotently
insert into public.club_contacts (club_id, contact_name, contact_phone, is_primary)
select c.id, btrim(c.contact_person), coalesce(nullif(btrim(c.contact_phone), ''), '—'), true
from public.clubs c
where nullif(btrim(coalesce(c.contact_person, '')), '') is not null
  and not exists (
    select 1 from public.club_contacts cc where cc.club_id = c.id
  );

-- ============================================================
-- 2. CAMPAIGN MEDICAL LEVEL (LEVEL_2 / LEVEL_3)
-- ============================================================
alter table public.campaigns
  add column if not exists medical_level text not null default 'LEVEL_2';

alter table public.campaigns
  drop constraint if exists campaigns_medical_level_chk,
  add constraint campaigns_medical_level_chk check (medical_level in ('LEVEL_2', 'LEVEL_3'));

-- ============================================================
-- 3. ALLOW INDIVIDUAL_DOCX IN GENERATED DOCUMENTS
-- ============================================================
alter table public.generated_documents
  drop constraint if exists generated_documents_type_chk,
  add constraint generated_documents_type_chk check (
    document_type in (
      'INDIVIDUAL_PDF',
      'INDIVIDUAL_DOCX',
      'BULK_ZIP',
      'PRINT_BATCH',
      'DAILY_EXCEL',
      'HISTORICAL_EXCEL'
    )
  );

alter table public.generated_documents
  drop constraint if exists generated_documents_individual_booking_chk,
  add constraint generated_documents_individual_booking_chk check (
    document_type not in ('INDIVIDUAL_PDF', 'INDIVIDUAL_DOCX')
    or (booking_id is not null and player_id is not null)
  );

-- ============================================================
-- 4. UPDATE PUBLIC BOOKING RPCs TO EXPOSE medical_level
-- ============================================================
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
    c.medical_level,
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
        'location', v_campaign.location,
        'medical_level', coalesce(v_campaign.medical_level, 'LEVEL_2')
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
      'medical_level', coalesce(v_campaign.medical_level, 'LEVEL_2'),
      'club_name', v_campaign.club_name,
      'club_code', v_campaign.club_code,
      'logo_url', v_campaign.logo_url
    ),
    'sports', v_sports,
    'sessions', v_sessions
  );
end;
$$;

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
    'sports_level', v_sports_level,
    'medical_level', coalesce(v_campaign.medical_level, 'LEVEL_2')
  );
end;
$$;

