import { getSupabaseClient } from '../lib/supabase';
import type { ProfileRow } from '../types/database';

export async function fetchUserProfile(userId: string): Promise<ProfileRow | null> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('profiles')
    .select('id, full_name, avatar_url, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as ProfileRow | null;
}

export async function upsertUserProfile(
  userId: string,
  patch: { full_name?: string | null; avatar_url?: string | null },
): Promise<ProfileRow> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('profiles')
    .upsert(
      {
        id: userId,
        ...patch,
      },
      { onConflict: 'id' },
    )
    .select('id, full_name, avatar_url, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as ProfileRow;
}
