-- =============================================================================
-- EchoVault — Phase 3 Two-User RLS Isolation Test (SAFE: ROLLBACK at end)
-- =============================================================================
-- Run this script in Supabase Dashboard -> SQL Editor.
-- It creates two temporary test users inside a transaction, runs strict
-- positive & negative RLS tests across all 6 tables as User A and User B,
-- reports PASS/FAIL via RAISE NOTICE, and ROLLS BACK completely so zero
-- test data remains and no existing user data is touched.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_user_a UUID := '00000000-0000-4000-8000-0000000000a1';
  v_user_b UUID := '00000000-0000-4000-8000-0000000000b2';
  v_mem_a  UUID;
  v_mem_b  UUID;
  v_ent_a1 UUID;
  v_ent_a2 UUID;
  v_ent_b1 UUID;
  v_count  INTEGER;
  v_blocked BOOLEAN;
BEGIN
  -- 0. Create temporary auth users (rolled back at end of script)
  INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_user_a, 'authenticated', 'authenticated', 'rls-test-a@example.invalid', '{"full_name":"Test User A"}'::jsonb, now(), now()),
    (v_user_b, 'authenticated', 'authenticated', 'rls-test-b@example.invalid', '{"full_name":"Test User B"}'::jsonb, now(), now())
  ON CONFLICT (id) DO NOTHING;

  -- Check auto-created profiles exist
  SELECT count(*) INTO v_count FROM public.profiles WHERE id IN (v_user_a, v_user_b);
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: Expected 2 auto-created profiles, found %', v_count;
  END IF;
  RAISE NOTICE 'PASS: Auto-profile trigger created both test profiles';

  -- ===========================================================================
  -- 1. ACT AS USER A
  -- ===========================================================================
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_a::text, 'role', 'authenticated')::text, true);

  -- A can see ONLY own profile
  SELECT count(*) INTO v_count FROM public.profiles;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: User A saw % profiles (expected 1)', v_count;
  END IF;
  RAISE NOTICE 'PASS: User A SELECT profiles isolated (1 row)';

  -- A inserts own memory, version, entities, relationship, activity log
  INSERT INTO public.memories (user_id, title, description)
  VALUES (v_user_a, 'User A Memory', 'Private A note')
  RETURNING id INTO v_mem_a;

  INSERT INTO public.memory_versions (memory_id, user_id, version_number, content_summary)
  VALUES (v_mem_a, v_user_a, 1, 'Initial A version');

  INSERT INTO public.knowledge_entities (user_id, name, entity_type)
  VALUES (v_user_a, 'Entity A1', 'concept') RETURNING id INTO v_ent_a1;

  INSERT INTO public.knowledge_entities (user_id, name, entity_type)
  VALUES (v_user_a, 'Entity A2', 'concept') RETURNING id INTO v_ent_a2;

  INSERT INTO public.knowledge_relationships (user_id, source_entity_id, target_entity_id, relationship_type)
  VALUES (v_user_a, v_ent_a1, v_ent_a2, 'related_to');

  INSERT INTO public.activity_logs (user_id, action, description)
  VALUES (v_user_a, 'create_memory', 'User A created memory');

  RAISE NOTICE 'PASS: User A INSERT own records succeeded on all tables';

  -- ===========================================================================
  -- 2. ACT AS USER B
  -- ===========================================================================
  PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_b::text, 'role', 'authenticated')::text, true);

  -- B must see ONLY own profile (not User A's)
  SELECT count(*) INTO v_count FROM public.profiles WHERE id = v_user_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B could read User A profile!';
  END IF;
  RAISE NOTICE 'PASS: User B blocked from reading User A profile';

  -- B must see ZERO of User A's rows across all user tables
  SELECT count(*) INTO v_count FROM public.memories WHERE id = v_mem_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B read User A memory!'; END IF;

  SELECT count(*) INTO v_count FROM public.memory_versions WHERE memory_id = v_mem_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B read User A memory_versions!'; END IF;

  SELECT count(*) INTO v_count FROM public.knowledge_entities WHERE id IN (v_ent_a1, v_ent_a2);
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B read User A knowledge_entities!'; END IF;

  SELECT count(*) INTO v_count FROM public.knowledge_relationships WHERE source_entity_id = v_ent_a1;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B read User A knowledge_relationships!'; END IF;

  SELECT count(*) INTO v_count FROM public.activity_logs WHERE user_id = v_user_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B read User A activity_logs!'; END IF;

  RAISE NOTICE 'PASS: User B blocked from reading User A rows across all 6 tables';

  -- B cannot UPDATE User A's profile (0 rows affected)
  UPDATE public.profiles SET full_name = 'Hacked' WHERE id = v_user_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: User B updated User A profile!';
  END IF;
  RAISE NOTICE 'PASS: User B blocked from updating User A profile';

  -- B creates own memory & entity
  INSERT INTO public.memories (user_id, title, description)
  VALUES (v_user_b, 'User B Memory', 'Private B note')
  RETURNING id INTO v_mem_b;

  INSERT INTO public.knowledge_entities (user_id, name, entity_type)
  VALUES (v_user_b, 'Entity B1', 'concept') RETURNING id INTO v_ent_b1;

  -- B CANNOT insert memory_versions linked to User A's memory
  v_blocked := false;
  BEGIN
    INSERT INTO public.memory_versions (memory_id, user_id, version_number, content_summary)
    VALUES (v_mem_a, v_user_b, 99, 'Cross-user injection attempt');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: User B inserted memory_version pointing to User A memory!';
  END IF;
  RAISE NOTICE 'PASS: Cross-user memory_versions INSERT blocked';

  -- B CANNOT insert knowledge_relationships linking B's entity to A's entity
  v_blocked := false;
  BEGIN
    INSERT INTO public.knowledge_relationships (user_id, source_entity_id, target_entity_id, relationship_type)
    VALUES (v_user_b, v_ent_b1, v_ent_a1, 'hijack');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL: User B inserted cross-user knowledge_relationship!';
  END IF;
  RAISE NOTICE 'PASS: Cross-user knowledge_relationships INSERT blocked';

  -- B CANNOT DELETE User A's memory or activity_log
  DELETE FROM public.memories WHERE id = v_mem_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B deleted User A memory!'; END IF;

  DELETE FROM public.activity_logs WHERE user_id = v_user_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: User B deleted User A activity_log!'; END IF;
  RAISE NOTICE 'PASS: User B blocked from deleting User A records';

  -- B CAN see own memory
  SELECT count(*) INTO v_count FROM public.memories WHERE id = v_mem_b;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: User B could not read own memory!';
  END IF;
  RAISE NOTICE 'PASS: User B can read own memory';

  -- Reset role before finishing
  PERFORM set_config('role', 'postgres', true);
  RAISE NOTICE 'ALL RLS ISOLATION CHECKS PASSED (transaction will roll back cleanly)';
END;
$$;

SELECT 'ALL RLS ISOLATION CHECKS PASSED' AS result;

ROLLBACK;
