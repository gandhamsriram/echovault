import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpRight,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { DocumentScopePicker } from '../components/graph/DocumentScopePicker';
import { EntityNode } from '../components/graph/EntityNode';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  extractAllGraphMemories,
  extractMemoryGraph,
  fetchKnowledgeGraph,
  type GraphEntityWithSources,
  type GraphSourceLink,
} from '../services/graphService';
import { listMemories } from '../services/memoryService';
import type { MemoryFileType } from '../types';
import { getEntityTypeMeta, type LiveEntityNodeData } from '../utils/entityStyles';
import { computeDeterministicGraphLayout } from '../utils/graphLayout';
import { buildVaultCitationUrl, cn, formatShortDate } from '../utils/helpers';

const MAX_RENDERED_NODES = 100;

type GraphMode = 'all' | 'single';

function normalizeFileType(raw: string | null | undefined): MemoryFileType {
  if (raw === 'pdf' || raw === 'image' || raw === 'doc' || raw === 'bookmark') return raw;
  return 'doc';
}

function KnowledgeGraphCanvas() {
  const { authUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { fitView } = useReactFlow();

  const [graphMode, setGraphMode] = useState<GraphMode>('all');
  const [selectedMemoryId, setSelectedMemoryId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeType, setActiveType] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);

  const nodeTypes = useMemo(() => ({ entity: EntityNode }), []);
  const edgeTypes = useMemo(() => ({}), []);

  // Load authenticated user's indexed memories for Single Document mode
  const memoriesQuery = useQuery({
    queryKey: ['memories', authUser?.id],
    queryFn: listMemories,
    enabled: Boolean(authUser?.id),
    staleTime: 30_000,
  });

  const eligibleDocuments = useMemo(
    () => (memoriesQuery.data ?? []).filter((m) => m.processing_status === 'completed'),
    [memoriesQuery.data],
  );

  // Auto-select first eligible document when entering Single Document mode
  useEffect(() => {
    if (graphMode !== 'single') return;
    if (eligibleDocuments.length === 0) {
      setSelectedMemoryId(null);
      return;
    }
    if (!selectedMemoryId || !eligibleDocuments.some((d) => d.id === selectedMemoryId)) {
      setSelectedMemoryId(eligibleDocuments[0].id);
    }
  }, [graphMode, eligibleDocuments, selectedMemoryId]);

  const activeMemoryId = graphMode === 'single' ? selectedMemoryId : null;
  const activeDocument = useMemo(
    () => eligibleDocuments.find((d) => d.id === activeMemoryId) ?? null,
    [eligibleDocuments, activeMemoryId],
  );

  const graphQuery = useQuery({
    queryKey: ['knowledge-graph', authUser?.id, graphMode, activeMemoryId],
    queryFn: () => fetchKnowledgeGraph(activeMemoryId),
    enabled: Boolean(authUser?.id) && (graphMode === 'all' || Boolean(activeMemoryId)),
    staleTime: 30_000,
  });

  const entities = graphQuery.data?.entities ?? [];
  const relationships = graphQuery.data?.relationships ?? [];

  // Dynamic entity type filters derived from real fetched entities
  const availableTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ent of entities) {
      const key = (ent.entity_type ?? 'other').trim().toLowerCase() || 'other';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, count]) => ({
        id,
        label: getEntityTypeMeta(id).label,
        count,
      }));
  }, [entities]);

  // Degree count across active scope for top-100 ranking
  const degreeById = useMemo(() => {
    const map = new Map<string, number>();
    for (const rel of relationships) {
      map.set(rel.source_entity_id, (map.get(rel.source_entity_id) ?? 0) + 1);
      map.set(rel.target_entity_id, (map.get(rel.target_entity_id) ?? 0) + 1);
    }
    return map;
  }, [relationships]);

  // Filter across the complete fetched dataset
  const filteredEntities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entities.filter((ent) => {
      const entType = (ent.entity_type ?? 'other').trim().toLowerCase() || 'other';
      const matchesType = activeType === 'all' || entType === activeType;
      const matchesSearch =
        !q ||
        ent.name.toLowerCase().includes(q) ||
        (ent.description ?? '').toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [entities, search, activeType]);

  // Rank and cap at 100 visible nodes for smooth React Flow rendering
  const isCapped = filteredEntities.length > MAX_RENDERED_NODES;
  const displayedEntities = useMemo<GraphEntityWithSources[]>(() => {
    if (!isCapped) return filteredEntities;
    return [...filteredEntities]
      .sort((a, b) => {
        const degDiff = (degreeById.get(b.id) ?? 0) - (degreeById.get(a.id) ?? 0);
        if (degDiff !== 0) return degDiff;
        const memDiff = b.uniqueMemoryCount - a.uniqueMemoryCount;
        if (memDiff !== 0) return memDiff;
        return b.confidence - a.confidence;
      })
      .slice(0, MAX_RENDERED_NODES);
  }, [filteredEntities, isCapped, degreeById]);

  const visibleNodeIds = useMemo(
    () => new Set(displayedEntities.map((e) => e.id)),
    [displayedEntities],
  );

  // Preserve edges only when BOTH endpoints are visible
  const filteredRelationships = useMemo(
    () =>
      relationships.filter(
        (r) => visibleNodeIds.has(r.source_entity_id) && visibleNodeIds.has(r.target_entity_id),
      ),
    [relationships, visibleNodeIds],
  );

  // Deterministic auto-layout recalculated only when visible entities/edges change
  const layoutPositions = useMemo(
    () => computeDeterministicGraphLayout(displayedEntities, filteredRelationships),
    [displayedEntities, filteredRelationships],
  );

  const effectiveSelectedId =
    selectedId && visibleNodeIds.has(selectedId) ? selectedId : null;

  // Neighbor highlighting for selected entity
  const connectedIds = useMemo(() => {
    if (!effectiveSelectedId) return new Set<string>();
    const set = new Set<string>([effectiveSelectedId]);
    for (const rel of filteredRelationships) {
      if (rel.source_entity_id === effectiveSelectedId) set.add(rel.target_entity_id);
      if (rel.target_entity_id === effectiveSelectedId) set.add(rel.source_entity_id);
    }
    return set;
  }, [effectiveSelectedId, filteredRelationships]);

  const visibleNodes: Node<LiveEntityNodeData>[] = useMemo(
    () =>
      displayedEntities.map((ent) => ({
        id: ent.id,
        type: 'entity',
        position: layoutPositions.get(ent.id) ?? { x: 80, y: 80 },
        selected: ent.id === effectiveSelectedId,
        data: {
          label: ent.name,
          entityType: ent.entity_type ?? 'other',
          memoryCount: ent.uniqueMemoryCount,
          confidence: ent.confidence,
          dimmed: Boolean(effectiveSelectedId && !connectedIds.has(ent.id)),
        },
      })),
    [displayedEntities, layoutPositions, effectiveSelectedId, connectedIds],
  );

  const visibleEdges: Edge[] = useMemo(
    () =>
      filteredRelationships.map((rel) => {
        const isHighlighted =
          !effectiveSelectedId ||
          rel.source_entity_id === effectiveSelectedId ||
          rel.target_entity_id === effectiveSelectedId;
        return {
          id: rel.id,
          source: rel.source_entity_id,
          target: rel.target_entity_id,
          label: rel.relationship_type.replace(/_/g, ' '),
          animated: Boolean(effectiveSelectedId && isHighlighted),
          style: {
            stroke: isHighlighted ? '#879B83' : '#D7D5CC',
            strokeWidth: isHighlighted ? 1.8 : 1.1,
            opacity: isHighlighted ? 1 : 0.4,
          },
          labelStyle: {
            fill: isHighlighted ? '#252923' : '#8C9088',
            fontSize: 10,
            fontFamily: 'Inter, sans-serif',
            fontWeight: 500,
          },
          labelBgStyle: { fill: '#FFFFFF', fillOpacity: 0.94 },
          labelBgPadding: [5, 2],
          labelBgBorderRadius: 4,
        };
      }),
    [filteredRelationships, effectiveSelectedId],
  );

  const entityById = useMemo(() => {
    const map = new Map<string, GraphEntityWithSources>();
    for (const ent of entities) map.set(ent.id, ent);
    return map;
  }, [entities]);

  const selectedEntity = effectiveSelectedId ? entityById.get(effectiveSelectedId) ?? null : null;
  const selectedMeta = selectedEntity ? getEntityTypeMeta(selectedEntity.entity_type) : null;

  const relatedEdges = useMemo(() => {
    if (!effectiveSelectedId) return [];
    return relationships.filter(
      (r) => r.source_entity_id === effectiveSelectedId || r.target_entity_id === effectiveSelectedId,
    );
  }, [effectiveSelectedId, relationships]);

  // Deduplicate source cards by (memory_id + location_ref) while preserving excerpt
  const selectedSources = useMemo<GraphSourceLink[]>(() => {
    if (!selectedEntity) return [];
    const seen = new Set<string>();
    const out: GraphSourceLink[] = [];
    for (const src of selectedEntity.sources) {
      const key = `${src.memory_id}:${src.location_ref ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(src);
    }
    return out;
  }, [selectedEntity]);

  const hasFilters = Boolean(search.trim()) || activeType !== 'all';

  const handleModeChange = (nextMode: GraphMode) => {
    if (nextMode === graphMode) return;
    setGraphMode(nextMode);
    setSelectedId(null);
    setSearch('');
    setActiveType('all');
  };

  const handleSelectDocument = (memoryId: string) => {
    setSelectedMemoryId(memoryId);
    setSelectedId(null);
    setSearch('');
    setActiveType('all');
  };

  const handleClearFilters = () => {
    setSearch('');
    setActiveType('all');
  };

  const handleBuildOrRefreshGraph = async () => {
    if (isExtracting) return;
    if (graphMode === 'single' && !activeMemoryId) {
      toast({
        title: 'Select a document first',
        description: 'Choose an indexed document to extract its knowledge graph.',
        variant: 'info',
      });
      return;
    }

    setIsExtracting(true);
    try {
      const summary =
        graphMode === 'single' && activeMemoryId
          ? await extractMemoryGraph(activeMemoryId)
          : await extractAllGraphMemories();

      await queryClient.invalidateQueries({ queryKey: ['knowledge-graph', authUser?.id] });

      if (summary.status === 'partial') {
        toast({
          title: 'Graph partially updated',
          description: `Processed ${summary.memories_processed} file(s); ${summary.failed_memories?.length ?? 0} failed or timed out.`,
          variant: 'info',
        });
      } else if (summary.status === 'failed') {
        toast({
          title: 'Graph extraction failed',
          description: summary.failed_memories?.[0]?.error ?? 'Unable to extract graph from your files.',
          variant: 'error',
        });
      } else {
        toast({
          title: graphMode === 'single' ? 'Document graph updated' : 'Knowledge graph updated',
          description: `${summary.entities_created} new topics, ${summary.relationships_created} new connections.`,
          variant: 'success',
        });
      }
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: ['knowledge-graph', authUser?.id] });
      toast({
        title: 'Graph extraction failed',
        description:
          err instanceof Error
            ? err.message
            : 'Extraction timed out or failed. Any completed files were saved.',
        variant: 'error',
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const scopeStatusLabel =
    graphMode === 'single'
      ? `Single Document${activeDocument ? ` · ${activeDocument.file_name ?? activeDocument.title}` : ''}`
      : 'All Documents';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#EAE9E3] pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8C9088] truncate">
            {scopeStatusLabel} · {visibleNodes.length}
            {isCapped ? ` of ${filteredEntities.length}` : ''} topics · {visibleEdges.length} direct
            connections
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[#252923]">
            Explore relationships
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {effectiveSelectedId && (
            <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
              Reset focus
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void graphQuery.refetch()}
            disabled={graphQuery.isFetching || (graphMode === 'single' && !activeMemoryId)}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', graphQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void fitView({ padding: 0.2, duration: 300 })}
            disabled={visibleNodes.length === 0}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fit view
          </Button>
          <Button
            size="sm"
            onClick={() => void handleBuildOrRefreshGraph()}
            disabled={isExtracting || (graphMode === 'single' && !activeMemoryId)}
          >
            {isExtracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {isExtracting
              ? 'Extracting…'
              : graphMode === 'single'
                ? 'Build / Refresh document'
                : 'Build / Refresh graph'}
          </Button>
        </div>
      </div>

      {/* Mode Selector + Single Document Picker */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#EAE9E3] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-md border border-[#EAE9E3] bg-[#FAF9F6] p-0.5">
          <button
            type="button"
            onClick={() => handleModeChange('all')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition cursor-pointer',
              graphMode === 'all'
                ? 'bg-[#879B83] text-white'
                : 'text-[#666B63] hover:text-[#252923]',
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            All Documents
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('single')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition cursor-pointer',
              graphMode === 'single'
                ? 'bg-[#879B83] text-white'
                : 'text-[#666B63] hover:text-[#252923]',
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            Single Document
          </button>
        </div>

        {graphMode === 'single' ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-medium text-[#666B63]">Document:</span>
            <DocumentScopePicker
              documents={eligibleDocuments}
              selectedId={activeMemoryId}
              onSelect={handleSelectDocument}
              isLoading={memoriesQuery.isLoading}
            />
          </div>
        ) : (
          <p className="text-xs text-[#8C9088]">
            Showing combined topics and connections across all indexed files.
          </p>
        )}
      </div>

      {/* Filter Bar */}
      {entities.length > 0 && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 w-full lg:max-w-sm">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C9088]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Locate entity…"
                className="h-8.5 w-full rounded-md border border-[#EAE9E3] bg-white pl-8 pr-3 text-[13px] text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none focus:ring-2 focus:ring-[#879B83]/20"
              />
            </div>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={handleClearFilters}>
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#EAE9E3] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setActiveType('all')}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer',
                activeType === 'all'
                  ? 'bg-[#879B83] text-white'
                  : 'text-[#666B63] hover:text-[#252923]',
              )}
            >
              All ({entities.length})
            </button>
            {availableTypes.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setActiveType(filter.id)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer',
                  activeType === filter.id
                    ? 'bg-[#879B83] text-white'
                    : 'text-[#666B63] hover:text-[#252923]',
                )}
              >
                {filter.label} ({filter.count})
              </button>
            ))}
          </div>
        </div>
      )}

      {isCapped && (
        <div className="flex items-center justify-between rounded-md border border-[#D4DDD1] bg-[#EEF1EC] px-3.5 py-2 text-xs text-[#4E614B]">
          <span>
            Showing top {MAX_RENDERED_NODES} of {filteredEntities.length} matching topics by
            connection density. Search or filter by type to inspect specific topics.
          </span>
        </div>
      )}

      {/* States: No eligible docs / Loading / Error / Empty / Interactive Canvas */}
      {graphMode === 'single' && !memoriesQuery.isLoading && eligibleDocuments.length === 0 ? (
        <div className="rounded-lg border border-[#EAE9E3] bg-white p-6">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No indexed documents available"
            description="Upload and finish indexing at least one document in Memory Vault before viewing a Single Document graph."
          />
        </div>
      ) : graphQuery.isLoading || (graphMode === 'single' && memoriesQuery.isLoading) ? (
        <div className="flex h-[480px] items-center justify-center gap-2 rounded-lg border border-[#EAE9E3] bg-white text-sm text-[#666B63]">
          <Loader2 className="h-4.5 w-4.5 animate-spin text-[#879B83]" />
          Loading {graphMode === 'single' ? 'document' : 'knowledge'} graph…
        </div>
      ) : graphQuery.isError ? (
        <div className="flex h-[360px] flex-col items-center justify-center gap-3 rounded-lg border border-[#E6D1CE] bg-[#F8F0EF] px-6 text-center">
          <AlertCircle className="h-6 w-6 text-[#9B3D3D]" />
          <div>
            <p className="text-sm font-medium text-[#252923]">Unable to load Knowledge Graph</p>
            <p className="mt-1 text-xs text-[#9B3D3D]">
              {graphQuery.error instanceof Error
                ? graphQuery.error.message
                : 'Database query failed.'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => void graphQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : entities.length === 0 ? (
        <div className="rounded-lg border border-[#EAE9E3] bg-white p-6">
          <EmptyState
            icon={<Network className="h-5 w-5" />}
            title={
              graphMode === 'single'
                ? 'No topics extracted for this document yet'
                : 'No knowledge topics extracted yet'
            }
            description={
              graphMode === 'single'
                ? `Extract entities and relationships from "${activeDocument?.file_name ?? activeDocument?.title ?? 'this document'}" to visualize its graph.`
                : 'Upload and index documents in Memory Vault, then build your knowledge graph to see connected topics and source links.'
            }
            actionLabel={
              isExtracting
                ? 'Extracting…'
                : graphMode === 'single'
                  ? 'Build graph for this document'
                  : 'Build graph from indexed files'
            }
            onAction={() => void handleBuildOrRefreshGraph()}
          />
        </div>
      ) : visibleNodes.length === 0 ? (
        <div className="rounded-lg border border-[#EAE9E3] bg-white p-6">
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching topics"
            description="Try a different search term or clear your entity-type filter."
            actionLabel="Clear filters"
            onAction={handleClearFilters}
          />
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-12">
          <div
            className={cn(
              'min-w-0 h-[400px] sm:h-[500px] xl:h-[580px] overflow-hidden rounded-lg border border-[#EAE9E3] bg-[#FAF9F6]',
              selectedEntity ? 'xl:col-span-8' : 'xl:col-span-12',
            )}
          >
            <ReactFlow
              key={`${graphMode}:${activeMemoryId ?? 'all'}`}
              nodes={visibleNodes}
              edges={visibleEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodeClick={(_event, node) =>
                setSelectedId((prev) => (prev === node.id ? null : node.id))
              }
              onPaneClick={() => setSelectedId(null)}
              fitView
              fitViewOptions={{ padding: 0.2, minZoom: 0.15 }}
              minZoom={0.15}
              maxZoom={1.8}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#D7D5CC" gap={20} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                nodeColor="#879B83"
                maskColor="rgba(250, 249, 246, 0.78)"
                className="!rounded-md !border !border-[#EAE9E3] !bg-white"
              />
            </ReactFlow>
          </div>

          {selectedEntity && selectedMeta && (
            <aside className="rounded-lg border border-[#EAE9E3] bg-white xl:col-span-4 h-fit">
              <div className={cn('h-[3px] w-full', selectedMeta.accent)} />
              <div className="flex items-start justify-between gap-2 border-b border-[#EAE9E3] px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#8C9088]">
                      {selectedMeta.label} Entity
                    </p>
                    <span className="rounded bg-[#EEF1EC] px-1.5 py-0.5 text-[10px] font-medium text-[#4E614B] tabular-nums">
                      {Math.round(selectedEntity.confidence * 100)}% confidence
                    </span>
                  </div>
                  <h3 className="mt-0.5 break-words text-lg font-semibold text-[#252923]">
                    {selectedEntity.name}
                  </h3>
                  <p className="mt-0.5 text-[10px] text-[#8C9088] tabular-nums">
                    Updated {formatShortDate(selectedEntity.updated_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded p-1 text-[#8C9088] hover:bg-[#F3F2EE] hover:text-[#252923] cursor-pointer"
                  aria-label="Close entity inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-5 max-h-[500px] overflow-y-auto">
                <p className="text-[13px] leading-relaxed text-[#666B63]">
                  {selectedEntity.description || 'No description recorded for this topic.'}
                </p>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
                    Direct connections ({relatedEdges.length})
                  </p>
                  {relatedEdges.length === 0 ? (
                    <p className="mt-2 text-xs text-[#8C9088]">
                      No direct relationships recorded in this view.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-[#EAE9E3] border-y border-[#EAE9E3]">
                      {relatedEdges.map((edge) => {
                        const otherId =
                          edge.source_entity_id === selectedEntity.id
                            ? edge.target_entity_id
                            : edge.source_entity_id;
                        const other = entityById.get(otherId);
                        return (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => setSelectedId(otherId)}
                            className="w-full py-2 text-left transition hover:text-[#4E614B] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[#252923]">
                                {other?.name ?? otherId}
                              </span>
                              <span className="text-[10px] text-[#8C9088]">
                                {edge.relationship_type.replace(/_/g, ' ')}
                              </span>
                            </div>
                            {edge.evidence && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-[#666B63]">
                                {edge.evidence}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
                    Linked sources ({selectedSources.length})
                  </p>
                  {selectedSources.length === 0 ? (
                    <p className="mt-2 text-xs text-[#8C9088]">
                      No linked source documents found.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {selectedSources.map((src) => (
                        <Link
                          key={src.id}
                          to={buildVaultCitationUrl(src.memory_id, src.location_ref)}
                          className="block rounded-md border border-[#EAE9E3] p-2.5 text-xs transition hover:border-[#879B83]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <FileTypeIcon type={normalizeFileType(src.file_type)} size="sm" />
                              <span className="truncate font-medium text-[#252923]">
                                {src.file_name}
                              </span>
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#8C9088]" />
                          </div>
                          {src.location_ref && (
                            <p className="mt-1 text-[10px] font-medium text-[#647660]">
                              {src.location_ref}
                            </p>
                          )}
                          {src.excerpt && (
                            <p className="mt-1 line-clamp-2 border-l-2 border-[#EAE9E3] pl-2 text-[11px] text-[#666B63]">
                              {src.excerpt}
                            </p>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </motion.div>
  );
}

export function KnowledgeGraphPage() {
  return (
    <ReactFlowProvider>
      <KnowledgeGraphCanvas />
    </ReactFlowProvider>
  );
}
