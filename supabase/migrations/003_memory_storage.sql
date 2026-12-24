-- =============================================================================
-- EchoVault — Phase 4 Migration 003: Memory Vault Storage Bucket & Metadata
-- =============================================================================
-- Apply this migration in Supabase Dashboard -> SQL Editor.
--
-- Safety guarantees:
--   - Does NOT overwrite or modify 001_initial_schema.sql or 002_fix_table_grants.sql
--   - Idempotent (safe to re-run)
--   - Adds only required metadata columns (file_size, mime_type) to public.memories
--   - Creates private Storage bucket `memory-files` (public = false)
--   - Configures strict Storage RLS policies using auth.uid() folder ownership
-- =============================================================================

-- 1. Add optional file metadata columns to public.memories
ALTER TABLE public.memories
  ADD COLUMN IF NOT EXISTS file_size BIGINT CHECK (file_size IS NULL OR file_size >= 0),
  ADD COLUMN IF NOT EXISTS mime_type TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_memories_storage_path_unique
  ON public.memories(storage_path)
  WHERE storage_path IS NOT NULL;

-- 2. Create private Storage bucket `memory-files` (20 MB limit, allowed MIME types)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'memory-files',
  'memory-files',
  false,
  20971520,
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain',
    'text/markdown',
    'text/x-markdown'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Strict Storage RLS policies on storage.objects
--    Files must be stored under `<auth.uid()>/<filename>` inside `memory-files`.
DROP POLICY IF EXISTS "memory_files_select_own" ON storage.objects;
CREATE POLICY "memory_files_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'memory-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "memory_files_insert_own" ON storage.objects;
CREATE POLICY "memory_files_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'memory-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "memory_files_update_own" ON storage.objects;
CREATE POLICY "memory_files_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'memory-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'memory-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "memory_files_delete_own" ON storage.objects;
CREATE POLICY "memory_files_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'memory-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4. Read-only verification output
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'memory-files';

SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname LIKE 'memory_files_%'
ORDER BY policyname;
