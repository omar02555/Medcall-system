import { supabase } from '@/lib/supabase';
import type { AdminProfile } from '@/types/domain';

export async function fetchAdminProfiles(): Promise<AdminProfile[]> {
  const { data, error } = await supabase
    .from('admin_profiles')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function updateAdminFullName(id: string, fullName: string): Promise<AdminProfile> {
  const { data, error } = await supabase
    .from('admin_profiles')
    .update({ full_name: fullName.trim() })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function setAdminActiveStatus(id: string, isActive: boolean): Promise<AdminProfile> {
  const { data, error } = await supabase
    .from('admin_profiles')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export interface ProvisionAdminInput {
  full_name: string;
  email: string;
  password: string;
}

export async function provisionAdministrator(input: ProvisionAdminInput): Promise<AdminProfile> {
  const { data, error } = await supabase.functions.invoke<{
    admin?: AdminProfile;
    error?: string;
  }>('provision-admin', {
    body: {
      full_name: input.full_name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
    },
  });

  if (error) {
    throw error;
  }

  if (data?.error || !data?.admin) {
    throw new Error(data?.error ?? 'PROVISION_FAILED');
  }

  return data.admin;
}
