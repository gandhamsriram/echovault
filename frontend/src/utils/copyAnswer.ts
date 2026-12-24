/**
 * Utilities for copying EchoVault AI answers cleanly without inline citation
 * markers (e.g. [1], [1, 2, 4, 5]) or source metadata while preserving
 * readable formatting for both plain-text editors (Notepad) and rich-text
 * editors (Google Docs, Word).
 */

const CODE_SPLIT_RE = /(```[\s\S]*?```|`[^`\n]+`)/g;

// Matches single or grouped citation brackets like [1], [2, 3], [1, 2, 4, 5], [1-3], [1–3]
// when NOT followed by "(" (which would be a real Markdown link label).
const CITATION_BRACKET_RE = /\s*\[\s*\d{1,3}(?:\s*[,;–-]\s*\d{1,3})*\s*\](?!\()/g;

// Matches trailing source list lines like "[1] Internship Project PPT.pptx – Slide 13"
const SOURCE_LINE_RE =
  /^\s*\[\d{1,3}\]\s+.+\.(?:pdf|docx?|pptx?|xlsx?|csv|txt|md|odt|ods|odp|rtf|epub|html?|png|jpe?g|webp)\b.*$/i;

/**
 * Removes inline citation markers and trailing source-reference lines from
 * Markdown text without touching code blocks, inline code, or real links.
 */
export function stripInlineCitations(markdown: string): string {
  const segments = markdown.split(CODE_SPLIT_RE);
  const cleaned = segments
    .map((segment, idx) => {
      // Odd segments are fenced code blocks or inline code — leave untouched
      if (idx % 2 === 1) return segment;

      return segment
        .split('\n')
        .filter((line) => !SOURCE_LINE_RE.test(line))
        .map((line) =>
          line
            .replace(CITATION_BRACKET_RE, '')
            .replace(/[ \t]+([.,;:!?])/g, '$1')
            .replace(/[ \t]{2,}/g, (spaces, offset: number, full: string) => {
              // Preserve leading indentation for nested lists
              return offset === 0 || full.slice(0, offset).trim() === '' ? spaces : ' ';
            }),
        )
        .join('\n');
    })
    .join('');

  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Converts cleaned Markdown into readable WhatsApp-/Slack-/plain-text-compatible
 * formatting: *bold* headings & labels, _italic_, ~strikethrough~, `inline code`,
 * ```code blocks```, • bullets, numbered lists, and clean table rows.
 * Rich-text editors (Word, Google Docs, Gmail, Notion) use the text/html payload.
 */
export function markdownToPlainText(markdown: string): string {
  const lines = markdown.split('\n');
  const out: string[] = [];
  let inCodeBlock = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      out.push('```');
      continue;
    }

    if (inCodeBlock) {
      out.push(rawLine);
      continue;
    }

    // Horizontal rules
    if (/^[-*_]{3,}$/.test(trimmed)) {
      out.push('');
      continue;
    }

    // Markdown table separator rows (| --- | --- |)
    if (/^\|?[\s:|-]+\|[\s:|-]*$/.test(trimmed) && trimmed.includes('-')) {
      continue;
    }

    // Markdown table data rows
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((cell) => formatInlineForPlainText(cell.trim()));
      out.push(cells.join(' | '));
      continue;
    }

    // Headings -> *Heading* (renders bold in WhatsApp/Slack while staying readable everywhere)
    const headingMatch = /^#{1,6}\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      const headingText = formatInlineForPlainText(headingMatch[1].trim()).replace(/^\*|\*$/g, '');
      out.push(`*${headingText}*`);
      out.push('');
      continue;
    }

    // Bullet lists (preserve nesting indentation)
    const bulletMatch = /^(\s*)[*+-]\s+(.*)$/.exec(rawLine);
    if (bulletMatch) {
      const indentLevel = Math.floor(bulletMatch[1].length / 2);
      const indent = '  '.repeat(indentLevel);
      out.push(`${indent}• ${formatInlineForPlainText(bulletMatch[2].trim())}`);
      continue;
    }

    // Numbered lists (preserve nesting indentation)
    const orderedMatch = /^(\s*)(\d+)\.\s+(.*)$/.exec(rawLine);
    if (orderedMatch) {
      const indentLevel = Math.floor(orderedMatch[1].length / 2);
      const indent = '  '.repeat(indentLevel);
      out.push(`${indent}${orderedMatch[2]}. ${formatInlineForPlainText(orderedMatch[3].trim())}`);
      continue;
    }

    // Blockquotes
    const quoteMatch = /^>\s?(.*)$/.exec(trimmed);
    if (quoteMatch) {
      out.push(`> ${formatInlineForPlainText(quoteMatch[1])}`);
      continue;
    }

    out.push(formatInlineForPlainText(rawLine));
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatInlineForPlainText(text: string): string {
  const segments = text.split(/(`[^`\n]+`)/g);
  return segments
    .map((segment, idx) => {
      // Preserve inline code backticks verbatim (WhatsApp/Slack/ChatGPT render them as monospace)
      if (idx % 2 === 1) {
        return segment;
      }

      // Use temporary sentinel tokens so **bold** -> *bold* is not later turned into _bold_
      return segment
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) =>
          label.trim() === url.trim() ? url : `${label} (${url})`,
        )
        .replace(/\*\*([^*]+)\*\*/g, (_m, inner: string) => {
          const clean = inner.trim();
          return clean ? `\u0001${clean}\u0001` : '';
        })
        .replace(/__([^_]+)__/g, (_m, inner: string) => {
          const clean = inner.trim();
          return clean ? `\u0001${clean}\u0001` : '';
        })
        .replace(/\*([^*\n]+)\*/g, (_m, inner: string) => {
          const clean = inner.trim();
          return clean ? `_${clean}_` : '';
        })
        .replace(/~~([^~]+)~~/g, (_m, inner: string) => {
          const clean = inner.trim();
          return clean ? `~${clean}~` : '';
        })
        // Remove any stray unmatched asterisks so WhatsApp never shows extra stars
        .replace(/\*/g, '')
        // Ensure a space after closing bold marker before a word character (required by WhatsApp)
        .replace(/\u0001([^\u0001]+)\u0001(?=[A-Za-z0-9])/g, '*$1* ')
        .replace(/\u0001/g, '*');
    })
    .join('');
}

const INLINE_STYLES: Record<string, string> = {
  H1: 'font-family:Arial,sans-serif;font-size:18pt;font-weight:bold;color:#1d211b;margin:14pt 0 6pt;line-height:1.25;',
  H2: 'font-family:Arial,sans-serif;font-size:14pt;font-weight:bold;color:#1d211b;margin:12pt 0 5pt;line-height:1.3;',
  H3: 'font-family:Arial,sans-serif;font-size:12pt;font-weight:bold;color:#1d211b;margin:10pt 0 4pt;line-height:1.35;',
  H4: 'font-family:Arial,sans-serif;font-size:11pt;font-weight:bold;color:#1d211b;margin:8pt 0 3pt;',
  H5: 'font-family:Arial,sans-serif;font-size:10.5pt;font-weight:bold;color:#1d211b;margin:6pt 0 2pt;',
  H6: 'font-family:Arial,sans-serif;font-size:10pt;font-weight:bold;color:#1d211b;margin:6pt 0 2pt;',
  P: 'font-family:Arial,sans-serif;font-size:11pt;color:#252923;margin:0 0 8pt;line-height:1.45;',
  STRONG: 'font-weight:bold;',
  B: 'font-weight:bold;',
  EM: 'font-style:italic;',
  I: 'font-style:italic;',
  UL: 'font-family:Arial,sans-serif;font-size:11pt;margin:4pt 0 8pt 18pt;padding-left:4pt;list-style-type:disc;',
  OL: 'font-family:Arial,sans-serif;font-size:11pt;margin:4pt 0 8pt 18pt;padding-left:4pt;list-style-type:decimal;',
  LI: 'font-family:Arial,sans-serif;font-size:11pt;color:#252923;margin:0 0 4pt;line-height:1.45;',
  BLOCKQUOTE:
    'border-left:3pt solid #879b83;padding:4pt 0 4pt 10pt;margin:6pt 0 8pt 0;color:#4e534b;background-color:#f6f5f1;',
  HR: 'border:none;border-top:1px solid #d1d5db;margin:10pt 0;',
  TABLE: 'border-collapse:collapse;width:100%;margin:8pt 0;font-family:Arial,sans-serif;font-size:10.5pt;',
  TH: 'border:1px solid #d1d5db;background-color:#f3f2ee;padding:6pt 8pt;font-weight:bold;text-align:left;color:#1d211b;',
  TD: 'border:1px solid #d1d5db;padding:6pt 8pt;text-align:left;color:#252923;',
  PRE: 'background-color:#f6f5f1;border:1px solid #e5e7eb;padding:8pt;margin:6pt 0 8pt;font-family:Consolas,Courier New,monospace;font-size:9.5pt;white-space:pre-wrap;color:#1d211b;',
  CODE: 'font-family:Consolas,Courier New,monospace;font-size:9.5pt;background-color:#f3f2ee;padding:1pt 3pt;color:#1d211b;',
  A: 'color:#4e614b;text-decoration:underline;',
};

const ALLOWED_TAGS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'P', 'BR', 'HR',
  'STRONG', 'B', 'EM', 'I', 'DEL', 'S',
  'UL', 'OL', 'LI',
  'BLOCKQUOTE',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
  'PRE', 'CODE',
  'A', 'DIV', 'SPAN',
]);

/**
 * Removes Tailwind classes/data attributes, enforces semantic tags with
 * Word/Google-Docs-compatible inline styles, strips inline citation badges
 * and grouped citation brackets, and wraps the output in a clean CF_HTML
 * document fragment.
 */
export function buildCleanRichHtml(element: HTMLElement): string {
  const clone = element.cloneNode(true) as HTMLElement;

  // Remove linked single citation badges ([1], [2], ...)
  clone.querySelectorAll('a[data-echovault-citation="true"]').forEach((node) => node.remove());

  // Walk text nodes outside <code> / <pre> and remove grouped citations like [1, 2, 4, 5]
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (parent && !parent.closest('code, pre')) {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }

  for (const node of textNodes) {
    const original = node.nodeValue ?? '';
    const cleaned = original
      .replace(CITATION_BRACKET_RE, '')
      .replace(/[ \t]+([.,;:!?])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ');
    if (cleaned !== original) {
      node.nodeValue = cleaned;
    }
  }

  // Strip unsafe/Tailwind attributes and apply semantic inline styles that Word & Google Docs preserve
  // Process bottom-up so inner elements are styled before decorative wrappers are unwrapped
  const allElements = Array.from(clone.querySelectorAll('*')).reverse();
  for (const el of allElements) {
    if (!ALLOWED_TAGS.has(el.tagName)) {
      el.replaceWith(...Array.from(el.childNodes));
      continue;
    }

    const rawHref = el.tagName === 'A' ? el.getAttribute('href') : null;
    for (const attr of Array.from(el.attributes)) {
      el.removeAttribute(attr.name);
    }

    if (el.tagName === 'A') {
      if (rawHref && (rawHref.startsWith('https://') || rawHref.startsWith('http://'))) {
        el.setAttribute('href', rawHref);
        el.setAttribute('style', INLINE_STYLES.A);
      } else {
        el.replaceWith(...Array.from(el.childNodes));
      }
      continue;
    }

    if (el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE') {
      el.setAttribute('style', 'font-family:Consolas,Courier New,monospace;font-size:9.5pt;background:transparent;padding:0;');
      continue;
    }

    // Unwrap decorative wrapper divs (like table scroll containers) that aren't needed in Word/Docs
    if (el.tagName === 'DIV' || el.tagName === 'SPAN') {
      if (el.childNodes.length > 0) {
        el.replaceWith(...Array.from(el.childNodes));
      } else {
        el.remove();
      }
      continue;
    }

    const style = INLINE_STYLES[el.tagName];
    if (style) {
      el.setAttribute('style', style);
    }
  }

  const fragment = clone.innerHTML.trim();
  return [
    '<!DOCTYPE html>',
    '<html><head><meta charset="utf-8"></head>',
    '<body style="font-family:Arial,sans-serif;font-size:11pt;color:#252923;">',
    '<!--StartFragment-->',
    fragment,
    '<!--EndFragment-->',
    '</body></html>',
  ].join('');
}

/**
 * Copies the cleaned answer to the clipboard with both rich HTML (for Word /
 * Google Docs) and clean plain text (for Notepad) when supported.
 */
export async function copyAnswerToClipboard(
  rawMarkdown: string,
  renderedElement?: HTMLElement | null,
): Promise<string> {
  const strippedMarkdown = stripInlineCitations(rawMarkdown);
  const plainText = markdownToPlainText(strippedMarkdown);

  if (
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    renderedElement
  ) {
    try {
      const cleanHtml = buildCleanRichHtml(renderedElement);
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([cleanHtml], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
        }),
      ]);
      return plainText;
    } catch {
      // Fall through to plain-text writeText fallback
    }
  }

  // Fallback for environments where ClipboardItem is blocked/unsupported
  if (typeof document !== 'undefined' && renderedElement && typeof window.getSelection === 'function') {
    try {
      const html = buildCleanRichHtml(renderedElement);
      const onCopy = (e: ClipboardEvent) => {
        if (!e.clipboardData) return;
        e.clipboardData.setData('text/html', html);
        e.clipboardData.setData('text/plain', plainText);
        e.preventDefault();
      };
      document.addEventListener('copy', onCopy, { once: true });
      const ok = document.execCommand('copy');
      document.removeEventListener('copy', onCopy);
      if (ok) return plainText;
    } catch {
      // Fall through to navigator.clipboard.writeText
    }
  }

  await navigator.clipboard.writeText(plainText);
  return plainText;
}
