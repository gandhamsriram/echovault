import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { RagCitation } from '../../types/database';
import { buildVaultCitationUrl } from '../../utils/helpers';

interface MarkdownAnswerProps {
  content: string;
  citations?: RagCitation[];
  onHoverCitation?: (key: string) => void;
}

const CITE_HASH_PREFIX = '#echovault-cite-';

/**
 * Safely transforms inline numeric citation markers like [1] or [2] into
 * internal hash links while skipping fenced code blocks and inline code spans.
 * Only markers that match an actual citation returned by the backend are linked.
 */
function linkifyInlineCitations(markdown: string, validIndices: Set<number>): string {
  if (validIndices.size === 0) return markdown;

  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((segment, idx) => {
      // Odd segments are code blocks or inline code — leave untouched
      if (idx % 2 === 1) return segment;
      return segment.replace(/\[(\d{1,2})\](?!\()/g, (full, numStr: string) => {
        const num = Number.parseInt(numStr, 10);
        if (!validIndices.has(num)) return full;
        return `[${num}](${CITE_HASH_PREFIX}${num})`;
      });
    })
    .join('');
}

export function MarkdownAnswer({
  content,
  citations = [],
  onHoverCitation,
}: MarkdownAnswerProps) {
  const citationMap = useMemo(() => {
    const map = new Map<number, RagCitation>();
    for (const cit of citations) {
      if (!map.has(cit.index)) map.set(cit.index, cit);
    }
    return map;
  }, [citations]);

  const processedContent = useMemo(() => {
    const validIndices = new Set<number>(citationMap.keys());
    return linkifyInlineCitations(content, validIndices);
  }, [content, citationMap]);

  return (
    <div className="text-[14px] leading-[1.7] text-[#252923] font-sans break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 text-[18px] font-semibold leading-snug text-[#252923] first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-1.5 text-[16px] font-semibold leading-snug text-[#252923] first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3.5 mb-1 text-[14.5px] font-semibold leading-snug text-[#252923] first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-2.5 leading-[1.7] text-[#252923] last:mb-0">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-[#1D211B]">{children}</strong>
          ),
          em: ({ children }) => <em className="italic text-[#3A3F37]">{children}</em>,
          ul: ({ children }) => (
            <ul className="my-2.5 ml-5 list-disc space-y-1.5 marker:text-[#879B83]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2.5 ml-5 list-decimal space-y-1.5 marker:font-medium marker:text-[#647660]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.65] pl-0.5">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 border-l-2 border-[#879B83] bg-[#F6F5F1] px-3 py-2 text-[13px] text-[#4E534B] rounded-r">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-[#EAE9E3]" />,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-md border border-[#EAE9E3]">
              <table className="w-full border-collapse text-left text-[13px]">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-[#F3F2EE] text-[#252923]">{children}</thead>,
          th: ({ children }) => (
            <th className="border-b border-[#EAE9E3] px-3 py-2 font-semibold">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[#EAE9E3] px-3 py-2 text-[#4E534B] last:border-b-0">
              {children}
            </td>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className) || String(children).includes('\n');
            if (isBlock) {
              return (
                <code
                  className="block font-mono text-[12.5px] leading-relaxed text-[#252923]"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[12.5px] text-[#2E382C] border border-[#EAE9E3]"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-3 overflow-x-auto rounded-md border border-[#EAE9E3] bg-[#F6F5F1] p-3.5 text-[12.5px]">
              {children}
            </pre>
          ),
          a: ({ href, children }) => {
            if (href && href.startsWith(CITE_HASH_PREFIX)) {
              const num = Number.parseInt(href.slice(CITE_HASH_PREFIX.length), 10);
              const cit = citationMap.get(num);
              if (cit) {
                const key = `${cit.chunk_id}-${cit.index}`;
                const title = cit.location_ref
                  ? `${cit.file_name} · ${cit.location_ref}`
                  : cit.file_name;
                return (
                  <Link
                    to={buildVaultCitationUrl(cit.memory_id, cit.location_ref)}
                    title={title}
                    data-echovault-citation="true"
                    onMouseEnter={() => onHoverCitation?.(key)}
                    className="mx-0.5 inline-flex items-center rounded border border-[#D4DDD1] bg-[#EEF1EC] px-1.5 py-px align-baseline text-[11px] font-semibold leading-none text-[#4E614B] no-underline transition hover:border-[#879B83] hover:bg-[#E1E8DE]"
                  >
                    [{num}]
                  </Link>
                );
              }
            }

            if (href && (href.startsWith('https://') || href.startsWith('http://'))) {
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#566A52] underline decoration-[#879B83]/60 underline-offset-2 hover:text-[#3D4E3A]"
                >
                  {children}
                </a>
              );
            }

            return <span>{children}</span>;
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}
