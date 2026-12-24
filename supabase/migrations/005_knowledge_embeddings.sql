-- =============================================================================
-- EchoVault — Phase 5 Migration 005: Knowledge Chunks & pgvector Embeddings
-- =============================================================================
-- Apply this migration in Supabase Dashboard -> SQL Editor.
--
-- Verified model & dimensions:
--   Model:      gemini-embedding-001
--   Dimensions: 768 (Matryoshka output_dimensionality=768, HNSW-indexable)
--
-- Safety guarantees:
--   - Does NOT modify migrations 001–004
--   - Idempotent (safe to re-run)
--   - Strict RLS using auth.uid() + parent memory ownership check
--   - Explicit least-privilege GRANTs (no anon/PUBLIC access)
-- =============================================================================

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Add processing status tracking columns to public.memories
ALTER TABLE public.memories
  ADD COLUMN IF NOT EXISTS processing_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  ADD COLUMN IF NOT EXISTS processing_error TEXT,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS chunk_count INTEGER NOT NULL DEFAULT 0
    CHECK (chunk_count >= 0);

CREATE INDEX IF NOT EXISTS idx_memories_processing_status
  ON public.memories(user_id, processing_status);

-- 3. Create public.memory_chunks table with pgvector embedding column
CREATE TABLE IF NOT EXISTS public.memory_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id UUID NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  file_name TEXT,
  location_ref TEXT,
  content TEXT NOT NULL CHECK (char_length(trim(content)) > 0),
  embedding vector(768) NOT NULL,
  embedding_model TEXT NOT NULL,
  embedding_dimensions INTEGER NOT NULL CHECK (embedding_dimensions = 768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_memory_chunks_memory_index UNIQUE (memory_id, chunk_index)
);

-- 4. Indexes for lookups and future cosine similarity search
CREATE INDEX IF NOT EXISTS idx_memory_chunks_memory_id
  ON public.memory_chunks(memory_id);

CREATE INDEX IF NOT EXISTS idx_memory_chunks_user_id
  ON public.memory_chunks(user_id);

CREATE INDEX IF NOT EXISTS idx_memory_chunks_embedding_hnsw
  ON public.memory_chunks
  USING hnsw (embedding vector_cosine_ops);

-- 5. Least-privilege table grants
REVOKE ALL ON TABLE public.memory_chunks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.memory_chunks TO authenticated;

-- 6. Strict Row Level Security (RLS)
ALTER TABLE public.memory_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "memory_chunks_select_own" ON public.memory_chunks;
CREATE POLICY "memory_chunks_select_own"
  ON public.memory_chunks FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_chunks.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_chunks_insert_own" ON public.memory_chunks;
CREATE POLICY "memory_chunks_insert_own"
  ON public.memory_chunks FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_chunks.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_chunks_update_own" ON public.memory_chunks;
CREATE POLICY "memory_chunks_update_own"
  ON public.memory_chunks FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_chunks.memory_id
        AND m.user_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_chunks.memory_id
        AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "memory_chunks_delete_own" ON public.memory_chunks;
CREATE POLICY "memory_chunks_delete_own"
  ON public.memory_chunks FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_chunks.memory_id
        AND m.user_id = auth.uid()
    )
  );

-- 7. Read-only verification output
SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'memory_chunks'
ORDER BY ordinal_position;

SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'memory_chunks'
ORDER BY policyname;
