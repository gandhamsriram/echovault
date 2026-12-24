import type { MemoryRow, SemanticSearchResult } from '../types/database';

const RETRIEVAL_VERB_PATTERN =
  /^(?:please\s+|can\s+you\s+|could\s+you\s+|i\s+want\s+to\s+|i\s+need\s+to\s+|let\s+me\s+)?(?:give(?:\s+me)?|get(?:\s+me)?|show(?:\s+me)?|open|download|send(?:\s+me)?|fetch|find|pull\s+up)\s+(.+?)(?:\s+please)?[\s.!?]*$/i;

const QUESTION_PREFIX_PATTERN =
  /^(?:what|which|who|when|where|why|how|summarize|explain|list|tell\s+me|describe)\b/i;

const IMAGE_HINT_WORDS = new Set([
  'photo',
  'photos',
  'picture',
  'pictures',
  'pic',
  'pics',
  'image',
  'images',
  'screenshot',
  'screenshots',
]);

const STOP_WORDS = new Set([
  'me',
  'my',
  'the',
  'a',
  'an',
  'file',
  'files',
  'doc',
  'docs',
  'document',
  'documents',
  'pdf',
  'copy',
  'of',
  'for',
  'please',
  'actual',
  'original',
  'uploaded',
  'saved',
  'stored',
  'personal',
  'all',
  'any',
  'available',
  'specifically',
  'specifally',
  'only',
  'just',
  'containing',
  'showing',
  'with',
  'about',
  'related',
  'to',
  ...IMAGE_HINT_WORDS,
]);

export function isImageMemory(memory: MemoryRow): boolean {
  if (memory.file_type === 'image') return true;
  const name = (memory.file_name ?? '').toLowerCase();
  return /\.(png|jpe?g|webp)$/i.test(name);
}

export interface DocumentRetrievalIntent {
  isRetrieval: boolean;
  query: string;
  fileTypeHint: 'image' | null;
}

/**
 * Detect when the user is explicitly asking to retrieve/open/download a stored file
 * rather than asking a question about its contents.
 */
export function detectDocumentRetrievalRequest(input: string): DocumentRetrievalIntent {
  const trimmed = input.trim();
  if (!trimmed || QUESTION_PREFIX_PATTERN.test(trimmed)) {
    return { isRetrieval: false, query: '', fileTypeHint: null };
  }

  const match = RETRIEVAL_VERB_PATTERN.exec(trimmed);
  let rawTarget = match ? match[1].trim() : '';

  // Also support short noun-phrase image requests without a leading verb
  // (e.g., "cricketer pics", "specifically cricketer pics", "only beach photos")
  if (!match) {
    const quickTokens = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9.\-_ ]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const hasImgWord = quickTokens.some((t) => IMAGE_HINT_WORDS.has(t));
    if (!hasImgWord || trimmed.endsWith('?') || quickTokens.length > 6) {
      return { isRetrieval: false, query: '', fileTypeHint: null };
    }
    rawTarget = trimmed;
  }
  // Exclude generic "switch/change document" or "all documents" phrasing (unless asking for images/photos)
  if (
    /^(?:another|different|other|all)\s+(?:doc|docs|document|documents|file|files)$/i.test(
      rawTarget,
    )
  ) {
    return { isRetrieval: false, query: '', fileTypeHint: null };
  }

  const rawTokens = rawTarget
    .toLowerCase()
    .replace(/[^a-z0-9.\-_ ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const hasImageHint = rawTokens.some((t) => IMAGE_HINT_WORDS.has(t));
  const hasPersonalWord = rawTokens.includes('personal');
  const tokens = rawTokens.filter((t) => !STOP_WORDS.has(t));

  // If the user asked for "my photos" / "my personal pictures" / "my uploaded images",
  // trigger image retrieval even when no extra subject keyword remains.
  if (tokens.length === 0 && !hasImageHint) {
    return { isRetrieval: false, query: '', fileTypeHint: null };
  }

  return {
    isRetrieval: true,
    query: tokens.length > 0 ? tokens.join(' ') : hasPersonalWord ? 'personal photo' : '',
    fileTypeHint: hasImageHint ? 'image' : null,
  };
}

export function scoreMemoryForRetrieval(
  memory: MemoryRow,
  query: string,
  semanticBoostByMemoryId?: Map<string, number>,
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const tokens = q.split(/\s+/).filter(Boolean);
  const fileName = (memory.file_name ?? '').toLowerCase();
  const baseName = fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
  const title = (memory.title ?? '').toLowerCase();
  const desc = (memory.description ?? '').toLowerCase();

  let score = 0;

  if (fileName === q || baseName === q || title === q) {
    score += 120;
  } else if (fileName.includes(q) || title.includes(q)) {
    score += 80;
  }

  let matchedTokens = 0;
  for (const tok of tokens) {
    if (fileName.includes(tok) || title.includes(tok)) {
      matchedTokens += 1;
      score += 35;
    } else if (desc.includes(tok)) {
      matchedTokens += 1;
      score += 15;
    }
  }

  if (tokens.length > 1 && matchedTokens === tokens.length) {
    score += 30;
  }

  const sim = semanticBoostByMemoryId?.get(memory.id);
  if (sim && sim >= 0.35) {
    score += Math.round(sim * 40);
  }

  return score;
}

export function rankMatchingMemories(
  query: string,
  memories: MemoryRow[],
  semanticResults: SemanticSearchResult[] = [],
  fileTypeHint: 'image' | null = null,
): MemoryRow[] {
  const basePool = memories.filter(
    (m) => Boolean(m.storage_path) && (fileTypeHint !== 'image' || isImageMemory(m)),
  );

  // Generic image request without a specific subject (e.g., "Show my photos", "Show my uploaded images")
  if (fileTypeHint === 'image' && !query.trim()) {
    return basePool;
  }

  const semanticBoost = new Map<string, number>();
  for (const r of semanticResults) {
    const prev = semanticBoost.get(r.memory_id) ?? 0;
    if (r.similarity > prev) semanticBoost.set(r.memory_id, r.similarity);
  }

  const ranked = basePool
    .map((m) => ({
      memory: m,
      score: scoreMemoryForRetrieval(m, query, semanticBoost),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.memory);

  // If user asked for "personal photos" and no image matched "personal" explicitly,
  // fall back to all user images rather than returning an empty set.
  if (ranked.length === 0 && fileTypeHint === 'image' && query.trim() === 'personal photo') {
    return basePool;
  }

  return ranked;
}
