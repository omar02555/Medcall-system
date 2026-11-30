-- MEDCALL Phase 4: Generated Documents History, Audit Expansion & Private Document Storage

-- 1. Expand audit_logs entity_type constraint for Phase 4 document/report entities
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
      'GENERATED_DOCUMENT',
      'EXCEL_REPORT',
      'PRINT_BATCH',
      'SYSTEM'
    )
  );

-- 2. Generated documents & export history table
create table if not exists public.generated_documents (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid,
  booking_id uuid references public.bookings(id) on delete restrict,
  player_id uuid references public.players(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete restrict,
  club_id uuid references public.clubs(id) on delete restrict,
  document_type text not null,
  template_version text not null default 'DRAFT-v1',
  file_name text not null,
  storage_path text,
  record_count integer not null default 1,
  generated_by uuid references public.admin_profiles(id) on delete restrict default private.resolve_audit_admin_id(),
  generated_at timestamptz not null default now(),
  generation_status text not null default 'GENERATED',
  error_message text,
  created_at timestamptz not null default now(),
  constraint generated_documents_type_chk check (
    document_type in ('INDIVIDUAL_PDF', 'BULK_ZIP', 'PRINT_BATCH', 'DAILY_EXCEL', 'HISTORICAL_EXCEL')
  ),
  constraint generated_documents_status_chk check (
    generation_status in ('GENERATED', 'FAILED')
  ),
  constraint generated_documents_record_count_chk check (record_count >= 0),
  constraint generated_documents_individual_booking_chk check (
    document_type <> 'INDIVIDUAL_PDF'
    or (booking_id is not null and player_id is not null)
  )
);

create index if not exists generated_documents_generated_at_idx
  on public.generated_documents (generated_at desc);

create index if not exists generated_documents_booking_idx
  on public.generated_documents (booking_id, generated_at desc)
  where booking_id is not null;

create index if not exists generated_documents_campaign_idx
  on public.generated_documents (campaign_id, generated_at desc)
  where campaign_id is not null;

create index if not exists generated_documents_batch_idx
  on public.generated_documents (batch_id)
  where batch_id is not null;

-- 3. Automatic tamper-resistant audit logging on generated_documents
create or replace function private.audit_generated_documents_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_action text;
  v_entity_type text;
begin
  v_actor := coalesce(new.generated_by, private.resolve_audit_admin_id());
  if v_actor is null then
    return new;
  end if;

  if new.generation_status = 'FAILED' then
    v_action := 'PDF_GENERATION_FAILED';
    v_entity_type := 'GENERATED_DOCUMENT';
  elsif new.document_type = 'INDIVIDUAL_PDF' then
    v_action := 'PDF_GENERATED';
    v_entity_type := 'GENERATED_DOCUMENT';
  elsif new.document_type = 'BULK_ZIP' then
    v_action := 'BULK_ZIP_EXPORTED';
    v_entity_type := 'GENERATED_DOCUMENT';
  elsif new.document_type = 'PRINT_BATCH' then
    v_action := 'PRINT_BATCH_CREATED';
    v_entity_type := 'PRINT_BATCH';
  elsif new.document_type = 'DAILY_EXCEL' then
    v_action := 'DAILY_EXCEL_EXPORTED';
    v_entity_type := 'EXCEL_REPORT';
  elsif new.document_type = 'HISTORICAL_EXCEL' then
    v_action := 'HISTORICAL_EXCEL_EXPORTED';
    v_entity_type := 'EXCEL_REPORT';
  else
    v_action := 'PDF_GENERATED';
    v_entity_type := 'GENERATED_DOCUMENT';
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_actor,
    v_action,
    v_entity_type,
    new.id,
    jsonb_strip_nulls(jsonb_build_object(
      'document_type', new.document_type,
      'template_version', new.template_version,
      'file_name', new.file_name,
      'generation_status', new.generation_status,
      'record_count', new.record_count,
      'booking_id', new.booking_id,
      'campaign_id', new.campaign_id,
      'club_id', new.club_id,
      'batch_id', new.batch_id,
      'error_message', new.error_message
    ))
  );

  return new;
end;
$$;

create or replace trigger generated_documents_audit_ai
  after insert on public.generated_documents
  for each row execute function private.audit_generated_documents_insert();

-- 4. RPC to record individual PDF downloads strictly for active administrators
create or replace function public.log_document_download(
  p_generated_document_id uuid default null,
  p_booking_id uuid default null,
  p_file_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Active administrator privileges required' using errcode = '42501';
  end if;

  v_admin_id := (select auth.uid());

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_admin_id,
    'PDF_DOWNLOADED',
    'GENERATED_DOCUMENT',
    coalesce(p_generated_document_id, p_booking_id),
    jsonb_strip_nulls(jsonb_build_object(
      'generated_document_id', p_generated_document_id,
      'booking_id', p_booking_id,
      'file_name', nullif(btrim(coalesce(p_file_name, '')), '')
    ))
  );
end;
$$;

revoke all on function public.log_document_download(uuid, uuid, text) from public, anon;
grant execute on function public.log_document_download(uuid, uuid, text) to authenticated;

-- 5. Least-privilege grants & RLS on generated_documents
revoke all on public.generated_documents from public, anon, authenticated;
grant select, insert, update on public.generated_documents to authenticated;
grant all on public.generated_documents to service_role;

alter table public.generated_documents enable row level security;

create policy generated_documents_select_policy
  on public.generated_documents
  for select
  to authenticated
  using ((select private.is_active_admin()));

create policy generated_documents_insert_policy
  on public.generated_documents
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    and (generated_by is null or generated_by = (select auth.uid()))
  );

create policy generated_documents_update_policy
  on public.generated_documents
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- 6. Private Storage Bucket for generated medical PDFs and temporary batch ZIPs (no public URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'medcall-documents',
  'medcall-documents',
  false,
  52428800,
  array[
    'application/pdf',
    'application/zip',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "medcall_docs_admin_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'medcall-documents'
    and (select private.is_active_admin())
  );

create policy "medcall_docs_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'medcall-documents'
    and (select private.is_active_admin())
  );

create policy "medcall_docs_admin_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'medcall-documents'
    and (select private.is_active_admin())
  )
  with check (
    bucket_id = 'medcall-documents'
    and (select private.is_active_admin())
  );

create policy "medcall_docs_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'medcall-documents'
    and (select private.is_active_admin())
  );
