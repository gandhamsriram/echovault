import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

function validateConfig(): { isValid: boolean; error: string | null } {
  if (!supabaseUrl || !supabasePublishableKey) {
    return {
      isValid: false,
      error:
        'Supabase configuration is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local.',
    };
  }

  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return {
        isValid: false,
        error: 'VITE_SUPABASE_URL must use https:// (except localhost during local testing).',
      };
    }
  } catch {
    return {
      isValid: false,
      error: 'VITE_SUPABASE_URL is not a valid URL.',
    };
  }

  return { isValid: true, error: null };
}

const configCheck = validateConfig();

export const supabaseConfigError: string | null = configCheck.error;

export const supabase: SupabaseClient | null = configCheck.isValid
  ? createClient(supabaseUrl!, supabasePublishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? 'Supabase client is not initialized.');
  }
  return supabase;
}
