-- MEDCALL First Administrator Bootstrap Script
-- Run this in the Supabase Dashboard SQL Editor AFTER creating the admin user in:
-- Authentication -> Users -> Add user (with Auto Confirm User enabled)
--
-- Replace the email and full name below with your real administrator details.

do $$
declare
  v_email text := lower(btrim('admin@medcall.eg'));
  v_full_name text := 'MEDCALL System Administrator';
  v_user_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = v_email
  limit 1;

  if v_user_id is null then
    raise exception 'No auth.users account found for email %. Create the user in Authentication -> Users first.', v_email;
  end if;

  insert into public.admin_profiles (id, full_name, email, role, is_active)
  values (v_user_id, v_full_name, v_email, 'ADMIN', true)
  on conflict (id) do update
    set full_name = excluded.full_name,
        is_active = true,
        role = 'ADMIN';

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, details)
  values (
    v_user_id,
    'ADMIN_CREATED',
    'ADMIN_PROFILE',
    v_user_id,
    jsonb_build_object('full_name', v_full_name, 'email', v_email, 'via', 'sql_bootstrap')
  );
end $$;
