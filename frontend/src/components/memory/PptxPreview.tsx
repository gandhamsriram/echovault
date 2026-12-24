import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Presentation,
} from 'lucide-react';
import {
  downloadMemoryBlob,
  fetchMemoryPreviewPdfBlob,
} from '../../services/memoryService';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface SlideData {
  number: number;
  title: string;
  paragraphs: string[];
  notes: string[];
}

interface PptxPreviewProps {
  memoryId: string;
  storagePath: string | null;
  fileName: string | null;
  title: string;
  fallbackBlob: Blob | null;
  initialSlide?: number | null;
}

function extractXmlParagraphs(xmlText: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return [];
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

  return lines;
}

function extractSlideTexts(xmlText: string): { title: string; paragraphs: string[] } {
  const lines = extractXmlParagraphs(xmlText);
  return {
    title: lines[0] ?? '',
    paragraphs: lines.slice(1),
  };
}

function extractSpeakerNotes(xmlText: string): string[] {
  return extractXmlParagraphs(xmlText).filter((line) => !/^\d+$/.test(line.trim()));
}

export function PptxPreview({
  memoryId,
  storagePath,
  fileName,
  title,
  fallbackBlob,
  initialSlide,
}: PptxPreviewProps) {
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  // Text fallback state (used when LibreOffice PDF conversion is unavailable, e.g. on Vercel)
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const safeSlide = initialSlide && initialSlide >= 1 ? Math.floor(initialSlide) : null;
  const lowerName = (fileName ?? '').toLowerCase();
  const isLegacyPpt = lowerName.endsWith('.ppt');

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setVisualError(null);
    setParseError(null);
    setPdfBlob(null);
    setPdfUrl(null);
    setSlides([]);
    setCurrentIndex(0);

    const loadPreview = async () => {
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

        if (isLegacyPpt) {
          return;
        }

        // Download the original .pptx from private Supabase Storage if not already passed
        let sourceBlob = fallbackBlob;
        if (!sourceBlob && storagePath) {
          try {
            sourceBlob = await downloadMemoryBlob(storagePath);
          } catch (dlErr) {
            if (active) {
              setParseError(
                dlErr instanceof Error
                  ? dlErr.message
                  : 'Unable to download presentation from storage.',
              );
            }
            return;
          }
        }

        if (!sourceBlob || !active) return;

        try {
          const buffer = await sourceBlob.arrayBuffer();
          const zip = await JSZip.loadAsync(buffer);
          const slideEntries = Object.keys(zip.files)
            .map((path) => {
              const match = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(path);
              return match ? { path, num: Number(match[1]) } : null;
            })
            .filter((item): item is { path: string; num: number } => Boolean(item))
            .sort((a, b) => a.num - b.num);

          if (slideEntries.length === 0) {
            if (active) {
              setParseError('No readable slides were found inside this presentation.');
            }
            return;
          }

          const parsed: SlideData[] = [];
          for (const entry of slideEntries) {
            const xml = await zip.files[entry.path].async('string');
            const { title: slideTitle, paragraphs } = extractSlideTexts(xml);

            let notes: string[] = [];
            const notesPath = `ppt/notesSlides/notesSlide${entry.num}.xml`;
            const notesFile = zip.files[notesPath];
            if (notesFile) {
              const notesXml = await notesFile.async('string');
              notes = extractSpeakerNotes(notesXml);
            }

            parsed.push({ number: entry.num, title: slideTitle, paragraphs, notes });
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
          if (active) {
            setParseError(
              'Unable to parse this presentation file. It may be corrupt or unsupported — use Download to open it.',
            );
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [memoryId, storagePath, fallbackBlob, safeSlide, isLegacyPpt]);

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 bg-[#FAF9F6] text-xs text-[#666B63]">
        <Loader2 className="h-4.5 w-4.5 animate-spin text-[#879B83]" />
        <span>Rendering slide preview…</span>
      </div>
    );
  }

  // Primary: exact PDF.js canvas slide preview (local LibreOffice conversion)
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

  // Fallback: slide-by-slide text + speaker notes preview for .pptx
  const activeSlide = slides[currentIndex];
  if (activeSlide) {
    return (
      <div className="flex flex-col bg-[#FAF9F6]">
        <div
          className="flex items-center gap-2 border-b border-[#EAE9E3] bg-[#F3F2EE] px-3 py-2 text-[11px] text-[#666B63]"
          title={visualError ?? undefined}
        >
          <Info className="h-3.5 w-3.5 shrink-0 text-[#647660]" />
          <span>
            Full visual slide rendering is unavailable in the current Vercel environment. Showing slide-by-slide text preview.
          </span>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-4">
          <div className="flex min-h-[220px] flex-col justify-between rounded-md border border-[#EAE9E3] bg-white p-5">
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
              <div className="mt-4 space-y-3">
                {activeSlide.title && (
                  <h4 className="text-[15px] font-semibold text-[#252923]">{activeSlide.title}</h4>
                )}
                {activeSlide.paragraphs.length > 0 ? (
                  <ul className="space-y-1.5 text-[13px] text-[#666B63]">
                    {activeSlide.paragraphs.map((line, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#879B83]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  !activeSlide.title && (
                    <p className="text-xs italic text-[#8C9088]">No text found on this slide.</p>
                  )
                )}
                {activeSlide.notes.length > 0 && (
                  <div className="mt-4 rounded border border-[#EAE9E3] bg-[#FAF9F6] p-3">
                    <p className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#647660]">
                      Speaker notes
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#464A43]">
                      {activeSlide.notes.join(' ')}
                    </p>
                  </div>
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
          <span className="text-[11px] text-[#8C9088]">Slide text preview</span>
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

  if (parseError) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-1.5 bg-[#FAF9F6] px-6 text-center text-xs text-[#9B3D3D]">
        <AlertCircle className="mb-1 h-4 w-4" />
        <p className="font-medium">{parseError}</p>
      </div>
    );
  }

  return (
    <div className="flex h-48 flex-col items-center justify-center gap-1.5 bg-[#FAF9F6] px-6 text-center text-xs text-[#666B63]">
      <Presentation className="mb-1 h-5 w-5 text-[#879B83]" />
      <p className="font-medium text-[#252923]">
        Presentation preview is unavailable in the current Vercel environment.
      </p>
      <p className="max-w-md text-[11px] text-[#8C9088]">
        Legacy binary presentations (.ppt) require server-side conversion. Use the Download button above to open the original file.
      </p>
    </div>
  );
}
