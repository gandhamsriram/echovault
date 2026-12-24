import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { DeleteConfirmModal } from '../components/memory/DeleteConfirmModal';
import { OfficeDocumentPreview } from '../components/memory/OfficeDocumentPreview';
import { PdfCanvasViewer } from '../components/memory/PdfCanvasViewer';
import { PptxPreview } from '../components/memory/PptxPreview';
import { SpreadsheetPreview } from '../components/memory/SpreadsheetPreview';
import { fetchMemoryPreviewPdfBlob } from '../services/memoryService';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  deleteMemory,
  downloadMemoryBlob,
  downloadMemoryFile,
  getSignedPreviewUrl,
  listMemories,
  readTextMemoryPreview,
  renameMemoryTitle,
  triggerMemoryProcessing,
  uploadMemoryFile,
} from '../services/memoryService';
import type { MemoryFileType } from '../types';
import type { MemoryRow, ProcessingStatus } from '../types/database';
import {
  ACCEPTED_FILE_INPUT,
  formatFileSize,
  getFileFormatLabel,
  getPreviewMode,
  validateMemoryFile,
} from '../utils/fileValidation';
import { cn, formatShortDate } from '../utils/helpers';

const typeFilters: { id: 'all' | Exclude<MemoryFileType, 'bookmark'>; label: string }[] = [
  { id: 'all', label: 'All files' },
  { id: 'pdf', label: 'Documents' },
  { id: 'doc', label: 'Notes' },
  { id: 'image', label: 'Images' },
];

type SortOrder = 'newest' | 'oldest';

interface UploadProgressItem {
  id: string;
  name: string;
  progress: number;
  error?: string;
}

function normalizeFileType(raw: string | null): MemoryFileType {
  if (raw === 'pdf' || raw === 'image' || raw === 'doc' || raw === 'bookmark') return raw;
  return 'doc';
}

