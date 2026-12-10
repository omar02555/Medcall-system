import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://xpcthwsvhiadqbutizfr.supabase.co';
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  'sb_publishable_0CzCDRMkP_q18Yg1PqgZcg_9Ni5j4Nf';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

if (!isSupabaseConfigured) {
  console.error(
    'MEDCALL configuration error: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be defined.',
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
