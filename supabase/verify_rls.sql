-- =============================================================================
-- EchoVault — RLS Verification Queries (Run manually in Supabase SQL Editor)
-- =============================================================================
-- 1. Confirm RLS is enabled on all 6 public tables:
SELECT
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'memories',
    'memory_versions',
    'knowledge_entities',
    'knowledge_relationships',
    'activity_logs'
  )
ORDER BY tablename;

-- 2. Confirm policies exist:
SELECT
  tablename,
  policyname,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 3. Confirm triggers exist:
SELECT
  event_object_schema,
  event_object_table,
  trigger_name,
  action_timing,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_name IN (
  'on_auth_user_created',
  'trg_profiles_updated_at',
  'trg_memories_updated_at',
  'trg_knowledge_entities_updated_at'
)
ORDER BY trigger_name;

-- 4. Confirm table privileges for anon and authenticated roles:
SELECT
  table_name,
  grantee,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles',
    'memories',
    'memory_versions',
    'knowledge_entities',
    'knowledge_relationships',
    'activity_logs'
  )
  AND grantee IN ('anon', 'authenticated')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;
