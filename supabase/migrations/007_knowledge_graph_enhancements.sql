-- =============================================================================
-- EchoVault — Phase 7 Migration 007: Knowledge Graph Enhancements (Final Review)
-- =============================================================================
-- Apply this migration in Supabase Dashboard -> SQL Editor AFTER reviewing.
--
-- Safety guarantees:
--   - Does NOT modify migrations 001–006
--   - Does NOT drop tables/columns or delete/merge existing user records
--   - Idempotent (safe to re-run, including against partially created tables)
--   - Strengthens (never weakens) RLS policies on knowledge_relationships
--   - Enforces cross-table ownership via BOTH RLS policies AND trigger guard
--   - Visibly reports any duplicate entity/edge groups + IDs in Results tab
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enhance public.knowledge_entities
-- -----------------------------------------------------------------------------
ALTER TABLE public.knowledge_entities
  ADD COLUMN IF NOT EXISTS normalized_name TEXT,
  ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_knowledge_entities_confidence'
      AND conrelid = 'public.knowledge_entities'::regclass
  ) THEN
    ALTER TABLE public.knowledge_entities
      ADD CONSTRAINT chk_knowledge_entities_confidence
      CHECK (confidence >= 0.0 AND confidence <= 1.0);
  END IF;
END;
$$;

-- Backfill normalized_name for existing rows (lowercase, trimmed, collapsed spaces)
UPDATE public.knowledge_entities
SET normalized_name = lower(regexp_replace(trim(name), '\s+', ' ', 'g'))
WHERE normalized_name IS NULL
   OR normalized_name = '';

-- Keep normalized_name synced automatically on INSERT or UPDATE OF name
CREATE OR REPLACE FUNCTION public.set_knowledge_entity_normalized_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.normalized_name := lower(regexp_replace(trim(NEW.name), '\s+', ' ', 'g'));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_knowledge_entities_normalized_name ON public.knowledge_entities;
CREATE TRIGGER trg_knowledge_entities_normalized_name
  BEFORE INSERT OR UPDATE OF name ON public.knowledge_entities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_knowledge_entity_normalized_name();

-- Safe unique index: created ONLY if zero duplicate (user_id, normalized_name) groups exist
DO $$
DECLARE
  v_dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT user_id, normalized_name
    FROM public.knowledge_entities
    WHERE normalized_name IS NOT NULL
    GROUP BY user_id, normalized_name
    HAVING COUNT(*) > 1
  ) d;

  IF v_dup_count = 0 THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_entities_user_normalized_name
      ON public.knowledge_entities(user_id, normalized_name);
  ELSE
    RAISE WARNING
      'uq_knowledge_entities_user_normalized_name NOT created: found % duplicate (user_id, normalized_name) group(s). Inspect the duplicate report in Results and resolve manually.',
      v_dup_count;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Enhance public.knowledge_relationships + Strengthen Ownership Checks
-- -----------------------------------------------------------------------------
ALTER TABLE public.knowledge_relationships
  ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8,
  ADD COLUMN IF NOT EXISTS evidence TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'knowledge_relationships'
      AND column_name = 'source_memory_id'
  ) THEN
    ALTER TABLE public.knowledge_relationships
      ADD COLUMN source_memory_id UUID REFERENCES public.memories(id) ON DELETE SET NULL;
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_knowledge_relationships_confidence'
      AND conrelid = 'public.knowledge_relationships'::regclass
  ) THEN
    ALTER TABLE public.knowledge_relationships
      ADD CONSTRAINT chk_knowledge_relationships_confidence
      CHECK (confidence >= 0.0 AND confidence <= 1.0);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_knowledge_relationships_source_memory
  ON public.knowledge_relationships(source_memory_id)
  WHERE source_memory_id IS NOT NULL;

-- Database-level ownership trigger: guarantees source, target, and source_memory
-- always belong to NEW.user_id regardless of caller role.
CREATE OR REPLACE FUNCTION public.verify_knowledge_relationship_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.knowledge_entities e
    WHERE e.id = NEW.source_entity_id AND e.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'source_entity_id % does not belong to user_id %', NEW.source_entity_id, NEW.user_id
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.knowledge_entities e
    WHERE e.id = NEW.target_entity_id AND e.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'target_entity_id % does not belong to user_id %', NEW.target_entity_id, NEW.user_id
      USING ERRCODE = '42501';
  END IF;

  IF NEW.source_memory_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.memories m
    WHERE m.id = NEW.source_memory_id AND m.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'source_memory_id % does not belong to user_id %', NEW.source_memory_id, NEW.user_id
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_knowledge_relationships_verify_owner ON public.knowledge_relationships;
CREATE TRIGGER trg_knowledge_relationships_verify_owner
  BEFORE INSERT OR UPDATE OF user_id, source_entity_id, target_entity_id, source_memory_id
  ON public.knowledge_relationships
  FOR EACH ROW
  EXECUTE FUNCTION public.verify_knowledge_relationship_ownership();

-- Strengthen INSERT/UPDATE RLS policies on knowledge_relationships to also check source_memory_id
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
    AND (
      knowledge_relationships.source_memory_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.memories m
        WHERE m.id = knowledge_relationships.source_memory_id
          AND m.user_id = auth.uid()
      )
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
    AND (
      knowledge_relationships.source_memory_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.memories m
        WHERE m.id = knowledge_relationships.source_memory_id
          AND m.user_id = auth.uid()
      )
    )
  );

