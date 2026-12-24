import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Presentation,
} from 'lucide-react';
import { fetchMemoryPreviewPdfBlob } from '../../services/memoryService';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface SlideData {
  number: number;
  title: string;
  paragraphs: string[];
}

interface PptxPreviewProps {
  memoryId: string;
  title: string;
  fallbackBlob: Blob | null;
  initialSlide?: number | null;
}

function extractSlideTexts(xmlText: string): { title: string; paragraphs: string[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return { title: '', paragraphs: [] };
  }

  const paragraphNodes = Array.from(doc.getElementsByTagName('a:p'));
  const lines: string[] = [];

  for (const p of paragraphNodes) {
    const tNodes = Array.from(p.getElementsByTagName('a:t'));
    const text = tNodes
      .map((node) => node.textContent ?? '')
      .join('')
      .trim();
    if (text) lines.push(text);
  }

  return {
    title: lines[0] ?? '',
    paragraphs: lines.slice(1),
  };
}

export function PptxPreview({ memoryId, title, fallbackBlob, initialSlide }: PptxPreviewProps) {
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [visualError, setVisualError] = useState<string | null>(null);

  // Text fallback state (only used when LibreOffice PDF conversion fails)
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const safeSlide = initialSlide && initialSlide >= 1 ? Math.floor(initialSlide) : null;

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setVisualError(null);
    setPdfBlob(null);
    setPdfUrl(null);
    setSlides([]);
    setCurrentIndex(0);

    const loadVisualPreview = async () => {
      try {
        const blob = await fetchMemoryPreviewPdfBlob(memoryId);
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlob(blob);
        setPdfUrl(createdUrl);
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error ? err.message : 'Unable to generate full visual slide preview.';
        setVisualError(msg);

        // Fall back to safe slide-text extraction for .pptx if visual conversion is unavailable
        if (fallbackBlob) {
          try {
            const buffer = await fallbackBlob.arrayBuffer();
            const zip = await JSZip.loadAsync(buffer);
            const slideEntries = Object.keys(zip.files)
              .map((path) => {
                const match = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(path);
                return match ? { path, num: Number(match[1]) } : null;
              })
              .filter((item): item is { path: string; num: number } => Boolean(item))
              .sort((a, b) => a.num - b.num);

            const parsed: SlideData[] = [];
            for (const entry of slideEntries) {
              const xml = await zip.files[entry.path].async('string');
              const { title: slideTitle, paragraphs } = extractSlideTexts(xml);
              parsed.push({ number: entry.num, title: slideTitle, paragraphs });
            }
            if (active) {
              setSlides(parsed);
              if (safeSlide && parsed.length > 0) {
                const exactIdx = parsed.findIndex((s) => s.number === safeSlide);
                setCurrentIndex(
                  exactIdx >= 0 ? exactIdx : Math.min(safeSlide - 1, parsed.length - 1),
                );
              }
            }
          } catch {
            // Keep visualError visible
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadVisualPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [memoryId, fallbackBlob, safeSlide]);

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 bg-[#FAF9F6] text-xs text-[#666B63]">
        <Loader2 className="h-4.5 w-4.5 animate-spin text-[#879B83]" />
        <span>Rendering full slide preview…</span>
      </div>
    );
  }

  // Primary: exact PDF.js canvas slide preview (guaranteed slide navigation + full visual fidelity)
  if (pdfBlob) {
    return (
      <PdfCanvasViewer
        blob={pdfBlob}
        title={title}
        label="Slide"
        initialPage={safeSlide}
        fullViewUrl={pdfUrl}
        footerText="Full visual preview (slides, images, charts & shapes)"
        heightClassName="h-[380px]"
      />
    );
  }

  // Graceful fallback to text-only slides if conversion failed
  const activeSlide = slides[currentIndex];
  if (activeSlide) {
    return (
      <div className="flex flex-col bg-[#FAF9F6]">
        {visualError && (
          <div className="flex items-center gap-2 border-b border-[#E6D1CE] bg-[#F8F0EF] px-3 py-2 text-[11px] text-[#9B3D3D]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Visual preview unavailable ({visualError}). Showing extracted text instead.
            </span>
          </div>
        )}
        <div className="p-4">
          <div className="flex min-h-[200px] flex-col justify-between rounded-md border border-[#EAE9E3] bg-white p-5">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE9E3] pb-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#647660]">
                  <Presentation className="h-3.5 w-3.5" />
                  Slide {activeSlide.number}
                </span>
                <span className="text-[11px] text-[#8C9088] tabular-nums">
                  {currentIndex + 1} / {slides.length}
                </span>
              </div>
              <div className="mt-4 space-y-2">
                {activeSlide.title && (
                  <h4 className="text-[15px] font-semibold text-[#252923]">{activeSlide.title}</h4>
                )}
                {activeSlide.paragraphs.length > 0 && (
                  <ul className="space-y-1.5 text-[13px] text-[#666B63]">
                    {activeSlide.paragraphs.map((line, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#879B83]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-[#EAE9E3] bg-[#F3F2EE]/50 px-4 py-2">
          <button
            type="button"
            onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
            disabled={currentIndex === 0}
            className="inline-flex items-center gap-1 rounded-md border border-[#EAE9E3] bg-white px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="text-[11px] text-[#8C9088]">Text fallback</span>
          <button
            type="button"
            onClick={() => setCurrentIndex((p) => Math.min(slides.length - 1, p + 1))}
            disabled={currentIndex >= slides.length - 1}
            className="inline-flex items-center gap-1 rounded-md border border-[#EAE9E3] bg-white px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F3F2EE] disabled:opacity-40 cursor-pointer"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
      <AlertCircle className="mb-1.5 h-4 w-4" />
      {visualError ?? 'Unable to preview this presentation. Use Download to open it.'}
    </div>
  );
}
