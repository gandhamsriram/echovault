import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  FolderOpen,
  GitBranch,
  Loader2,
  MessageSquareText,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { useAuth } from '../hooks/useAuth';
import { fetchDashboardSummary } from '../services/dashboardService';
import { listMemories } from '../services/memoryService';
import type { MemoryFileType } from '../types';
import { formatFileSize } from '../utils/fileValidation';
import { formatShortDate } from '../utils/helpers';

function normalizeFileType(raw: string | null): MemoryFileType {
  if (raw === 'pdf' || raw === 'image' || raw === 'doc' || raw === 'bookmark') return raw;
  return 'doc';
}

export function DashboardPage() {
  const { user, authUser } = useAuth();
  const firstName = user.name.split(' ')[0] || 'there';

  const memoriesQuery = useQuery({
    queryKey: ['memories', authUser?.id],
    queryFn: listMemories,
    enabled: Boolean(authUser?.id),
  });

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', authUser?.id],
    queryFn: fetchDashboardSummary,
    enabled: Boolean(authUser?.id),
  });

  const memories = memoriesQuery.data ?? [];
  const memoryMap = useMemo(() => new Map(memories.map((m) => [m.id, m])), [memories]);

  const recentMemories = useMemo(() => memories.slice(0, 5), [memories]);

  const addedLast7Days = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return memories.filter((m) => new Date(m.created_at).getTime() >= cutoff).length;
  }, [memories]);

  const indexedCount = useMemo(
    () => memories.filter((m) => m.processing_status === 'completed').length,
    [memories],
  );

  const totalChunks = useMemo(
    () => memories.reduce((sum, m) => sum + (m.chunk_count ?? 0), 0),
    [memories],
  );

  const versions = summaryQuery.data?.memoryVersions ?? [];
  const versionsCount = summaryQuery.data?.memoryVersionsCount ?? 0;
  const relationshipsCount = summaryQuery.data?.relationshipsCount ?? 0;
  const activityLogs = summaryQuery.data?.activityLogs ?? [];

  const isError = memoriesQuery.isError || summaryQuery.isError;
  const errorMessage =
    (memoriesQuery.error instanceof Error ? memoriesQuery.error.message : null) ??
    (summaryQuery.error instanceof Error ? summaryQuery.error.message : null) ??
    'Unable to load dashboard data.';

  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleRetry = () => {
    void memoriesQuery.refetch();
    void summaryQuery.refetch();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-8"
    >
      {/* Editorial Briefing Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#EAE9E3] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.08em] text-[#8C9088]">
            Overview · {todayLabel}
          </p>
          <h2 className="font-editorial mt-1.5 text-3xl font-normal tracking-[-0.02em] text-[#252923]">
            Good afternoon, {firstName}.
          </h2>
          <p className="mt-1 text-sm text-[#666B63]">
            {memoriesQuery.isLoading
              ? 'Loading your workspace summary…'
              : memories.length === 0
                ? 'Upload your first file in Memory Vault to get started.'
                : `You have ${memories.length} ${memories.length === 1 ? 'file' : 'files'} stored in your Memory Vault.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/vault">
            <Button variant="secondary" size="sm">
              <UploadCloud className="h-3.5 w-3.5" />
              Add memory
            </Button>
          </Link>
          <Link to="/ask">
            <Button size="sm">
              <MessageSquareText className="h-3.5 w-3.5" />
              Ask EchoVault
            </Button>
          </Link>
        </div>
      </div>

      {isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6D1CE] bg-white px-4 py-3 text-sm text-[#9B3D3D]">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMessage}
          </span>
          <Button variant="secondary" size="sm" onClick={handleRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {/* Inline Hairline Metric Strip (Real Supabase counts only) */}
      <div className="grid grid-cols-2 divide-y divide-[#EAE9E3] border-b border-[#EAE9E3] pb-6 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          {
            label: 'Total memories',
            value: memoriesQuery.isLoading ? '…' : String(memories.length),
            note: memoriesQuery.isLoading ? 'Loading' : `${addedLast7Days} in last 7 days`,
            to: '/vault',
          },
          {
            label: 'Indexed files',
            value: memoriesQuery.isLoading ? '…' : String(indexedCount),
            note: memoriesQuery.isLoading ? 'Loading' : `${totalChunks} chunks`,
            to: '/vault',
          },
          {
            label: 'Connections found',
            value: summaryQuery.isLoading ? '…' : String(relationshipsCount),
            note: relationshipsCount === 0 ? 'None recorded yet' : 'Across saved topics',
            to: '/graph',
          },
          {
            label: 'Memory versions',
            value: summaryQuery.isLoading ? '…' : String(versionsCount),
            note: versionsCount === 0 ? 'None recorded yet' : 'Version records',
            to: '/vault',
          },
        ].map((stat, i) => (
          <Link
            key={stat.label}
            to={stat.to}
            className={`group block py-2 sm:py-0 ${i === 0 ? 'sm:pr-6' : 'sm:px-6'}`}
          >
            <p className="text-xs font-medium text-[#666B63] group-hover:text-[#252923]">
              {stat.label}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono-tech text-2xl font-medium tabular-nums text-[#252923]">
                {stat.value}
              </span>
              <span className="text-[11px] text-[#8C9088]">{stat.note}</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Main Split: Recently Added + Memory Versions | Connections + Workspace Tools + Recent Activity */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-8 lg:col-span-7">
          <section className="rounded-lg border border-[#EAE9E3] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#EAE9E3] pb-3">
              <h3 className="text-sm font-semibold text-[#252923]">Recently added</h3>
              <Link to="/vault" className="text-xs font-medium text-[#647660] hover:underline">
                All files
              </Link>
            </div>

            {memoriesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-[#8C9088]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#879B83]" />
                Loading your files…
              </div>
            ) : recentMemories.length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-2 py-6 sm:flex-row sm:items-center">
                <p className="text-xs text-[#8C9088]">You have not uploaded any files yet.</p>
                <Link to="/vault" className="text-xs font-medium text-[#647660] hover:underline">
                  Upload a file
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[#EAE9E3]">
                {recentMemories.map((mem) => (
                  <Link
                    key={mem.id}
                    to={`/vault?memory=${encodeURIComponent(mem.id)}`}
                    className="flex items-center justify-between gap-3 py-3 transition hover:bg-[#FAF9F6]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <FileTypeIcon type={normalizeFileType(mem.file_type)} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#252923]">{mem.title}</p>
                        <p className="font-mono-tech truncate text-[11px] text-[#8C9088]">
                          {mem.file_name ?? '—'} · {formatShortDate(mem.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {mem.processing_status && (
                        <Badge
                          variant={
                            mem.processing_status === 'completed'
                              ? 'success'
                              : mem.processing_status === 'failed'
                                ? 'error'
                                : 'neutral'
                          }
                        >
                          {mem.processing_status}
                        </Badge>
                      )}
                      <span className="hidden font-mono-tech text-[11px] text-[#666B63] sm:inline">
                        {formatFileSize(mem.file_size)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {versions.length > 0 && (
            <section className="rounded-lg border border-[#EAE9E3] bg-white p-5">
              <div className="flex items-center justify-between border-b border-[#EAE9E3] pb-3">
                <h3 className="text-sm font-semibold text-[#252923]">Memory versions</h3>
                <Link to="/vault" className="text-xs font-medium text-[#647660] hover:underline">
                  View vault
                </Link>
              </div>
              <div className="divide-y divide-[#EAE9E3]">
                {versions.slice(0, 4).map((ver) => (
                  <Link
                    key={ver.id}
                    to={`/vault?memory=${encodeURIComponent(ver.memory_id)}`}
                    className="group flex items-start justify-between gap-4 py-3.5 transition hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium text-[#252923] group-hover:text-[#647660]">
                        {memoryMap.get(ver.memory_id)?.title ?? 'Memory version'}
                      </span>
                      <p className="mt-1 line-clamp-1 text-xs text-[#666B63]">
                        {ver.change_description ?? ver.content_summary ?? 'Saved version'}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant="primary">v{ver.version_number}</Badge>
                      <span className="font-mono-tech text-[10px] text-[#8C9088]">
                        {formatShortDate(ver.created_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-[#EAE9E3] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#252923]">Connections found</h3>
                <p className="text-[11px] text-[#8C9088]">Relationships stored in your account</p>
              </div>
              <Link
                to="/graph"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#647660] hover:underline"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Open Graph
              </Link>
            </div>

            <div className="mt-4 rounded-md border border-dashed border-[#EAE9E3] bg-[#FAF9F6] px-4 py-7 text-center">
              <p className="font-mono-tech text-2xl font-medium text-[#252923] tabular-nums">
                {summaryQuery.isLoading ? '…' : relationshipsCount}
              </p>
              <p className="mt-1.5 text-xs text-[#8C9088]">
                {relationshipsCount === 0
                  ? 'Build your Knowledge Graph from indexed documents to visualize connections.'
                  : `${relationshipsCount} ${relationshipsCount === 1 ? 'relationship' : 'relationships'} recorded across your topics.`}
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-[#EAE9E3] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#252923]">Quick navigation</h3>
            <div className="mt-3 divide-y divide-[#EAE9E3]">
              {[
                {
                  to: '/vault',
                  label: 'Memory Vault',
                  desc: 'Upload, preview, and manage your files',
                  icon: FolderOpen,
                },
                {
                  to: '/ask',
                  label: 'Ask EchoVault',
                  desc: 'Semantic search and cited answers',
                  icon: MessageSquareText,
                },
                {
                  to: '/graph',
                  label: 'Knowledge Graph',
                  desc: 'Explore entities and connections',
                  icon: GitBranch,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex items-center justify-between gap-3 py-2.5 transition hover:bg-[#FAF9F6]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-[#879B83]" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#252923] group-hover:text-[#647660]">
                          {item.label}
                        </p>
                        <p className="truncate text-[11px] text-[#8C9088]">{item.desc}</p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#8C9088] group-hover:text-[#252923]" />
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="rounded-lg border border-[#EAE9E3] bg-white p-5">
            <h3 className="border-b border-[#EAE9E3] pb-2.5 text-xs font-semibold uppercase tracking-wider text-[#8C9088]">
              Recent activity
            </h3>
            {summaryQuery.isLoading ? (
              <p className="mt-3 text-xs text-[#8C9088]">Loading activity…</p>
            ) : activityLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[#8C9088]">No activity recorded yet.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {activityLogs.map((log) => (
                  <div key={log.id} className="flex items-baseline justify-between gap-3 text-xs">
                    <p className="truncate text-[#666B63]">
                      <span className="font-medium text-[#252923]">{log.action}</span>
                      {log.description ? ` · ${log.description}` : ''}
                    </p>
                    <span className="font-mono-tech shrink-0 text-[10px] text-[#8C9088]">
                      {formatShortDate(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </motion.div>
  );
}
