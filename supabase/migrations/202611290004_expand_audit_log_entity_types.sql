-- Expand audit_logs entity_type constraint for Phase 2 Campaign & Scheduling entities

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
      'SYSTEM'
    )
  );
