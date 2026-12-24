import { getSupabaseClient } from '../lib/supabase';
import { filterGraphSnapshotByMemory } from '../utils/graphLayout';
import type {
  GraphExtractionSummary,
  KnowledgeEntityRow,
  KnowledgeRelationshipRow,
} from '../types/database';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export interface GraphSourceLink {
  id: string;
  memory_id: string;
  title: string;
  file_name: string;
  file_type: string | null;
  location_ref: string | null;
  excerpt: string | null;
  confidence: number;
}

export interface GraphEntityWithSources extends KnowledgeEntityRow {
  sources: GraphSourceLink[];
  uniqueMemoryCount: number;
}

export interface KnowledgeGraphSnapshot {
  entities: GraphEntityWithSources[];
  relationships: KnowledgeRelationshipRow[];
  totalEntityCount: number;
  totalRelationshipCount: number;
  totalLinkCount: number;
}

interface RawEntityMemoryJoin {
  id: string;
  entity_id: string;
  memory_id: string;
  location_ref: string | null;
  excerpt: string | null;
  confidence: number | null;
  memories:
    | {
        id: string;
        title: string;
        file_name: string | null;
        file_type: string | null;
      }
    | Array<{
        id: string;
        title: string;
        file_name: string | null;
        file_type: string | null;
      }>
    | null;
}

async function requireSession() {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user || !data.session.access_token) {
    throw new Error('You must be signed in to view the Knowledge Graph.');
  }
  return {
    client,
    userId: data.session.user.id,
    accessToken: data.session.access_token,
  };
}

export function filterKnowledgeGraphForMemory(
  snapshot: KnowledgeGraphSnapshot,
  memoryId: string | null | undefined,
): KnowledgeGraphSnapshot {
  if (!memoryId) return snapshot;
  const filtered = filterGraphSnapshotByMemory(snapshot.entities, snapshot.relationships, memoryId);
  return {
    entities: filtered.entities,
    relationships: filtered.relationships,
    totalEntityCount: filtered.entities.length,
    totalRelationshipCount: filtered.relationships.length,
    totalLinkCount: filtered.totalLinkCount,
  };
}

export async function fetchKnowledgeGraph(
  memoryId?: string | null,
): Promise<KnowledgeGraphSnapshot> {
  const { client, userId } = await requireSession();

  const [entitiesRes, relsRes, linksRes] = await Promise.all([
    client
      .from('knowledge_entities')
      .select('id, user_id, name, normalized_name, entity_type, description, confidence, created_at, updated_at')
      .eq('user_id', userId)
      .order('confidence', { ascending: false })
      .order('updated_at', { ascending: false }),
    client
      .from('knowledge_relationships')
      .select('id, user_id, source_entity_id, target_entity_id, relationship_type, confidence, evidence, source_memory_id, created_at')
      .eq('user_id', userId)
      .order('confidence', { ascending: false }),
    client
      .from('knowledge_entity_memories')
      .select(
        'id, entity_id, memory_id, location_ref, excerpt, confidence, memories:memory_id(id, title, file_name, file_type)',
      )
      .eq('user_id', userId),
  ]);

  if (entitiesRes.error) {
    throw new Error(`Could not load knowledge entities: ${entitiesRes.error.message}`);
  }
  if (relsRes.error) {
    throw new Error(`Could not load knowledge relationships: ${relsRes.error.message}`);
  }
  if (linksRes.error) {
    throw new Error(`Could not load entity source links: ${linksRes.error.message}`);
  }

  const rawEntities = (entitiesRes.data ?? []) as KnowledgeEntityRow[];
  const rawRels = (relsRes.data ?? []) as KnowledgeRelationshipRow[];
  const rawLinks = (linksRes.data ?? []) as unknown as RawEntityMemoryJoin[];

  const sourcesByEntity = new Map<string, GraphSourceLink[]>();
  for (const row of rawLinks) {
    const memObj = Array.isArray(row.memories) ? row.memories[0] : row.memories;
    if (!memObj) continue;

    const list = sourcesByEntity.get(row.entity_id) ?? [];
    list.push({
      id: row.id,
      memory_id: memObj.id,
      title: memObj.title,
      file_name: memObj.file_name ?? memObj.title,
      file_type: memObj.file_type,
      location_ref: row.location_ref,
      excerpt: row.excerpt,
      confidence: typeof row.confidence === 'number' ? row.confidence : 0.8,
    });
    sourcesByEntity.set(row.entity_id, list);
  }

  const entityIds = new Set(rawEntities.map((e) => e.id));
  // Guard against dangling edges if a partial state ever occurs
  const validRelationships = rawRels.filter(
    (r) =>
      r.source_entity_id !== r.target_entity_id &&
      entityIds.has(r.source_entity_id) &&
      entityIds.has(r.target_entity_id),
  );

  const entities: GraphEntityWithSources[] = rawEntities.map((ent) => {
    const sources = sourcesByEntity.get(ent.id) ?? [];
    const uniqueMemories = new Set(sources.map((s) => s.memory_id));
    return {
      ...ent,
      confidence: typeof ent.confidence === 'number' ? ent.confidence : 0.8,
      sources,
      uniqueMemoryCount: uniqueMemories.size,
    };
  });

  const fullSnapshot: KnowledgeGraphSnapshot = {
    entities,
    relationships: validRelationships,
    totalEntityCount: entities.length,
    totalRelationshipCount: validRelationships.length,
    totalLinkCount: rawLinks.length,
  };

  return filterKnowledgeGraphForMemory(fullSnapshot, memoryId);
}

export async function extractMemoryGraph(memoryId: string): Promise<GraphExtractionSummary> {
  const { accessToken } = await requireSession();
  const response = await fetch(
    `${API_BASE_URL}/api/v1/graph/extract/${encodeURIComponent(memoryId)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (payload as { detail?: string; message?: string }).detail ||
        (payload as { message?: string }).message ||
        `Graph extraction failed (HTTP ${response.status}).`,
    );
  }
  return payload as GraphExtractionSummary;
}

export async function extractAllGraphMemories(): Promise<GraphExtractionSummary> {
  const { accessToken } = await requireSession();
  const response = await fetch(`${API_BASE_URL}/api/v1/graph/extract-all`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (payload as { detail?: string; message?: string }).detail ||
        (payload as { message?: string }).message ||
        `Graph extraction failed (HTTP ${response.status}).`,
    );
  }
  return payload as GraphExtractionSummary;
}
