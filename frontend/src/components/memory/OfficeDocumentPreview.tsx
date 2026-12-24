import { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, Info, Loader2 } from 'lucide-react';
import { downloadMemoryBlob, fetchMemoryPreviewPdfBlob } from '../../services/memoryService';
import { cn } from '../../utils/helpers';
import { DocxPreview } from './DocxPreview';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface OfficeDocumentPreviewProps {
  memoryId: string;
  storagePath: string | null;
  fileName: string | null;
  title: string;
  initialPage?: number | null;
}

type DocViewMode = 'original' | 'document';

export function OfficeDocumentPreview({
  memoryId,
  storagePath,
  fileName,
  title,
  initialPage,
}: OfficeDocumentPreviewProps) {
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [docxBlob, setDocxBlob] = useState<Blob | null>(null);
  const [viewMode, setViewMode] = useState<DocViewMode>('original');
  const [loading, setLoading] = useState(true);
  const [docxLoading, setDocxLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDocx = (fileName ?? '').toLowerCase().endsWith('.docx');
  const safePage = initialPage && initialPage >= 1 ? Math.floor(initialPage) : null;

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setPdfBlob(null);
    setPdfUrl(null);
    setDocxBlob(null);
    setViewMode('original');

    const load = async () => {
      try {
        // Primary: LibreOffice full-fidelity PDF preview (fonts, margins, headers, footers, tables, page breaks)
        const blob = await fetchMemoryPreviewPdfBlob(memoryId);
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlob(blob);
        setPdfUrl(createdUrl);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Unable to generate full-fidelity preview.',
        );
        // Automatically fall back to client-side docx-preview if LibreOffice preview failed
        if (isDocx && storagePath) {
          try {
            const rawBlob = await downloadMemoryBlob(storagePath);
            if (active) {
              setDocxBlob(rawBlob);
              setViewMode('document');
            }
          } catch {
            // Keep original error message visible
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [memoryId, storagePath, isDocx]);

  // Lazy-load the original .docx blob when switching to Document view
  const handleSelectDocumentView = async () => {
    setViewMode('document');
    if (docxBlob || !isDocx || !storagePath || docxLoading) return;
    setDocxLoading(true);
    try {
      const rawBlob = await downloadMemoryBlob(storagePath);
      setDocxBlob(rawBlob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load original DOCX file.');
    } finally {
      setDocxLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 bg-[#FAF9F6] text-xs text-[#666B63]">
        <Loader2 className="h-4.5 w-4.5 animate-spin text-[#879B83]" />
        <span>Rendering original document layout…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col bg-[#FAF9F6]">
      {/* View Mode Bar for DOCX (mirrors SpreadsheetPreview's Original layout | Data table bar) */}
      {(isDocx || pdfUrl) && (
        <div className="flex items-center justify-between gap-2 border-b border-[#EAE9E3] bg-[#F3F2EE]/50 px-3 py-1.5 text-[11px]">
          {isDocx ? (
            <div className="inline-flex rounded border border-[#EAE9E3] bg-white p-0.5">
              <button
                type="button"
                disabled={!pdfBlob}
                onClick={() => setViewMode('original')}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                  viewMode === 'original' && pdfBlob
                    ? 'bg-[#879B83] text-white'
                    : 'text-[#666B63] hover:text-[#252923]',
                )}
              >
                Original layout
              </button>
              <button
                type="button"
                onClick={() => void handleSelectDocumentView()}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition cursor-pointer',
                  viewMode === 'document'
                    ? 'bg-[#879B83] text-white'
                    : 'text-[#666B63] hover:text-[#252923]',
                )}
              >
                Document view
              </button>
            </div>
          ) : (
            <span className="text-[#666B63]">Original layout</span>
          )}

          {pdfUrl && (
            <a
              href={safePage ? `${pdfUrl}#page=${safePage}` : pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#647660] hover:underline"
            >
              Open full view
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {error && viewMode === 'document' && (
        <div
          className="flex items-center gap-2 border-b border-[#EAE9E3] bg-[#F3F2EE] px-3 py-2 text-[11px] text-[#666B63]"
          title={error}
        >
          <Info className="h-3.5 w-3.5 shrink-0 text-[#647660]" />
          <span>
            Server-side page layout is unavailable in this environment. Showing client-side DOCX preview.
          </span>
        </div>
      )}

      {viewMode === 'original' && pdfBlob ? (
        <PdfCanvasViewer
          blob={pdfBlob}
          title={title}
          label="Page"
          initialPage={safePage}
          fullViewUrl={pdfUrl}
          continuous
          footerText="Original layout preview (fonts, margins, headers, footers & tables)"
          heightClassName="h-[460px]"
        />
      ) : viewMode === 'document' && isDocx ? (
        docxLoading ? (
          <div className="flex h-56 items-center justify-center gap-2 text-xs text-[#666B63]">
            <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
            Loading original DOCX…
          </div>
        ) : docxBlob ? (
          <DocxPreview blob={docxBlob} />
        ) : (
          <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
            <AlertCircle className="mb-1.5 h-4 w-4" />
            {error ?? 'Unable to render this DOCX document. Use Download to open it.'}
          </div>
        )
      ) : (
        <div className="flex h-44 flex-col items-center justify-center px-6 text-center text-xs text-[#666B63]">
          <Info className="mb-1.5 h-4 w-4 text-[#647660]" />
          <p className="font-medium text-[#252923]">
            Visual preview is unavailable for this document format in the Vercel environment.
          </p>
          <p className="mt-1 text-[11px] text-[#8C9088]">
            Use the Download button above to open the original file.
          </p>
        </div>
      )}
    </div>
  );
}
