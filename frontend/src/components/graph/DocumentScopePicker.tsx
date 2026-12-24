import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, FileText, Search } from 'lucide-react';
import type { MemoryRow } from '../../types/database';
import { getFileFormatLabel } from '../../utils/fileValidation';
import { cn } from '../../utils/helpers';

interface DocumentScopePickerProps {
  documents: MemoryRow[];
  selectedId: string | null;
  onSelect: (memoryId: string) => void;
  isLoading?: boolean;
}

export function DocumentScopePicker({
  documents,
  selectedId,
  onSelect,
  isLoading = false,
}: DocumentScopePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedId) ?? null,
    [documents, selectedId],
  );

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        (doc.file_name ?? '').toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q),
    );
  }, [documents, query]);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (isLoading) {
    return (
      <div className="inline-flex h-8.5 items-center rounded-md border border-[#EAE9E3] bg-white px-3 text-xs text-[#8C9088]">
        Loading indexed documents…
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="inline-flex h-8.5 items-center rounded-md border border-[#EAE9E3] bg-[#F3F2EE] px-3 text-xs text-[#666B63]">
        No indexed documents available yet
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-80">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8.5 w-full items-center justify-between gap-2 rounded-md border border-[#EAE9E3] bg-white px-3 text-left text-xs text-[#252923] transition hover:border-[#879B83] focus:border-[#879B83] focus:outline-none cursor-pointer"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="flex items-center gap-2 min-w-0">
          <FileText className="h-3.5 w-3.5 shrink-0 text-[#647660]" />
          <span className="truncate font-medium">
            {selectedDoc ? selectedDoc.file_name ?? selectedDoc.title : 'Select a document…'}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[#8C9088] transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-1.5 w-full overflow-hidden rounded-lg border border-[#EAE9E3] bg-white shadow-lg">
          <div className="border-b border-[#EAE9E3] bg-[#FAF9F6] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C9088]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search indexed files…"
                className="h-7.5 w-full rounded border border-[#EAE9E3] bg-white pl-8 pr-2.5 text-xs text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none"
              />
            </div>
          </div>

          <ul role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filteredDocs.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[#8C9088]">
                No matching indexed documents.
              </li>
            ) : (
              filteredDocs.map((doc) => {
                const isSelected = doc.id === selectedId;
                const formatLabel = getFileFormatLabel(doc.file_name, doc.file_type);
                return (
                  <li key={doc.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(doc.id);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition cursor-pointer',
                        isSelected ? 'bg-[#EEF1EC] text-[#252923]' : 'hover:bg-[#FAF9F6] text-[#252923]',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {doc.file_name ?? doc.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#8C9088]">
                          {formatLabel} · {doc.processing_status ?? 'completed'}
                        </p>
                      </div>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#4E614B]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
