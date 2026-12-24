import { getSupabaseClient } from '../lib/supabase';
import type { ActivityLogRow, MemoryVersionRow } from '../types/database';

export interface DashboardSummaryData {
  memoryVersions: MemoryVersionRow[];
  memoryVersionsCount: number;
  relationshipsCount: number;
  activityLogs: ActivityLogRow[];
}

export async function fetchDashboardSummary(): Promise<DashboardSummaryData> {
  const client = getSupabaseClient();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) {
    throw new Error('You must be signed in to view dashboard data.');
  }

  const userId = userData.user.id;

  const [versionsRes, relationshipsRes, activityRes] = await Promise.all([
    client
      .from('memory_versions')
      .select('id, memory_id, user_id, version_number, content_summary, change_description, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
    client
      .from('knowledge_relationships')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    client
      .from('activity_logs')
      .select('id, user_id, action, description, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const versionsCountRes = await client
    .from('memory_versions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (versionsRes.error) throw new Error(versionsRes.error.message);
  if (relationshipsRes.error) throw new Error(relationshipsRes.error.message);
  if (activityRes.error) throw new Error(activityRes.error.message);
  if (versionsCountRes.error) throw new Error(versionsCountRes.error.message);

  return {
    memoryVersions: (versionsRes.data ?? []) as MemoryVersionRow[],
    memoryVersionsCount: versionsCountRes.count ?? 0,
    relationshipsCount: relationshipsRes.count ?? 0,
    activityLogs: (activityRes.data ?? []) as ActivityLogRow[],
  };
}
