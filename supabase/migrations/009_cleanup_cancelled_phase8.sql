-- =============================================================================
-- EchoVault — Cleanup Migration 009: Remove Cancelled Phase 8 Objects
-- =============================================================================
-- Apply this migration in Supabase Dashboard -> SQL Editor AFTER reviewing.
--
-- Removes ONLY the 4 tables and 4 trigger functions introduced exclusively by
-- cancelled Phase 8 migrations 008 and 008b:
--   - public.impact_affected_memories
--   - public.impact_reviews
--   - public.knowledge_evolution_events
--   - public.knowledge_facts
--
-- Safety guarantees:
--   - Preserves ALL Phase 1–7 tables and data, including:
--     profiles, memories, memory_versions, memory_chunks,
--     knowledge_entities, knowledge_relationships, knowledge_entity_memories,
--     activity_logs, chat_conversations, chat_messages.
--   - Idempotent (uses IF EXISTS).
-- =============================================================================

-- 1. Drop Phase 8 tables in reverse dependency order
DROP TABLE IF EXISTS public.impact_affected_memories;
DROP TABLE IF EXISTS public.impact_reviews;
DROP TABLE IF EXISTS public.knowledge_evolution_events;
DROP TABLE IF EXISTS public.knowledge_facts;

-- 2. Drop Phase 8 ownership trigger functions
DROP FUNCTION IF EXISTS public.verify_impact_affected_memory_ownership();
DROP FUNCTION IF EXISTS public.verify_impact_review_ownership();
DROP FUNCTION IF EXISTS public.verify_evolution_event_ownership();
DROP FUNCTION IF EXISTS public.verify_knowledge_fact_ownership();

-- 3. Read-only verification: confirm 0 Phase 8 tables remain and Phase 1–7 tables are intact
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'knowledge_facts',
    'knowledge_evolution_events',
    'impact_reviews',
    'impact_affected_memories'
  );

SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'memories',
    'memory_versions',
    'memory_chunks',
    'knowledge_entities',
    'knowledge_relationships',
    'knowledge_entity_memories',
    'activity_logs',
    'chat_conversations',
    'chat_messages'
  )
ORDER BY tablename;
