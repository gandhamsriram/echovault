-- =============================================================================
-- EchoVault — Phase 3 Migration 001: Core Schema, Triggers & Row Level Security
-- =============================================================================
-- Apply this migration in the Supabase Dashboard -> SQL Editor, or via:
--   supabase db push
--
-- Requirements covered:
--   - UUID primary keys & strict foreign keys with ON DELETE CASCADE
--   - Indexes on user_id, foreign keys, and time-ordered lookups
--   - updated_at trigger function on mutable tables
--   - Automatic profile creation trigger on auth.users INSERT
--   - Strict Row Level Security (RLS) using auth.uid() on every user table
--   - Cross-user ownership checks for memory_versions & knowledge_relationships
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid() (safe if already enabled in Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Shared updated_at trigger function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

-- A. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- B. memories
CREATE TABLE IF NOT EXISTS public.memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT,
  file_type TEXT,
  file_name TEXT,
  storage_path TEXT,
  source_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- C. memory_versions
CREATE TABLE IF NOT EXISTS public.memory_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  content_summary TEXT,
  change_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_memory_versions_memory_version UNIQUE (memory_id, version_number)
);

-- D. knowledge_entities
CREATE TABLE IF NOT EXISTS public.knowledge_entities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  entity_type TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- E. knowledge_relationships
CREATE TABLE IF NOT EXISTS public.knowledge_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_entity_id UUID NOT NULL REFERENCES public.knowledge_entities(id) ON DELETE CASCADE,
  target_entity_id UUID NOT NULL REFERENCES public.knowledge_entities(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL CHECK (char_length(trim(relationship_type)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_no_self_relationship CHECK (source_entity_id <> target_entity_id)
);

-- F. activity_logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (char_length(trim(action)) > 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_memories_user_id ON public.memories(user_id);
CREATE INDEX IF NOT EXISTS idx_memories_user_created ON public.memories(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memories_file_type ON public.memories(user_id, file_type);

CREATE INDEX IF NOT EXISTS idx_memory_versions_memory_id ON public.memory_versions(memory_id);
CREATE INDEX IF NOT EXISTS idx_memory_versions_user_id ON public.memory_versions(user_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_entities_user_id ON public.knowledge_entities(user_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_entities_user_type ON public.knowledge_entities(user_id, entity_type);

CREATE INDEX IF NOT EXISTS idx_knowledge_relationships_user_id ON public.knowledge_relationships(user_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_relationships_source ON public.knowledge_relationships(source_entity_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_relationships_target ON public.knowledge_relationships(target_entity_id);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created ON public.activity_logs(user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. updated_at Triggers
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_memories_updated_at ON public.memories;
CREATE TRIGGER trg_memories_updated_at
  BEFORE UPDATE ON public.memories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_knowledge_entities_updated_at ON public.knowledge_entities;
CREATE TRIGGER trg_knowledge_entities_updated_at
  BEFORE UPDATE ON public.knowledge_entities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Automatic Profile Creation Trigger (on auth.users INSERT)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
BEGIN
  v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');

  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, v_full_name)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never block auth registration if profile sync encounters an unexpected error.
    RAISE WARNING 'handle_new_user failed for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- profiles policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (auth.uid() = id);

-- memories policies
DROP POLICY IF EXISTS "memories_select_own" ON public.memories;
CREATE POLICY "memories_select_own"
  ON public.memories FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "memories_insert_own" ON public.memories;
CREATE POLICY "memories_insert_own"
  ON public.memories FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "memories_update_own" ON public.memories;
CREATE POLICY "memories_update_own"
  ON public.memories FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "memories_delete_own" ON public.memories;
CREATE POLICY "memories_delete_own"
  ON public.memories FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- memory_versions policies (also verify ownership of parent memory)
DROP POLICY IF EXISTS "memory_versions_select_own" ON public.memory_versions;
CREATE POLICY "memory_versions_select_own"
  ON public.memory_versions FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_versions.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_versions_insert_own" ON public.memory_versions;
CREATE POLICY "memory_versions_insert_own"
  ON public.memory_versions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_versions.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_versions_update_own" ON public.memory_versions;
CREATE POLICY "memory_versions_update_own"
  ON public.memory_versions FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_versions.memory_id
        AND m.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_versions.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_versions_delete_own" ON public.memory_versions;
CREATE POLICY "memory_versions_delete_own"
  ON public.memory_versions FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_versions.memory_id
        AND m.user_id = auth.uid()
    )
  );

-- knowledge_entities policies
DROP POLICY IF EXISTS "knowledge_entities_select_own" ON public.knowledge_entities;
CREATE POLICY "knowledge_entities_select_own"
  ON public.knowledge_entities FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "knowledge_entities_insert_own" ON public.knowledge_entities;
CREATE POLICY "knowledge_entities_insert_own"
  ON public.knowledge_entities FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "knowledge_entities_update_own" ON public.knowledge_entities;
CREATE POLICY "knowledge_entities_update_own"
  ON public.knowledge_entities FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "knowledge_entities_delete_own" ON public.knowledge_entities;
CREATE POLICY "knowledge_entities_delete_own"
  ON public.knowledge_entities FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- knowledge_relationships policies (verify ownership of BOTH source and target entities)
DROP POLICY IF EXISTS "knowledge_relationships_select_own" ON public.knowledge_relationships;
CREATE POLICY "knowledge_relationships_select_own"
  ON public.knowledge_relationships FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities s
      WHERE s.id = knowledge_relationships.source_entity_id
        AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities t
      WHERE t.id = knowledge_relationships.target_entity_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "knowledge_relationships_insert_own" ON public.knowledge_relationships;
CREATE POLICY "knowledge_relationships_insert_own"
  ON public.knowledge_relationships FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities s
      WHERE s.id = knowledge_relationships.source_entity_id
        AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities t
      WHERE t.id = knowledge_relationships.target_entity_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "knowledge_relationships_update_own" ON public.knowledge_relationships;
CREATE POLICY "knowledge_relationships_update_own"
  ON public.knowledge_relationships FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities s
      WHERE s.id = knowledge_relationships.source_entity_id
        AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities t
      WHERE t.id = knowledge_relationships.target_entity_id
        AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities s
      WHERE s.id = knowledge_relationships.source_entity_id
        AND s.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities t
      WHERE t.id = knowledge_relationships.target_entity_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "knowledge_relationships_delete_own" ON public.knowledge_relationships;
CREATE POLICY "knowledge_relationships_delete_own"
  ON public.knowledge_relationships FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- activity_logs policies
DROP POLICY IF EXISTS "activity_logs_select_own" ON public.activity_logs;
CREATE POLICY "activity_logs_select_own"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "activity_logs_insert_own" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_own"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "activity_logs_update_own" ON public.activity_logs;
CREATE POLICY "activity_logs_update_own"
  ON public.activity_logs FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "activity_logs_delete_own" ON public.activity_logs;
CREATE POLICY "activity_logs_delete_own"
  ON public.activity_logs FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
