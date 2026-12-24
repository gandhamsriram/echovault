import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { mockMemories } from '../../data/mockData';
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

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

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
    const q = query.trim().toLowerCase();
    if (!q) return mockMemories.slice(0, 4);
    return mockMemories.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [query]);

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
            className="fixed inset-0 bg-[#172033]/25 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl shadow-slate-900/10"
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
          >
            <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3">
              <Search className="h-4.5 w-4.5 text-[#64748B]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search memories, tags, or jump to a page…"
                className="w-full bg-transparent text-sm text-[#172033] placeholder-[#94A3B8] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {filteredPages.length > 0 && (
                <div className="mb-2">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Navigation
                  </p>
                  {filteredPages.map((page) => {
                    const Icon = page.icon;
                    return (
                      <button
                        key={page.path}
                        type="button"
                        onClick={() => go(page.path)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm text-[#172033] transition hover:bg-[#EEF2FF] hover:text-[#4F46E5] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-[#64748B]" />
                          {page.label}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 opacity-50" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Memories
                </p>
                {filteredMemories.length === 0 ? (
                  <p className="px-2.5 py-4 text-center text-xs text-[#64748B]">
                    No memories match &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  filteredMemories.map((mem) => (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => go('/vault')}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <FileTypeIcon type={mem.type} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#172033]">{mem.title}</p>
                        <p className="truncate text-xs text-[#64748B]">{mem.tags.join(' • ')}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#64748B]">
              <span>Press Esc to close</span>
              <span>EchoVault Quick Jump</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
