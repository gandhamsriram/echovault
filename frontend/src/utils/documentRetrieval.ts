import type { MemoryRow, SemanticSearchResult } from '../types/database';

const RETRIEVAL_VERB_PATTERN =
  /^(?:please\s+|can\s+you\s+|could\s+you\s+|i\s+want\s+to\s+|i\s+need\s+to\s+|let\s+me\s+)?(?:give(?:\s+me)?|get(?:\s+me)?|show(?:\s+me)?|open|download|send(?:\s+me)?|fetch|find|pull\s+up)\s+(.+?)(?:\s+please)?[\s.!?]*$/i;

const QUESTION_PREFIX_PATTERN =
  /^(?:what|which|who|when|where|why|how|summarize|explain|list|tell\s+me|describe)\b/i;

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
]);

export interface DocumentRetrievalIntent {
  isRetrieval: boolean;
  query: string;
}

/**
 * Detect when the user is explicitly asking to retrieve/open/download a stored file
 * rather than asking a question about its contents.
 */
export function detectDocumentRetrievalRequest(input: string): DocumentRetrievalIntent {
  const trimmed = input.trim();
  if (!trimmed || QUESTION_PREFIX_PATTERN.test(trimmed)) {
    return { isRetrieval: false, query: '' };
  }

  const match = RETRIEVAL_VERB_PATTERN.exec(trimmed);
  if (!match) {
    return { isRetrieval: false, query: '' };
  }

  const rawTarget = match[1].trim();
  // Exclude generic "switch/change document" or "all documents" phrasing
  if (/^(?:another|different|other|all)\s+(?:doc|docs|document|documents|file|files)$/i.test(rawTarget)) {
    return { isRetrieval: false, query: '' };
  }

  const tokens = rawTarget
    .toLowerCase()
    .replace(/[^a-z0-9.\-_ ]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));

  if (tokens.length === 0) {
    return { isRetrieval: false, query: '' };
  }

  return {
    isRetrieval: true,
    query: tokens.join(' '),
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
): MemoryRow[] {
  const semanticBoost = new Map<string, number>();
  for (const r of semanticResults) {
    const prev = semanticBoost.get(r.memory_id) ?? 0;
    if (r.similarity > prev) semanticBoost.set(r.memory_id, r.similarity);
  }

  return memories
    .filter((m) => Boolean(m.storage_path))
    .map((m) => ({
      memory: m,
      score: scoreMemoryForRetrieval(m, query, semanticBoost),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.memory);
}
