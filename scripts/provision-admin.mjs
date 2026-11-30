import { createClient } from '@supabase/supabase-js';

/**
 * Server-side CLI utility for securely provisioning an internal MEDCALL administrator.
 * Never import or expose SUPABASE_SERVICE_ROLE_KEY inside the browser frontend.
 *
 * Usage:
 *   SUPABASE_URL="https://xpcthwsvhiadqbutizfr.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" \
 *   node scripts/provision-admin.mjs "Full Name" "admin@medcall.eg" "StrongPassword123!"
 */

const [, , fullNameArg, emailArg, passwordArg] = process.argv;

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required.');
  process.exit(1);
}

if (!fullNameArg || !emailArg || !passwordArg) {
  console.error('Usage: node scripts/provision-admin.mjs "<Full Name>" "<email>" "<password>"');
  process.exit(1);
}

const fullName = fullNameArg.trim();
const email = emailArg.trim().toLowerCase();
const password = passwordArg;

if (fullName.length < 2) {
  console.error('Error: Full name must be at least 2 characters.');
  process.exit(1);
}

if (password.length < 8) {
  console.error('Error: Password must be at least 8 characters.');
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'ADMIN' },
    user_metadata: { full_name: fullName },
  });

  if (authError || !createdAuth.user) {
    console.error('Failed to create Supabase Auth user:', authError?.message);
    process.exit(1);
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('admin_profiles')
    .insert({
      id: createdAuth.user.id,
      full_name: fullName,
      email,
      role: 'ADMIN',
      is_active: true,
    })
    .select('*')
    .single();

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    console.error('Failed to insert admin_profiles row:', profileError.message);
    process.exit(1);
  }

  await supabaseAdmin.from('audit_logs').insert({
    admin_id: profile.id,
    action: 'ADMIN_CREATED',
    entity_type: 'ADMIN_PROFILE',
    entity_id: profile.id,
    details: {
      full_name: profile.full_name,
      email: profile.email,
      role: profile.role,
      via: 'cli_bootstrap',
    },
  });

  console.log('Provisioned MEDCALL System Administrator:', {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    role: profile.role,
    is_active: profile.is_active,
  });
}

void main();
