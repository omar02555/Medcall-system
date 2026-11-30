import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface ProvisionAdminPayload {
  full_name?: string;
  email?: string;
  password?: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing authorization bearer token' }, 401);
  }

  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const {
    data: { user: callerUser },
    error: callerAuthError,
  } = await supabaseAdmin.auth.getUser(jwt);

  if (callerAuthError || !callerUser) {
    return jsonResponse({ error: 'Invalid or expired session token' }, 401);
  }

  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('admin_profiles')
    .select('id, email, role, is_active')
    .eq('id', callerUser.id)
    .maybeSingle();

  if (
    callerProfileError ||
    !callerProfile ||
    callerProfile.role !== 'ADMIN' ||
    !callerProfile.is_active
  ) {
    return jsonResponse({ error: 'Active administrator privileges are required' }, 403);
  }

  let payload: ProvisionAdminPayload;
  try {
    payload = (await req.json()) as ProvisionAdminPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const fullName = (payload.full_name ?? '').trim();
  const email = (payload.email ?? '').trim().toLowerCase();
  const password = payload.password ?? '';

  if (fullName.length < 2 || fullName.length > 120) {
    return jsonResponse({ error: 'Full name must be between 2 and 120 characters' }, 400);
  }

  if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
    return jsonResponse({ error: 'Please provide a valid administrator email address' }, 400);
  }

  if (password.length < 8) {
    return jsonResponse({ error: 'Initial password must be at least 8 characters long' }, 400);
  }

  const { data: existingProfile } = await supabaseAdmin
    .from('admin_profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    return jsonResponse({ error: 'An administrator account with this email already exists' }, 409);
  }

  const { data: createdAuth, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: 'ADMIN' },
    user_metadata: { full_name: fullName },
  });

  if (createUserError || !createdAuth.user) {
    return jsonResponse(
      { error: createUserError?.message ?? 'Failed to provision authentication user' },
      400,
    );
  }

  const { data: insertedProfile, error: insertProfileError } = await supabaseAdmin
    .from('admin_profiles')
    .insert({
      id: createdAuth.user.id,
      full_name: fullName,
      email,
      role: 'ADMIN',
      is_active: true,
    })
    .select('id, full_name, email, role, is_active, created_at, updated_at')
    .single();

  if (insertProfileError) {
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    return jsonResponse({ error: insertProfileError.message }, 400);
  }

  await supabaseAdmin.from('audit_logs').insert({
    admin_id: callerUser.id,
    action: 'ADMIN_PROVISIONED',
    entity_type: 'ADMIN_PROFILE',
    entity_id: insertedProfile.id,
    details: {
      full_name: insertedProfile.full_name,
      email: insertedProfile.email,
      role: insertedProfile.role,
      provisioned_by_email: callerProfile.email,
    },
  });

  return jsonResponse({ admin: insertedProfile }, 201);
});