export function MemoryVaultPage() {
  const { authUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedMemoryId = searchParams.get('memory');
  const linkedPageParam = searchParams.get('page');
  const linkedSheetParam = searchParams.get('sheet');
  const linkedPage = useMemo(() => {
    if (!linkedPageParam) return null;
    const parsed = Number.parseInt(linkedPageParam, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
  }, [linkedPageParam]);

  const [search, setSearch] = useState('');
  const [activeType, setActiveType] = useState<'all' | Exclude<MemoryFileType, 'bookmark'>>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);

  // Preview state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [sheetVisualUrl, setSheetVisualUrl] = useState<string | null>(null);
  const [sheetVisualBlob, setSheetVisualBlob] = useState<Blob | null>(null);
  const [sheetViewMode, setSheetViewMode] = useState<'visual' | 'table'>('visual');
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);

  // Download, process & delete state
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemoryRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const appliedLinkedMemoryRef = useRef<string | null>(null);
  const hasAutoSelectedRef = useRef(false);

  const {
    data: memories = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['memories', authUser?.id],
    queryFn: listMemories,
    enabled: Boolean(authUser?.id),
    refetchInterval: (query) => {
      const rows = query.state.data ?? [];
      return rows.some((r) => r.processing_status === 'processing') ? 4000 : false;
    },
  });

  // Honor ?memory=<id> deep-link once per URL change, or auto-select the first memory once on initial load.
  // Never re-run on manual file clicks or when the user closes the preview panel.
  useEffect(() => {
    if (memories.length === 0) return;

    if (linkedMemoryId && appliedLinkedMemoryRef.current !== linkedMemoryId) {
      if (memories.some((m) => m.id === linkedMemoryId)) {
        appliedLinkedMemoryRef.current = linkedMemoryId;
        hasAutoSelectedRef.current = true;
        setSelectedId(linkedMemoryId);
      }
      return;
    }

    if (!linkedMemoryId) {
      appliedLinkedMemoryRef.current = null;
    }

    if (!hasAutoSelectedRef.current && !linkedMemoryId) {
      hasAutoSelectedRef.current = true;
      setSelectedId(memories[0].id);
      return;
    }

    if (selectedId && !memories.some((m) => m.id === selectedId)) {
      setSelectedId(null);
    }
  }, [memories, linkedMemoryId, selectedId]);

  const handleSelectMemory = (id: string) => {
    hasAutoSelectedRef.current = true;
    setSelectedId(id);
    if (linkedMemoryId && linkedMemoryId !== id) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleClosePreview = () => {
    hasAutoSelectedRef.current = true;
    setSelectedId(null);
    if (linkedMemoryId || linkedPageParam || linkedSheetParam) {
      setSearchParams({}, { replace: true });
    }
  };

  const selectedMemory = useMemo(
    () => memories.find((m) => m.id === selectedId) ?? null,
    [memories, selectedId],
  );

  // Apply cited page/slide/sheet only when viewing the deep-linked memory
  const activeCitationPage =
    selectedMemory && linkedMemoryId === selectedMemory.id ? linkedPage : null;
  const activeCitationSheet =
    selectedMemory && linkedMemoryId === selectedMemory.id ? linkedSheetParam : null;

  // Reset rename state whenever selection changes
  useEffect(() => {
    setIsRenaming(false);
    setRenameValue(selectedMemory?.title ?? '');
  }, [selectedMemory?.id, selectedMemory?.title]);

  // Fetch secure preview for the selected file
  useEffect(() => {
    let active = true;
    let createdSheetUrl: string | null = null;
    setPreviewUrl(null);
    setPreviewBlob(null);
    setSheetVisualUrl(null);
    setSheetVisualBlob(null);
    setSheetViewMode('visual');
    setTextPreview(null);
    setPreviewError(null);

    if (!selectedMemory?.storage_path) return;

    const previewMode = getPreviewMode(selectedMemory.file_name, selectedMemory.file_type);
    const storagePath = selectedMemory.storage_path;

    if (previewMode === 'none' || previewMode === 'pptx' || previewMode === 'docx') {
      setPreviewLoading(false);
      return;
    }

    setPreviewLoading(true);
    const load = async () => {
      try {
        if (previewMode === 'image') {
          const url = await getSignedPreviewUrl(storagePath, 120);
          if (active) setPreviewUrl(url);
        } else if (previewMode === 'pdf') {
          const [blob, url] = await Promise.all([
            downloadMemoryBlob(storagePath),
            getSignedPreviewUrl(storagePath, 120),
          ]);
          if (active) {
            setPreviewBlob(blob);
            setPreviewUrl(url);
          }
        } else if (previewMode === 'spreadsheet') {
          // Load interactive blob AND try original-fidelity visual PDF preview via LibreOffice
          const blob = await downloadMemoryBlob(storagePath);
          if (active) setPreviewBlob(blob);
          if (linkedMemoryId === selectedMemory.id && linkedSheetParam) {
            if (active) setSheetViewMode('table');
          }
          try {
            const pdfBlob = await fetchMemoryPreviewPdfBlob(selectedMemory.id);
            if (active) {
              createdSheetUrl = URL.createObjectURL(pdfBlob);
              setSheetVisualBlob(pdfBlob);
              setSheetVisualUrl(createdSheetUrl);
            }
          } catch {
            if (active) setSheetViewMode('table');
          }
        } else if ((selectedMemory.file_name ?? '').toLowerCase().endsWith('.csv')) {
          const blob = await downloadMemoryBlob(storagePath);
          if (active) setPreviewBlob(blob);
        } else {
          const content = await readTextMemoryPreview(storagePath);
          if (active) setTextPreview(content);
        }
      } catch (err) {
        if (active) {
          setPreviewError(err instanceof Error ? err.message : 'Unable to load file preview.');
        }
      } finally {
        if (active) setPreviewLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      if (createdSheetUrl) URL.revokeObjectURL(createdSheetUrl);
    };
  }, [selectedMemory?.id, selectedMemory?.storage_path, selectedMemory?.file_name, selectedMemory?.file_type]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = memories.filter((item) => {
      const fType = normalizeFileType(item.file_type);
      const matchesType = activeType === 'all' || fType === activeType;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.file_name ?? '').toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });

    return [...list].sort((a, b) => {
      const timeA = new Date(a.created_at).getTime();
      const timeB = new Date(b.created_at).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [memories, search, activeType, sortOrder]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const existingNames = new Set(
      memories.map((m) => (m.file_name ?? '').toLowerCase()).filter(Boolean),
    );

    const fileArray = Array.from(files);
    if (fileInputRef.current) fileInputRef.current.value = '';

    for (const file of fileArray) {
      const check = validateMemoryFile(file);
      if (!check.valid) {
        toast({
          title: 'File rejected',
          description: check.error,
          variant: 'error',
        });
        continue;
      }

      const uploadId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setUploads((prev) => [...prev, { id: uploadId, name: file.name, progress: 10 }]);

      try {
        const created = await uploadMemoryFile(file, existingNames, (percent) => {
          setUploads((prev) =>
            prev.map((u) => (u.id === uploadId ? { ...u, progress: percent } : u)),
          );
        });

        if (created.file_name) {
          existingNames.add(created.file_name.toLowerCase());
        }

        await queryClient.invalidateQueries({ queryKey: ['memories', authUser?.id] });
        setSelectedId(created.id);
        setUploads((prev) => prev.filter((u) => u.id !== uploadId));
        toast({
          title: 'File uploaded',
          description: created.file_name ?? created.title,
          variant: 'success',
        });

        // Best-effort: kick off extraction & embedding pipeline in the background.
        void triggerMemoryProcessing(created.id)
          .then(() => queryClient.invalidateQueries({ queryKey: ['memories', authUser?.id] }))
          .catch(() => {
            // Leave status as pending if AI service is not running yet.
          });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        setUploads((prev) =>
          prev.map((u) => (u.id === uploadId ? { ...u, progress: 100, error: message } : u)),
        );
        toast({
          title: 'Upload failed',
          description: message,
          variant: 'error',
        });
        window.setTimeout(() => {
          setUploads((prev) => prev.filter((u) => u.id !== uploadId));
        }, 4500);
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFilesSelected(e.dataTransfer.files);
  };

  const handleDownload = async (item: MemoryRow) => {
    setDownloadingId(item.id);
    try {
      await downloadMemoryFile(item);
      toast({
        title: 'Download started',
        description: item.file_name ?? item.title,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Could not download file.',
        variant: 'error',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMemory) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast({ title: 'Title cannot be empty', variant: 'error' });
      return;
    }

    setRenameSaving(true);
    try {
      await renameMemoryTitle(selectedMemory.id, trimmed);
      await queryClient.invalidateQueries({ queryKey: ['memories', authUser?.id] });
      setIsRenaming(false);
      toast({ title: 'Title updated', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Rename failed',
        description: err instanceof Error ? err.message : 'Could not rename memory.',
        variant: 'error',
      });
    } finally {
      setRenameSaving(false);
    }
  };

  const handleProcessMemory = async (item: MemoryRow, forceRetry = false) => {
    setProcessingId(item.id);
    try {
      const res = await triggerMemoryProcessing(item.id, forceRetry);
      await queryClient.invalidateQueries({ queryKey: ['memories', authUser?.id] });
      toast({
        title: res.status === 'completed' ? 'Already indexed' : 'Processing started',
        description: item.file_name ?? item.title,
        variant: 'info',
      });
    } catch (err) {
      toast({
        title: 'Processing unavailable',
        description: err instanceof Error ? err.message : 'Start backend and AI service to process files.',
        variant: 'warning',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const statusBadgeVariant = (s?: ProcessingStatus): 'neutral' | 'primary' | 'success' | 'error' => {
    if (s === 'completed') return 'success';
    if (s === 'processing') return 'primary';
    if (s === 'failed') return 'error';
    return 'neutral';
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteMemory(deleteTarget);
      await queryClient.invalidateQueries({ queryKey: ['memories', authUser?.id] });
      if (selectedId === deleteTarget.id) setSelectedId(null);
      toast({
        title: 'File deleted',
        description: deleteTarget.file_name ?? deleteTarget.title,
        variant: 'info',
      });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete file.',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#EAE9E3] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.08em] text-[#8C9088]">
            Recently added · {memories.length} {memories.length === 1 ? 'file' : 'files'}
          </p>
          <h2 className="font-editorial mt-1 text-[30px] leading-tight text-[#252923]">
            Memory Vault
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_INPUT}
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            <UploadCloud className="h-3.5 w-3.5" />
            Upload files
          </Button>
        </div>
      </div>

      {/* Drag Overlay */}
      {isDragging && (
        <div
          onDragLeave={() => setIsDragging(false)}
          className="rounded-lg border-2 border-dashed border-[#879B83] bg-[#EEF1EC]/80 px-4 py-7 text-center text-sm font-medium text-[#4E614B]"
        >
          Drop documents, presentations, spreadsheets, e-books, HTML, notes, or images (max 20 MB each)
        </div>
      )}

      {/* Upload Progress Bars */}
      {uploads.length > 0 && (
        <div className="space-y-2">
          {uploads.map((up) => (
            <div
              key={up.id}
              className={cn(
                'rounded-md border bg-white px-4 py-2.5',
                up.error ? 'border-[#C98A8A]/50' : 'border-[#EAE9E3]',
              )}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[#252923]">
                  {up.error ? `Failed: ${up.name}` : `Uploading ${up.name}…`}
                </span>
                <span
                  className={cn(
                    'tabular-nums font-medium shrink-0',
                    up.error ? 'text-[#9B3D3D]' : 'text-[#647660]',
                  )}
                >
                  {up.error ? 'Error' : `${Math.min(up.progress, 100)}%`}
                </span>
              </div>
              {up.error ? (
                <p className="mt-1 text-xs text-[#9B3D3D]">{up.error}</p>
              ) : (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF1EC]">
                  <div
                    className="h-full bg-[#879B83] transition-all duration-200"
                    style={{ width: `${Math.min(up.progress, 100)}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C9088]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or filename…"
              className="h-8.5 w-full rounded-md border border-[#EAE9E3] bg-white pl-8 pr-3 text-[13px] text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none focus:ring-2 focus:ring-[#879B83]/20"
            />
          </div>

          <div className="inline-flex rounded-md border border-[#EAE9E3] bg-white p-0.5">
            {typeFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveType(f.id)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer',
                  activeType === f.id
                    ? 'bg-[#879B83] text-white'
                    : 'text-[#666B63] hover:text-[#252923]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            className="h-8.5 rounded-md border border-[#EAE9E3] bg-white px-2.5 text-xs font-medium text-[#252923] focus:border-[#879B83] focus:outline-none"
            aria-label="Sort files"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>

          <div className="inline-flex rounded-md border border-[#EAE9E3] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'rounded p-1.5 transition cursor-pointer',
                viewMode === 'list' ? 'bg-[#F3F2EE] text-[#252923]' : 'text-[#8C9088]',
              )}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={cn(
                'rounded p-1.5 transition cursor-pointer',
                viewMode === 'grid' ? 'bg-[#F3F2EE] text-[#252923]' : 'text-[#8C9088]',
              )}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2.5 rounded-lg border border-[#EAE9E3] bg-white py-16 text-sm text-[#666B63]">
          <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
          Loading your files…
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#E6D1CE] bg-white px-6 py-14 text-center">
          <AlertCircle className="h-6 w-6 text-[#9B3D3D]" />
          <h3 className="mt-3 text-base font-semibold text-[#252923]">Could not load files</h3>
          <p className="mt-1 max-w-md text-sm text-[#666B63]">
            {error instanceof Error ? error.message : 'Unable to fetch memories from Supabase.'}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refetch()} className="mt-4">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className={cn('min-w-0', selectedMemory ? 'xl:col-span-7' : 'xl:col-span-12')}>
            {filtered.length === 0 ? (
              memories.length === 0 ? (
                <EmptyState
                  icon={<UploadCloud className="h-5 w-5" />}
                  title="Your Memory Vault is empty"
                  description="Upload PDF, Office (DOCX, PPTX, XLSX, ODT, ODS, ODP, RTF), CSV, EPUB, HTML, TXT, MD, or image files (up to 20 MB each)."
                  actionLabel="Upload your first file"
                  onAction={() => fileInputRef.current?.click()}
                />
              ) : (
                <EmptyState
                  icon={<FolderOpen className="h-5 w-5" />}
                  title="No matching files"
                  description="Try clearing your search or selecting a different file type filter."
                  actionLabel="Clear filters"
                  onAction={() => {
                    setSearch('');
                    setActiveType('all');
                  }}
                />
              )
            ) : viewMode === 'list' ? (
              <div className="overflow-hidden rounded-lg border border-[#EAE9E3] bg-white">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[#EAE9E3] bg-[#F3F2EE]/60 text-[11px] font-medium uppercase tracking-wider text-[#8C9088]">
                    <tr>
                      <th className="px-4 py-2.5">File</th>
                      <th className="hidden px-4 py-2.5 sm:table-cell">Type</th>
                      <th className="hidden px-4 py-2.5 md:table-cell">Size</th>
                      <th className="hidden px-4 py-2.5 lg:table-cell">Last updated</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE9E3]">
                    {filtered.map((item) => {
                      const fType = normalizeFileType(item.file_type);
                      return (
                        <tr
                          key={item.id}
                          onClick={() => handleSelectMemory(item.id)}
                          className={cn(
                            'cursor-pointer transition-colors',
                            selectedId === item.id ? 'bg-[#EEF1EC]/55' : 'hover:bg-[#FAF9F6]',
                          )}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <FileTypeIcon type={fType} size="sm" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[#252923]">{item.title}</p>
                                <p className="truncate text-[11px] text-[#8C9088]">
                                  {item.file_name ?? '—'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-4 py-3 sm:table-cell">
                            <Badge variant="neutral">
                              {getFileFormatLabel(item.file_name, item.file_type)}
                            </Badge>
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-[#666B63] tabular-nums md:table-cell">
                            {formatFileSize(item.file_size)}
                          </td>
                          <td className="hidden px-4 py-3 text-[12px] text-[#8C9088] tabular-nums lg:table-cell">
                            {formatShortDate(item.updated_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDownload(item);
                                }}
                                disabled={downloadingId === item.id}
                                className="rounded p-1.5 text-[#8C9088] hover:bg-[#F3F2EE] hover:text-[#252923] disabled:opacity-40 cursor-pointer"
                                aria-label={`Download ${item.title}`}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTarget(item);
                                }}
                                className="rounded p-1.5 text-[#8C9088] hover:bg-[#F9EFEF] hover:text-[#9B3D3D] cursor-pointer"
                                aria-label={`Delete ${item.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filtered.map((item) => {
                  const fType = normalizeFileType(item.file_type);
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectMemory(item.id)}
                      className={cn(
                        'cursor-pointer rounded-lg border bg-white p-4 transition-colors',
                        selectedId === item.id
                          ? 'border-[#879B83] ring-1 ring-[#879B83]/40'
                          : 'border-[#EAE9E3] hover:border-[#D7D5CC]',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <FileTypeIcon type={fType} size="sm" />
                        <Badge variant="neutral">
                          {getFileFormatLabel(item.file_name, item.file_type)}
                        </Badge>
                      </div>
                      <h3 className="mt-3 truncate text-[15px] font-medium text-[#252923]">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#8C9088]">
                        {item.file_name ?? '—'}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-[11px] text-[#8C9088] tabular-nums">
                        <span>{formatFileSize(item.file_size)}</span>
                        <span>{formatShortDate(item.updated_at)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Secure Preview Inspector */}
          {selectedMemory && (
            <aside className="rounded-lg border border-[#EAE9E3] bg-white xl:col-span-5 h-fit">
              <div className="flex items-center justify-between border-b border-[#EAE9E3] bg-[#F3F2EE]/50 px-4 py-3">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#666B63]">
                  File preview
                </span>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className="rounded p-1 text-[#8C9088] hover:bg-[#EAE9E3]/60 hover:text-[#252923] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {/* Title / Inline Rename */}
                <div className="flex items-start gap-3">
                  <FileTypeIcon type={normalizeFileType(selectedMemory.file_type)} size="md" />
                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <form onSubmit={(e) => void handleRenameSubmit(e)} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="h-8 flex-1 rounded-md border border-[#879B83] bg-white px-2.5 text-sm text-[#252923] focus:outline-none focus:ring-2 focus:ring-[#879B83]/20"
                        />
                        <button
                          type="submit"
                          disabled={renameSaving}
                          className="rounded-md bg-[#879B83] p-1.5 text-white hover:bg-[#73876F] disabled:opacity-50 cursor-pointer"
                          aria-label="Save title"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsRenaming(false);
                            setRenameValue(selectedMemory.title);
                          }}
                          className="rounded-md border border-[#EAE9E3] p-1.5 text-[#666B63] hover:bg-[#F3F2EE] cursor-pointer"
                          aria-label="Cancel rename"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-[15px] font-medium text-[#252923]">
                          {selectedMemory.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setIsRenaming(true)}
                          className="rounded p-1 text-[#8C9088] hover:bg-[#F3F2EE] hover:text-[#252923] cursor-pointer"
                          title="Rename title"
                          aria-label="Rename title"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <p className="mt-0.5 truncate text-xs text-[#8C9088]">
                      {selectedMemory.file_name ?? '—'}
                    </p>
                  </div>
                </div>

                {/* Preview Body */}
                <div className="overflow-hidden rounded-md border border-[#EAE9E3] bg-[#FAF9F6]">
                  {previewLoading ? (
                    <div className="flex h-56 items-center justify-center gap-2 text-xs text-[#666B63]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
                      Loading secure preview…
                    </div>
                  ) : previewError ? (
                    <div className="flex h-40 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
                      <AlertCircle className="h-4 w-4 mb-1.5" />
                      {previewError}
                    </div>
                  ) : getPreviewMode(selectedMemory.file_name, selectedMemory.file_type) === 'image' && previewUrl ? (
                    <img
                      key={selectedMemory.id}
                      src={previewUrl}
                      alt={selectedMemory.title}
                      className="max-h-72 w-full object-contain bg-[#FAF9F6]"
                    />
                  ) : getPreviewMode(selectedMemory.file_name, selectedMemory.file_type) === 'pdf' && previewBlob ? (
                    <PdfCanvasViewer
                      key={selectedMemory.id}
                      blob={previewBlob}
                      title={selectedMemory.title}
                      label="Page"
                      initialPage={activeCitationPage}
                      fullViewUrl={previewUrl}
                      continuous
                      heightClassName="h-[460px]"
                    />
                  ) : getPreviewMode(selectedMemory.file_name, selectedMemory.file_type) === 'docx' ? (
                    <OfficeDocumentPreview
                      key={selectedMemory.id}
                      memoryId={selectedMemory.id}
                      storagePath={selectedMemory.storage_path}
                      fileName={selectedMemory.file_name}
                      title={selectedMemory.title}
                      initialPage={activeCitationPage}
                    />
                  ) : getPreviewMode(selectedMemory.file_name, selectedMemory.file_type) === 'pptx' ? (
                    <PptxPreview
                      key={selectedMemory.id}
                      memoryId={selectedMemory.id}
                      storagePath={selectedMemory.storage_path}
                      fileName={selectedMemory.file_name}
                      title={selectedMemory.title}
                      fallbackBlob={previewBlob}
                      initialSlide={activeCitationPage}
                    />
                  ) : getPreviewMode(selectedMemory.file_name, selectedMemory.file_type) === 'spreadsheet' && previewBlob ? (
                    <div key={selectedMemory.id} className="flex flex-col">
                      {sheetVisualUrl && (
                        <div className="flex items-center justify-between border-b border-[#EAE9E3] bg-[#F3F2EE]/50 px-3 py-1.5 text-[11px]">
                          <div className="inline-flex rounded border border-[#EAE9E3] bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => setSheetViewMode('visual')}
                              className={cn(
                                'rounded px-2 py-0.5 font-medium transition cursor-pointer',
                                sheetViewMode === 'visual'
                                  ? 'bg-[#879B83] text-white'
                                  : 'text-[#666B63] hover:text-[#252923]',
                              )}
                            >
                              Original layout
                            </button>
                            <button
                              type="button"
                              onClick={() => setSheetViewMode('table')}
                              className={cn(
                                'rounded px-2 py-0.5 font-medium transition cursor-pointer',
                                sheetViewMode === 'table'
                                  ? 'bg-[#879B83] text-white'
                                  : 'text-[#666B63] hover:text-[#252923]',
                              )}
                            >
                              Data table
                            </button>
                          </div>
                          <a
                            href={sheetVisualUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#647660] hover:underline"
                          >
                            Open full view
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                      {sheetVisualBlob && sheetViewMode === 'visual' ? (
                        <PdfCanvasViewer
                          key={`sheet-pdf-${selectedMemory.id}`}
                          blob={sheetVisualBlob}
                          title={selectedMemory.title}
                          label="Page"
                          fullViewUrl={sheetVisualUrl}
                          continuous
                          footerText="Original worksheet layout (borders, colors & merged cells)"
                          heightClassName="h-[460px]"
                        />
                      ) : (
                        <SpreadsheetPreview
                          key={`sheet-tbl-${selectedMemory.id}`}
                          blob={previewBlob}
                          fileName={selectedMemory.file_name}
                          initialSheet={activeCitationSheet}
                        />
                      )}
                    </div>
                  ) : (selectedMemory.file_name ?? '').toLowerCase().endsWith('.csv') && previewBlob ? (
                    <SpreadsheetPreview
                      key={`csv-${selectedMemory.id}`}
                      blob={previewBlob}
                      fileName={selectedMemory.file_name}
                    />
                  ) : textPreview !== null ? (
                    <pre className="max-h-[460px] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words p-4 text-[13px] leading-relaxed text-[#252923] font-sans">
                      {textPreview || '(Empty file)'}
                    </pre>
                  ) : (
                    <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                      <FileTypeIcon type={normalizeFileType(selectedMemory.file_type)} size="lg" />
                      <p className="mt-3 text-sm font-medium text-[#252923]">
                        Inline preview not available for{' '}
                        {getFileFormatLabel(selectedMemory.file_name, selectedMemory.file_type)} files
                      </p>
                      <p className="mt-1 text-xs text-[#666B63]">
                        Download this file to view it safely on your device.
                      </p>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleDownload(selectedMemory)}
                        disabled={downloadingId === selectedMemory.id}
                        className="mt-4"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === selectedMemory.id ? 'Downloading…' : 'Download file'}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Metadata */}
                <dl className="space-y-2 border-t border-[#EAE9E3] pt-4 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8C9088]">File size</dt>
                    <dd className="text-[#252923] tabular-nums">
                      {formatFileSize(selectedMemory.file_size)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8C9088]">MIME type</dt>
                    <dd className="truncate text-[#252923]">{selectedMemory.mime_type ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8C9088]">Uploaded</dt>
                    <dd className="text-[#252923] tabular-nums">
                      {formatShortDate(selectedMemory.created_at)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8C9088]">Last updated</dt>
                    <dd className="text-[#252923] tabular-nums">
                      {formatShortDate(selectedMemory.updated_at)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#EAE9E3] pt-2">
                    <dt className="text-[#8C9088]">Indexing status</dt>
                    <dd className="flex items-center gap-2">
                      <Badge variant={statusBadgeVariant(selectedMemory.processing_status)}>
                        {selectedMemory.processing_status ?? 'pending'}
                      </Badge>
                      {typeof selectedMemory.chunk_count === 'number' &&
                        selectedMemory.chunk_count > 0 && (
                          <span className="text-[11px] text-[#666B63] tabular-nums">
                            {selectedMemory.chunk_count} chunks
                          </span>
                        )}
                    </dd>
                  </div>
                </dl>

                {selectedMemory.processing_status === 'failed' && selectedMemory.processing_error && (
                  <div className="rounded-md border border-[#E6D1CE] bg-[#F8F0EF] px-3 py-2 text-xs text-[#9B3D3D]">
                    {selectedMemory.processing_error}
                  </div>
                )}

                {selectedMemory.processing_status !== 'completed' ? (
                  <Button
                    size="sm"
                    variant="soft"
                    className="w-full"
                    disabled={
                      processingId === selectedMemory.id ||
                      selectedMemory.processing_status === 'processing'
                    }
                    onClick={() =>
                      void handleProcessMemory(
                        selectedMemory,
                        selectedMemory.processing_status === 'failed',
                      )
                    }
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        (processingId === selectedMemory.id ||
                          selectedMemory.processing_status === 'processing') &&
                          'animate-spin',
                      )}
                    />
                    {selectedMemory.processing_status === 'processing'
                      ? 'Processing…'
                      : selectedMemory.processing_status === 'failed'
                        ? 'Retry processing'
                        : 'Extract & index file'}
                  </Button>
                ) : ['docx', 'doc', 'odt', 'rtf', 'png', 'jpg', 'jpeg', 'webp'].includes(
                    (selectedMemory.file_name ?? '').split('.').pop()?.toLowerCase() ?? '',
                  ) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={processingId === selectedMemory.id}
                    onClick={() => void handleProcessMemory(selectedMemory, true)}
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        processingId === selectedMemory.id && 'animate-spin',
                      )}
                    />
                    {processingId === selectedMemory.id
                      ? 'Re-indexing…'
                      : 'Re-index with page locations'}
                  </Button>
                ) : null}

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => void handleDownload(selectedMemory)}
                    disabled={downloadingId === selectedMemory.id}
                    className="flex-1"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloadingId === selectedMemory.id ? 'Downloading…' : 'Download'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setIsRenaming(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget(selectedMemory)}
                    aria-label="Delete file"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        fileName={deleteTarget?.file_name ?? deleteTarget?.title ?? ''}
        isDeleting={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </motion.div>
  );
}
