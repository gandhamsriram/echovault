import type { KnowledgeRelationshipRow } from '../types/database';

export function filterGraphSnapshotByMemory<
  TEntity extends { id: string; sources: Array<{ memory_id: string }> },
  TRel extends { source_entity_id: string; target_entity_id: string; source_memory_id: string | null },
>(
  entities: TEntity[],
  relationships: TRel[],
  memoryId: string | null | undefined,
): {
  entities: Array<TEntity & { uniqueMemoryCount: number }>;
  relationships: TRel[];
  totalLinkCount: number;
} {
  if (!memoryId) {
    let totalLinkCount = 0;
    const mapped = entities.map((ent) => {
      totalLinkCount += ent.sources.length;
      const unique = new Set(ent.sources.map((s) => s.memory_id));
      return { ...ent, uniqueMemoryCount: unique.size };
    });
    return { entities: mapped, relationships, totalLinkCount };
  }

  const scopedEntities: Array<TEntity & { uniqueMemoryCount: number }> = [];
  const allowedEntityIds = new Set<string>();
  let totalLinkCount = 0;

  for (const ent of entities) {
    const matchingSources = ent.sources.filter((s) => s.memory_id === memoryId);
    if (matchingSources.length === 0) continue;

    allowedEntityIds.add(ent.id);
    totalLinkCount += matchingSources.length;
    scopedEntities.push({
      ...ent,
      sources: matchingSources,
      uniqueMemoryCount: 1,
    });
  }

  const scopedRelationships = relationships.filter(
    (rel) =>
      rel.source_memory_id === memoryId &&
      allowedEntityIds.has(rel.source_entity_id) &&
      allowedEntityIds.has(rel.target_entity_id),
  );

  return {
    entities: scopedEntities,
    relationships: scopedRelationships,
    totalLinkCount,
  };
}

export interface LayoutPosition {
  x: number;
  y: number;
}

export interface LayoutNodeInput {
  id: string;
  confidence?: number;
}

const LAYER_X_GAP = 250;
const LAYER_Y_GAP = 140;
const ISOLATED_COLS = 4;
const ISOLATED_X_GAP = 240;
const ISOLATED_Y_GAP = 105;

/**
 * Deterministic, zero-dependency graph layout for connected components and
 * isolated (0-edge) entities. Only depends on node IDs and relationship edges.
 */
export function computeDeterministicGraphLayout(
  entities: LayoutNodeInput[],
  relationships: Pick<KnowledgeRelationshipRow, 'source_entity_id' | 'target_entity_id'>[],
): Map<string, LayoutPosition> {
  const positions = new Map<string, LayoutPosition>();
  if (entities.length === 0) return positions;

  const entityIds = new Set(entities.map((e) => e.id));
  const adjacency = new Map<string, Set<string>>();
  for (const id of entityIds) {
    adjacency.set(id, new Set());
  }

  for (const rel of relationships) {
    if (
      rel.source_entity_id === rel.target_entity_id ||
      !entityIds.has(rel.source_entity_id) ||
      !entityIds.has(rel.target_entity_id)
    ) {
      continue;
    }
    adjacency.get(rel.source_entity_id)?.add(rel.target_entity_id);
    adjacency.get(rel.target_entity_id)?.add(rel.source_entity_id);
  }

  // Sort nodes deterministically by degree (desc), then id (asc)
  const ordered = [...entities].sort((a, b) => {
    const degDiff = (adjacency.get(b.id)?.size ?? 0) - (adjacency.get(a.id)?.size ?? 0);
    if (degDiff !== 0) return degDiff;
    return a.id.localeCompare(b.id);
  });

  const visited = new Set<string>();
  const isolatedIds: string[] = [];
  let cursorY = 40;

  for (const ent of ordered) {
    if (visited.has(ent.id)) continue;
    const neighbors = adjacency.get(ent.id);
    if (!neighbors || neighbors.size === 0) {
      visited.add(ent.id);
      isolatedIds.push(ent.id);
      continue;
    }

    // BFS layered layout per connected component
    const levels = new Map<number, string[]>();
    const queue: Array<{ id: string; level: number }> = [{ id: ent.id, level: 0 }];
    visited.add(ent.id);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const bucket = levels.get(current.level) ?? [];
      bucket.push(current.id);
      levels.set(current.level, bucket);

      const adj = Array.from(adjacency.get(current.id) ?? []).sort((a, b) => {
        const degDiff = (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0);
        return degDiff !== 0 ? degDiff : a.localeCompare(b);
      });

      for (const nextId of adj) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push({ id: nextId, level: current.level + 1 });
        }
      }
    }

    const levelKeys = Array.from(levels.keys()).sort((a, b) => a - b);
    const maxRowWidth = Math.max(...levelKeys.map((k) => levels.get(k)?.length ?? 1)) * LAYER_X_GAP;

    for (const lvl of levelKeys) {
      const row = levels.get(lvl) ?? [];
      const rowWidth = row.length * LAYER_X_GAP;
      const startX = 60 + Math.max(0, (maxRowWidth - rowWidth) / 2);
      row.forEach((nodeId, idx) => {
        positions.set(nodeId, {
          x: Math.round(startX + idx * LAYER_X_GAP),
          y: Math.round(cursorY + lvl * LAYER_Y_GAP),
        });
      });
    }

    cursorY += levelKeys.length * LAYER_Y_GAP + 70;
  }

  // Place isolated entities in a compact grid below connected components
  isolatedIds.forEach((nodeId, idx) => {
    const col = idx % ISOLATED_COLS;
    const row = Math.floor(idx / ISOLATED_COLS);
    positions.set(nodeId, {
      x: 60 + col * ISOLATED_X_GAP,
      y: Math.round(cursorY + row * ISOLATED_Y_GAP),
    });
  });

  return positions;
}
