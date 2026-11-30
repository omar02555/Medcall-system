-- Refine admin_profiles audit trigger so service-side provisioning (Edge Function / CLI)
-- can attribute ADMIN_PROVISIONED directly to the calling administrator without duplicate audit rows.

create or replace function private.audit_admin_profiles_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_actor_id uuid;
begin
  v_actor_id := private.resolve_audit_admin_id();

  if tg_op = 'INSERT' then
    if v_actor_id is null then
      return new;
    end if;
    v_action := 'ADMIN_CREATED';
  elsif old.is_active is distinct from new.is_active then
    v_action := case when new.is_active then 'ADMIN_ACTIVATED' else 'ADMIN_DEACTIVATED' end;
  else
    v_action := 'ADMIN_UPDATED';
  end if;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    coalesce(v_actor_id, new.id),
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
