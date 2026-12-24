-- =============================================================================
-- EchoVault — Phase 3 Migration 002: Fix Table Privileges (Grants) for RLS
-- =============================================================================
-- Fixes: "permission denied for table profiles" (PostgreSQL error 42501)
--
-- Why this happens:
--   PostgreSQL checks role-level table GRANTs BEFORE evaluating RLS policies.
--   If the `authenticated` role lacks table privileges on `public.profiles`,
--   queries fail even when valid `auth.uid() = id` RLS policies exist.
--
-- Safety guarantees:
--   - Idempotent (safe to run multiple times)
--   - Does NOT drop or recreate tables
--   - Does NOT delete or modify user data
--   - Does NOT disable RLS or weaken any RLS policies
--   - Explicitly revokes access from `PUBLIC` and `anon` on private user tables
-- =============================================================================

-- 1. Schema usage for authenticated role (needed to resolve public.* objects)
GRANT USAGE ON SCHEMA public TO authenticated;

-- 2. Revoke default/accidental access from PUBLIC and anon on all private tables
REVOKE ALL ON TABLE
  public.profiles,
  public.memories,
  public.memory_versions,
  public.knowledge_entities,
  public.knowledge_relationships,
  public.activity_logs
FROM PUBLIC, anon;

-- 3. Grant least-privilege table permissions to authenticated role
--    Row-level isolation is enforced by RLS policies using auth.uid().
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.memories,
  public.memory_versions,
  public.knowledge_entities,
  public.knowledge_relationships,
  public.activity_logs
TO authenticated;

-- 4. Sequence usage (all current PKs are UUID, included defensively for future sequences)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 5. Confirm RLS remains enabled on all 6 tables (no-op if already enabled)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- 6. Verification queries (read-only)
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

SELECT
  tablename,
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'profiles'
ORDER BY policyname;