-- Safe unique index: created ONLY if zero duplicate edges exist
DO $$
DECLARE
  v_dup_edges INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_edges
  FROM (
    SELECT user_id, source_entity_id, target_entity_id, relationship_type
    FROM public.knowledge_relationships
    GROUP BY user_id, source_entity_id, target_entity_id, relationship_type
    HAVING COUNT(*) > 1
  ) d;

  IF v_dup_edges = 0 THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_relationships_unique_edge
      ON public.knowledge_relationships(user_id, source_entity_id, target_entity_id, relationship_type);
  ELSE
    RAISE WARNING
      'uq_knowledge_relationships_unique_edge NOT created: found % duplicate edge group(s). Inspect the duplicate report in Results and resolve manually.',
      v_dup_edges;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Create public.knowledge_entity_memories (safe against partial tables)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.knowledge_entity_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL REFERENCES public.knowledge_entities(id) ON DELETE CASCADE,
  memory_id UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  location_ref TEXT,
  excerpt TEXT,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8
    CHECK (confidence >= 0.0 AND confidence <= 1.0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Explicit preflight check: fail fast if an existing partial table lacks core columns
DO $$
DECLARE
  v_missing TEXT;
BEGIN
  SELECT string_agg(req.col, ', ' ORDER BY req.col)
    INTO v_missing
  FROM (VALUES ('id'), ('user_id'), ('entity_id'), ('memory_id')) AS req(col)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.table_name = 'knowledge_entity_memories'
      AND c.column_name = req.col
  );

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION
      'Preflight failed: public.knowledge_entity_memories is missing required column(s): %. Manually repair or recreate the partial table before re-running migration 007.',
      v_missing;
  END IF;
END;
$$;

-- Defensive column & constraint checks in case a partially created table already existed
ALTER TABLE public.knowledge_entity_memories
  ADD COLUMN IF NOT EXISTS location_ref TEXT,
  ADD COLUMN IF NOT EXISTS excerpt TEXT,
  ADD COLUMN IF NOT EXISTS confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_kem_confidence'
      AND conrelid = 'public.knowledge_entity_memories'::regclass
  ) THEN
    ALTER TABLE public.knowledge_entity_memories
      ADD CONSTRAINT chk_kem_confidence
      CHECK (confidence >= 0.0 AND confidence <= 1.0);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_kem_user_id
  ON public.knowledge_entity_memories(user_id);

CREATE INDEX IF NOT EXISTS idx_kem_entity_id
  ON public.knowledge_entity_memories(entity_id);

CREATE INDEX IF NOT EXISTS idx_kem_memory_id
  ON public.knowledge_entity_memories(memory_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_kem_user_entity_memory_location
  ON public.knowledge_entity_memories(
    user_id,
    entity_id,
    memory_id,
    COALESCE(location_ref, '')
  );

-- -----------------------------------------------------------------------------
-- 4. Least-Privilege Grants & Strict RLS on knowledge_entity_memories
-- -----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.knowledge_entity_memories FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.knowledge_entity_memories TO authenticated;

ALTER TABLE public.knowledge_entity_memories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kem_select_own" ON public.knowledge_entity_memories;
CREATE POLICY "kem_select_own"
  ON public.knowledge_entity_memories FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities e
      WHERE e.id = knowledge_entity_memories.entity_id
        AND e.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = knowledge_entity_memories.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "kem_insert_own" ON public.knowledge_entity_memories;
CREATE POLICY "kem_insert_own"
  ON public.knowledge_entity_memories FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities e
      WHERE e.id = knowledge_entity_memories.entity_id
        AND e.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = knowledge_entity_memories.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "kem_update_own" ON public.knowledge_entity_memories;
CREATE POLICY "kem_update_own"
  ON public.knowledge_entity_memories FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities e
      WHERE e.id = knowledge_entity_memories.entity_id
        AND e.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = knowledge_entity_memories.memory_id
        AND m.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities e
      WHERE e.id = knowledge_entity_memories.entity_id
        AND e.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = knowledge_entity_memories.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "kem_delete_own" ON public.knowledge_entity_memories;
CREATE POLICY "kem_delete_own"
  ON public.knowledge_entity_memories FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.knowledge_entities e
      WHERE e.id = knowledge_entity_memories.entity_id
        AND e.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = knowledge_entity_memories.memory_id
        AND m.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Visible Diagnostic & Verification Queries (Results tab)
-- -----------------------------------------------------------------------------
-- A. Duplicate entities check (0 rows = clean, unique index created)
SELECT
  'duplicate_entity' AS issue_type,
  user_id,
  COALESCE(normalized_name, '<NULL>') AS detail,
  COUNT(*) AS dup_count,
  array_agg(id ORDER BY created_at ASC) AS record_ids
FROM public.knowledge_entities
GROUP BY user_id, normalized_name
HAVING COUNT(*) > 1;

-- A2. Unexpected NULL normalized_name check (0 rows = backfill complete)
SELECT
  'null_normalized_name' AS issue_type,
  user_id,
  name AS detail,
  1 AS dup_count,
  ARRAY[id] AS record_ids
FROM public.knowledge_entities
WHERE normalized_name IS NULL;

-- B. Duplicate relationships check (0 rows = clean, unique index created)
SELECT
  'duplicate_relationship' AS issue_type,
  user_id,
  relationship_type AS detail,
  COUNT(*) AS dup_count,
  array_agg(id ORDER BY created_at ASC) AS record_ids
FROM public.knowledge_relationships
GROUP BY user_id, source_entity_id, target_entity_id, relationship_type
HAVING COUNT(*) > 1;

-- C. Confirm RLS + unique indexes + policies
SELECT
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('knowledge_entities', 'knowledge_relationships', 'knowledge_entity_memories')
ORDER BY tablename;

SELECT
  indexname,
  tablename
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('knowledge_entities', 'knowledge_relationships', 'knowledge_entity_memories')
  AND indexname LIKE 'uq_%'
ORDER BY tablename, indexname;
