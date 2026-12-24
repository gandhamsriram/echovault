-- =============================================================================
-- EchoVault — Phase 5 Step 4: memory_chunks Persistence & Two-User RLS Test
-- =============================================================================
-- Run in Supabase Dashboard -> SQL Editor.
-- Safe: Wrapped in BEGIN ... ROLLBACK so zero test data persists and no
--       existing user data or RLS policies are modified.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_user_a UUID := '00000000-0000-4000-8000-0000000000c1';
  v_user_b UUID := '00000000-0000-4000-8000-0000000000d2';
  v_mem_a  UUID;
  v_vec    TEXT;
  v_count  INTEGER;
  v_dims   INTEGER;
  v_blocked BOOLEAN;
BEGIN
  -- Build a valid 768-dimensional test vector string
  SELECT '[' || string_agg('0.01', ',') || ']' INTO v_vec FROM generate_series(1, 768);

  INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_user_a, 'authenticated', 'authenticated', 'chunk-test-a@example.invalid', '{"full_name":"Chunk Test A"}'::jsonb, now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'chunk-test-b@example.invalid', '{"full_name":"Chunk Test B"}'::jsonb, now(), now())
  ON CONFLICT (id) DO NOTHING;

  -- Act as User A
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_a::text, 'role', 'authenticated')::text, true);

  INSERT INTO public.memories (user_id, title, file_name, file_type, processing_status)
  VALUES (v_user_a, 'Persistence Test', 'test.pdf', 'pdf', 'processing')
  RETURNING id INTO v_mem_a;

  INSERT INTO public.memory_chunks (
    memory_id, user_id, chunk_index, file_name, location_ref,
    content, embedding, embedding_model, embedding_dimensions
  ) VALUES
    (v_mem_a, v_user_a, 0, 'test.pdf', 'Page 1', 'First test chunk.', v_vec::vector(768), 'gemini-embedding-001', 768),
    (v_mem_a, v_user_a, 1, 'test.pdf', 'Page 2', 'Second test chunk.', v_vec::vector(768), 'gemini-embedding-001', 768);

  UPDATE public.memories
  SET processing_status = 'completed', chunk_count = 2, processed_at = now()
  WHERE id = v_mem_a;

  -- Verify User A can read own chunks with exact 768 dims
  SELECT count(*), min(vector_dims(embedding)) INTO v_count, v_dims
  FROM public.memory_chunks
  WHERE memory_id = v_mem_a;
  IF v_count <> 2 OR v_dims <> 768 THEN
    RAISE EXCEPTION 'FAIL: User A expected 2 chunks with 768 dims, got count=%, dims=%', v_count, v_dims;
  END IF;

  -- Act as User B
  PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_b::text, 'role', 'authenticated')::text, true);

  -- B must see 0 of User A's chunks
  SELECT count(*) INTO v_count FROM public.memory_chunks WHERE memory_id = v_mem_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B could read User A memory_chunks!';
  END IF;

  -- B cannot INSERT a chunk linked to User A's memory
  v_blocked := false;
  BEGIN
    INSERT INTO public.memory_chunks (
      memory_id, user_id, chunk_index, file_name, location_ref,
      content, embedding, embedding_model, embedding_dimensions
    ) VALUES (
      v_mem_a, v_user_b, 99, 'inject.pdf', 'Page 1',
      'Unauthorized chunk', v_vec::vector(768), 'gemini-embedding-001', 768
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: User B inserted a chunk into User A memory!';
  END IF;

  -- Reset role
  PERFORM set_config('role', 'postgres', true);
END;
$$;

SELECT 'ALL MEMORY_CHUNKS PERSISTENCE & RLS CHECKS PASSED' AS result;

ROLLBACK;
