-- =============================================================================
-- EchoVault — Phase 4 Migration 004: Expand Memory Vault File Types
-- =============================================================================
-- Apply this migration in Supabase Dashboard -> SQL Editor.
--
-- Safety guarantees:
--   - Idempotent (safe to re-run)
--   - Does NOT drop, delete, or recreate the `memory-files` bucket
--   - Does NOT modify existing user data or memories rows
--   - Preserves `public = false` (private bucket)
--   - Preserves `file_size_limit = 20971520` (20 MB)
--   - Preserves all 4 existing Storage RLS policies on storage.objects
-- =============================================================================

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = ARRAY[
    -- Documents
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/rtf',
    'text/rtf',
    'application/x-rtf',
    'application/vnd.oasis.opendocument.text',
    -- Presentations
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.oasis.opendocument.presentation',
    -- Spreadsheets
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'application/csv',
    'text/x-csv',
    'application/vnd.oasis.opendocument.spreadsheet',
    -- E-books
    'application/epub+zip',
    -- Web documents
    'text/html',
    -- Text & Markdown
    'text/plain',
    'text/markdown',
    'text/x-markdown',
    -- Images
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
WHERE id = 'memory-files';

-- Read-only verification output
SELECT id, name, public, file_size_limit, array_length(allowed_mime_types, 1) AS mime_count
FROM storage.buckets
WHERE id = 'memory-files';

SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname LIKE 'memory_files_%'
ORDER BY policyname;
