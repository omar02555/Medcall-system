import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

if (!isSupabaseConfigured) {
  console.error(
    'MEDCALL configuration error: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be defined.',
  );
}

export const supabase = createClient<Database>(
  supabaseUrl ?? 'https://invalid-project.supabase.co',
  supabasePublishableKey ?? 'invalid-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
