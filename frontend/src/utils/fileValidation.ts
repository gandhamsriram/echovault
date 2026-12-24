import type { MemoryFileType } from '../types';

export const MEMORY_BUCKET = 'memory-files';
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const EXTENSION_TO_MIME: Record<string, string> = {
  // Existing formats
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  txt: 'text/plain',
  md: 'text/markdown',
  // Documents
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  // Presentations
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  odp: 'application/vnd.oasis.opendocument.presentation',
  // Spreadsheets
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  // E-books
  epub: 'application/epub+zip',
  // Web documents
  html: 'text/html',
  htm: 'text/html',
};

// Map each extension to all acceptable browser/OS MIME variations for safe paired validation.
const EXTENSION_ALLOWED_MIMES: Record<string, Set<string>> = {
  pdf: new Set(['application/pdf']),
  png: new Set(['image/png']),
  jpg: new Set(['image/jpeg']),
  jpeg: new Set(['image/jpeg']),
  webp: new Set(['image/webp']),
  txt: new Set(['text/plain']),
  md: new Set(['text/markdown', 'text/x-markdown', 'text/plain']),
  docx: new Set(['application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  doc: new Set(['application/msword']),
  rtf: new Set(['application/rtf', 'text/rtf', 'application/x-rtf']),
  odt: new Set(['application/vnd.oasis.opendocument.text']),
  pptx: new Set(['application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ppt: new Set(['application/vnd.ms-powerpoint']),
  odp: new Set(['application/vnd.oasis.opendocument.presentation']),
  xlsx: new Set(['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  xls: new Set(['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  csv: new Set(['text/csv', 'application/csv', 'text/x-csv', 'application/vnd.ms-excel', 'text/plain']),
  ods: new Set(['application/vnd.oasis.opendocument.spreadsheet']),
  epub: new Set(['application/epub+zip']),
  html: new Set(['text/html']),
  htm: new Set(['text/html']),
};

export const ALLOWED_EXTENSIONS = Object.keys(EXTENSION_TO_MIME);

export const ACCEPTED_FILE_INPUT = [
  ...ALLOWED_EXTENSIONS.map((ext) => `.${ext}`),
  ...new Set(Object.values(EXTENSION_TO_MIME)),
].join(',');

export interface ValidatedFileInfo {
  extension: string;
  mimeType: string;
  fileType: MemoryFileType;
  sanitizedFileName: string;
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

export function mapExtensionToMemoryType(ext: string): MemoryFileType {
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'image';
  if (['txt', 'md'].includes(ext)) return 'doc';
  return 'pdf';
}

export function getFileFormatLabel(fileName: string | null, fileType: string | null): string {
  const ext = fileName ? getFileExtension(fileName) : '';
  if (ext && ALLOWED_EXTENSIONS.includes(ext)) {
    return ext === 'jpeg' ? 'JPG' : ext === 'htm' ? 'HTML' : ext.toUpperCase();
  }
  if (fileType === 'image') return 'Image';
  if (fileType === 'pdf') return 'Document';
  return 'Note';
}

export type PreviewMode = 'image' | 'pdf' | 'docx' | 'pptx' | 'spreadsheet' | 'text' | 'none';

export function getPreviewMode(fileName: string | null, fileType: string | null): PreviewMode {
  const ext = fileName ? getFileExtension(fileName) : '';
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext) || fileType === 'image') return 'image';
  if (ext === 'pdf') return 'pdf';
  if (['docx', 'doc', 'odt', 'rtf'].includes(ext)) return 'docx';
  if (['pptx', 'ppt', 'odp'].includes(ext)) return 'pptx';
  if (['xlsx', 'xls', 'ods'].includes(ext)) return 'spreadsheet';
  if (['txt', 'md', 'csv'].includes(ext)) return 'text';
  // EPUB (no paginated reader yet) and HTML/HTM (XSS safety) are download-only.
  return 'none';
}

export function sanitizeFileName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return cleaned || 'untitled-file';
}

export function validateMemoryFile(file: File): {
  valid: boolean;
  error?: string;
  info?: ValidatedFileInfo;
} {
  if (!file || file.size === 0) {
    return { valid: false, error: `"${file?.name || 'File'}" is empty.` };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${file.name}" exceeds the 20 MB file size limit.`,
    };
  }

  const ext = getFileExtension(file.name);
  const allowedMimes = EXTENSION_ALLOWED_MIMES[ext];
  if (!allowedMimes) {
    return {
      valid: false,
      error: `"${file.name}" is not a supported format. Supported: PDF, DOCX, DOC, RTF, ODT, PPTX, PPT, ODP, XLSX, XLS, CSV, ODS, EPUB, HTML, TXT, MD, PNG, JPG, WEBP.`,
    };
  }

  // Some browsers/OS leave MIME empty for .md, .csv, or .epub — fall back strictly to the extension's canonical MIME.
  const reportedMime = (file.type || '').toLowerCase();
  const canonicalMime = EXTENSION_TO_MIME[ext];
  const resolvedMime = reportedMime || canonicalMime;

  if (!allowedMimes.has(resolvedMime)) {
    return {
      valid: false,
      error: `"${file.name}" has a mismatched or unsupported MIME type (${resolvedMime}).`,
    };
  }

  return {
    valid: true,
    info: {
      extension: ext,
      mimeType: canonicalMime,
      fileType: mapExtensionToMemoryType(ext),
      sanitizedFileName: sanitizeFileName(file.name),
    },
  };
}

export function buildStoragePath(userId: string, sanitizedFileName: string): string {
  const uniquePrefix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${userId}/${Date.now()}-${uniquePrefix}-${sanitizedFileName}`;
}

export function resolveDisplayFileName(originalName: string, existingNames: Set<string>): string {
  if (!existingNames.has(originalName.toLowerCase())) {
    return originalName;
  }
  const ext = getFileExtension(originalName);
  const base = ext ? originalName.slice(0, -(ext.length + 1)) : originalName;
  let counter = 1;
  while (counter < 1000) {
    const candidate = ext ? `${base} (${counter}).${ext}` : `${base} (${counter})`;
    if (!existingNames.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${base}-${Date.now()}${ext ? `.${ext}` : ''}`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function deriveTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return withoutExt || fileName;
}
