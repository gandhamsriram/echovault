import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '../../utils/helpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  blob: Blob;
  title: string;
  label?: 'Page' | 'Slide';
  initialPage?: number | null;
  fullViewUrl?: string | null;
  footerText?: string;
  heightClassName?: string;
  /** When true, stacks all pages vertically for smooth top-to-bottom scrolling (PDF/DOCX/XLSX). */
  continuous?: boolean;
}

interface ContinuousPageProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  title: string;
  label: 'Page' | 'Slide';
  scale: number;
  containerWidth: number;
  isCited: boolean;
}

function ContinuousPdfPage({
  pdfDoc,
  pageNumber,
  title,
  label,
  scale,
  containerWidth,
  isCited,
}: ContinuousPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const render = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (!active || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitWidth = Math.max(containerWidth - 24, 240);
        const fitScale = fitWidth / baseViewport.width;
        const finalScale = Math.max(0.35, Math.min(fitScale * scale, 3));
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: finalScale * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (active && !(err instanceof Error && err.name === 'RenderingCancelledException')) {
          // Leave canvas blank rather than tearing down the whole document
        }
      }
    };

    void render();

    return () => {
      active = false;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore already cancelled tasks
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, containerWidth]);

  return (
    <div
      data-page-number={pageNumber}
      className={cn(
        'relative flex flex-col items-center rounded-[2px] bg-white shadow-sm',
        isCited && 'ring-2 ring-[#879B83]/70',
      )}
    >
      {isCited && (
        <span className="absolute right-2 top-2 z-10 rounded border border-[#D4DDD1] bg-[#EEF1EC]/95 px-2 py-0.5 text-[10px] font-medium text-[#4E614B]">
          Cited {label} {pageNumber}
        </span>
      )}
      <canvas ref={canvasRef} aria-label={`${title} — ${label} ${pageNumber}`} className="block max-w-full" />
    </div>
  );
}

