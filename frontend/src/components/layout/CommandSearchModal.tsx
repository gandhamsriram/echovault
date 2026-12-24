import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  MessageSquareText,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { listMemories } from '../../services/memoryService';
import type { MemoryFileType } from '../../types';
import { FileTypeIcon } from '../common/FileTypeIcon';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const navTargets = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Memory Vault', path: '/vault', icon: FolderOpen },
  { label: 'Ask EchoVault', path: '/ask', icon: MessageSquareText },
  { label: 'Knowledge Graph', path: '/graph', icon: GitBranch },
  { label: 'Settings', path: '/settings', icon: Settings },
];

function normalizeFileType(raw: string | null): MemoryFileType {
  if (raw === 'pdf' || raw === 'image' || raw === 'doc' || raw === 'bookmark') return raw;
  return 'doc';
}

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { authUser } = useAuth();

  const memoriesQuery = useQuery({
    queryKey: ['memories', authUser?.id],
    queryFn: listMemories,
    enabled: open && Boolean(authUser?.id),
  });

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navTargets;
    return navTargets.filter((p) => p.label.toLowerCase().includes(q));
  }, [query]);

  const filteredMemories = useMemo(() => {
    const memories = memoriesQuery.data ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return memories.slice(0, 5);
    return memories
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.file_name ?? '').toLowerCase().includes(q) ||
          (m.description ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [memoriesQuery.data, query]);

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#252923]/25 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[#EAE9E3] bg-white shadow-2xl shadow-stone-900/10"
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
          >
            <div className="flex items-center gap-3 border-b border-[#EAE9E3] px-4 py-3">
              <Search className="h-4.5 w-4.5 text-[#666B63]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your files or jump to a page…"
                className="w-full bg-transparent text-sm text-[#252923] placeholder-[#8C9088] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-[#666B63] hover:bg-[#F3F2EE] hover:text-[#252923]"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {filteredPages.length > 0 && (
                <div className="mb-2">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C9088]">
                    Navigation
                  </p>
                  {filteredPages.map((page) => {
                    const Icon = page.icon;
                    return (
                      <button
                        key={page.path}
                        type="button"
                        onClick={() => go(page.path)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm text-[#252923] transition hover:bg-[#EEF3ED] hover:text-[#3F593D] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-[#666B63]" />
                          {page.label}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 opacity-50" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8C9088]">
                  Memories
                </p>
                {memoriesQuery.isLoading ? (
                  <p className="px-2.5 py-4 text-center text-xs text-[#8C9088]">
                    Loading your files…
                  </p>
                ) : filteredMemories.length === 0 ? (
                  <p className="px-2.5 py-4 text-center text-xs text-[#8C9088]">
                    {query.trim()
                      ? `No files match "${query}".`
                      : 'No files uploaded yet.'}
                  </p>
                ) : (
                  filteredMemories.map((mem) => (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => go(`/vault?memory=${encodeURIComponent(mem.id)}`)}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#FAF9F6] cursor-pointer"
                    >
                      <FileTypeIcon type={normalizeFileType(mem.file_type)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#252923]">{mem.title}</p>
                        <p className="font-mono-tech truncate text-xs text-[#8C9088]">
                          {mem.file_name ?? '—'}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#EAE9E3] bg-[#FAF9F6] px-4 py-2 text-[11px] text-[#666B63]">
              <span>Press Esc to close</span>
              <span>EchoVault Quick Jump</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
