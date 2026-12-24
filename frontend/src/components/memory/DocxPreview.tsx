import { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import { AlertCircle, Loader2 } from 'lucide-react';

interface DocxPreviewProps {
  blob: Blob;
}

export function DocxPreview({ blob }: DocxPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const container = containerRef.current;
    if (!container) return;

    setRendering(true);
    setError(null);
    container.innerHTML = '';

    blob
      .arrayBuffer()
      .then((buffer) => {
        if (!active || !containerRef.current) return;
        return renderAsync(buffer, containerRef.current, undefined, {
          className: 'docx-ev',
          inWrapper: true,
          ignoreWidth: true,
          ignoreHeight: true,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          useBase64URL: true,
        });
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to render DOCX document.');
        }
      })
      .finally(() => {
        if (active) setRendering(false);
      });

    return () => {
      active = false;
    };
  }, [blob]);

  if (error) {
    return (
      <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
        <AlertCircle className="mb-1.5 h-4 w-4" />
        {error}
      </div>
    );
  }

  return (
    <div className="relative max-h-[460px] overflow-y-auto overflow-x-hidden bg-[#FAF9F6] p-2">
      {rendering && (
        <div className="flex h-44 items-center justify-center gap-2 text-xs text-[#666B63]">
          <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
          Rendering document…
        </div>
      )}
      <div
        ref={containerRef}
        className="docx-preview-root text-[#252923] [&_section]:!m-0 [&_section]:!mb-3 [&_section]:!w-full [&_section]:!min-h-0 [&_section]:!p-5 [&_section]:!shadow-none [&_section]:rounded [&_section]:border [&_section]:border-[#EAE9E3] [&_section]:bg-white"
      />
    </div>
  );
}