export function PdfCanvasViewer({
  blob,
  title,
  label = 'Page',
  initialPage = null,
  fullViewUrl = null,
  footerText,
  heightClassName = 'h-[420px]',
  continuous = false,
}: PdfCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.0);
  const [containerWidth, setContainerWidth] = useState(460);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const citedPage =
    initialPage && Number.isFinite(initialPage) && initialPage >= 1
      ? Math.floor(initialPage)
      : null;

  // Track container width so pages always fit neatly without horizontal scrollbars
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadingDoc]);

  // Load PDF document once per blob and jump immediately to the cited page/slide
  useEffect(() => {
    let active = true;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    setLoadingDoc(true);
    setError(null);
    setPdfDoc(null);
    setNumPages(0);

    const load = async () => {
      try {
        const buffer = await blob.arrayBuffer();
        const task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadingTask = task;
        const doc = await task.promise;
        if (!active) {
          void task.destroy();
          return;
        }
        const target = citedPage ? Math.min(citedPage, doc.numPages) : 1;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(target);
        setPageInput(String(target));
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : `Unable to load ${label.toLowerCase()} preview.`,
          );
        }
      } finally {
        if (active) setLoadingDoc(false);
      }
    };

    void load();

    return () => {
      active = false;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [blob, citedPage, label]);

  // Scroll to cited page in continuous mode once pages are mounted
  useEffect(() => {
    if (!continuous || !pdfDoc || numPages < 1) return;
    if (!citedPage) return;
    const clamped = Math.min(citedPage, numPages);
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    const timer = window.setTimeout(() => {
      const targetEl = containerRef.current?.querySelector(`[data-page-number="${clamped}"]`);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [continuous, pdfDoc, numPages, citedPage]);

  // Single-page mode: update page immediately if citation page prop changes
  useEffect(() => {
    if (continuous || !pdfDoc || !citedPage || numPages < 1) return;
    const clamped = Math.min(citedPage, numPages);
    setCurrentPage(clamped);
    setPageInput(String(clamped));
  }, [continuous, citedPage, pdfDoc, numPages]);

  // Single-page / slide canvas rendering (PPT/PPTX behavior preserved verbatim)
  useEffect(() => {
    if (continuous || !pdfDoc || !canvasRef.current || numPages < 1) return;
    let active = true;
    let renderTask: pdfjsLib.RenderTask | null = null;

    setRenderingPage(true);

    const render = async () => {
      try {
        const page = await pdfDoc.getPage(currentPage);
        if (!active || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitWidth = Math.max(containerWidth - 24, 240);
        const fitScale = fitWidth / baseViewport.width;
        const finalScale = Math.max(0.4, Math.min(fitScale * scale, 3));
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: finalScale * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (active && !(err instanceof Error && err.name === 'RenderingCancelledException')) {
          setError(
            err instanceof Error
              ? err.message
              : `Failed to render ${label.toLowerCase()} ${currentPage}.`,
          );
        }
      } finally {
        if (active) setRenderingPage(false);
      }
    };

    void render();

    return () => {
      active = false;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore already cancelled tasks
        }
      }
    };
  }, [continuous, pdfDoc, currentPage, numPages, scale, containerWidth, label]);

  const goToPage = (next: number) => {
    if (numPages < 1) return;
    const clamped = Math.max(1, Math.min(next, numPages));
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    if (continuous) {
      const targetEl = containerRef.current?.querySelector(`[data-page-number="${clamped}"]`);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  if (loadingDoc) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 bg-[#FAF9F6] text-xs text-[#666B63]">
        <Loader2 className="h-4.5 w-4.5 animate-spin text-[#879B83]" />
        <span>
          Loading {label.toLowerCase()} preview
          {citedPage ? ` (jumping to ${label} ${citedPage})` : ''}…
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
        <AlertCircle className="mb-1.5 h-4 w-4" />
        {error}
      </div>
    );
  }

  const clampedCited = citedPage && numPages > 0 ? Math.min(citedPage, numPages) : null;
  const isOnCitedPage = clampedCited !== null && currentPage === clampedCited;

  return (
    <div className="flex flex-col bg-[#FAF9F6]">
      {/* Exact Page / Slide Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE9E3] bg-[#F3F2EE]/70 px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#EAE9E3] bg-white text-[#252923] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
            aria-label={`Previous ${label.toLowerCase()}`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <form onSubmit={handleJumpSubmit} className="inline-flex items-center gap-1">
            <span className="text-[#666B63]">{label}</span>
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={handleJumpSubmit}
              aria-label={`Jump to ${label.toLowerCase()} number`}
              className={cn(
                'h-6 w-10 rounded border bg-white text-center text-[11px] font-medium tabular-nums focus:border-[#879B83] focus:outline-none',
                isOnCitedPage
                  ? 'border-[#879B83] text-[#4E614B] bg-[#EEF1EC]'
                  : 'border-[#EAE9E3] text-[#252923]',
              )}
            />
            <span className="text-[#8C9088] tabular-nums">/ {numPages}</span>
          </form>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= numPages}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#EAE9E3] bg-white text-[#252923] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
            aria-label={`Next ${label.toLowerCase()}`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          {clampedCited !== null &&
            (isOnCitedPage ? (
              <span className="ml-1 rounded border border-[#D4DDD1] bg-[#EEF1EC] px-2 py-0.5 text-[10px] font-medium text-[#4E614B]">
                Cited {label} {clampedCited}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => goToPage(clampedCited)}
                className="ml-1 rounded border border-[#D4DDD1] bg-white px-2 py-0.5 text-[10px] font-medium text-[#4E614B] hover:bg-[#EEF1EC] cursor-pointer"
              >
                Go to cited {label.toLowerCase()} {clampedCited}
              </button>
            ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#EAE9E3] bg-white text-[#666B63] hover:bg-[#F3F2EE] cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#EAE9E3] bg-white text-[#666B63] hover:bg-[#F3F2EE] cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Rendered Canvas(es) */}
      <div
        ref={containerRef}
        className={cn(
          'relative overflow-y-auto bg-[#EAE9E3]/40 p-3',
          scale > 1.01 ? 'overflow-x-auto' : 'overflow-x-hidden',
          continuous ? 'flex flex-col items-center gap-3' : 'flex items-start justify-center',
          heightClassName,
        )}
      >
        {continuous && pdfDoc ? (
          Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
            <ContinuousPdfPage
              key={pageNum}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              title={title}
              label={label}
              scale={scale}
              containerWidth={containerWidth}
              isCited={clampedCited === pageNum}
            />
          ))
        ) : (
          <>
            {renderingPage && (
              <div className="absolute right-3 top-3 rounded bg-white/90 p-1.5 shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#879B83]" />
              </div>
            )}
            <canvas
              ref={canvasRef}
              aria-label={`${title} — ${label} ${currentPage}`}
              className={cn(
                'block max-w-full rounded-[2px] bg-white shadow-sm',
                isOnCitedPage && 'ring-2 ring-[#879B83]/70',
              )}
            />
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#EAE9E3] bg-[#F3F2EE]/50 px-3 py-2 text-[11px] text-[#666B63]">
        <span>{footerText ?? `${label} ${currentPage} of ${numPages}`}</span>
        {fullViewUrl && (
          <a
            href={`${fullViewUrl}#page=${currentPage}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#647660] hover:underline"
          >
            Open full view
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
