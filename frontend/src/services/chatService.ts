import { getSupabaseClient } from '../lib/supabase';
import type {
  ChatConversationRow,
  ChatMessageRow,
  DiscoveredDocument,
  RagCitation,
  SemanticSearchResult,
} from '../types/database';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

async function requireSession() {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user || !data.session.access_token) {
    throw new Error('You must be signed in to use Ask EchoVault.');
  }
  return {
    client,
    userId: data.session.user.id,
    accessToken: data.session.access_token,
  };
}

export async function listConversations(): Promise<ChatConversationRow[]> {
  const { client, userId } = await requireSession();
  const { data, error } = await client
    .from('chat_conversations')
    .select('id, user_id, title, created_at, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as ChatConversationRow[];
}

export async function createConversation(title: string): Promise<ChatConversationRow> {
  const { client, userId } = await requireSession();
  const trimmed = title.trim().slice(0, 80) || 'New conversation';

  const { data, error } = await client
    .from('chat_conversations')
    .insert({ user_id: userId, title: trimmed })
    .select('id, user_id, title, created_at, updated_at')
    .single();

  if (error) throw new Error(error.message);
  return data as ChatConversationRow;
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const { client, userId } = await requireSession();
  const { error } = await client
    .from('chat_conversations')
    .update({ title: title.trim().slice(0, 80) || 'Conversation' })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function deleteConversation(id: string): Promise<void> {
  const { client, userId } = await requireSession();
  const { error } = await client
    .from('chat_conversations')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function deleteChatMessagesByIds(
  conversationId: string,
  messageIds: string[],
): Promise<void> {
  if (messageIds.length === 0) return;
  const { client, userId } = await requireSession();
  const { error } = await client
    .from('chat_messages')
    .delete()
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .in('id', messageIds);
  if (error) throw new Error(error.message);
}

export async function listMessages(conversationId: string): Promise<ChatMessageRow[]> {
  const { client, userId } = await requireSession();
  const { data, error } = await client
    .from('chat_messages')
    .select('id, conversation_id, user_id, role, content, citations, created_at')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as ChatMessageRow[]).map((row) => ({
    ...row,
    citations: Array.isArray(row.citations) ? row.citations : [],
  }));
}

export async function saveChatMessage(
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  citations: RagCitation[] = [],
): Promise<ChatMessageRow> {
  const { client, userId } = await requireSession();
  const { data, error } = await client
    .from('chat_messages')
    .insert({
      conversation_id: conversationId,
      user_id: userId,
      role,
      content,
      citations,
    })
    .select('id, conversation_id, user_id, role, content, citations, created_at')
    .single();

  if (error) throw new Error(error.message);

  // Touch conversation updated_at so recent threads float to the top
  await client
    .from('chat_conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('user_id', userId);

  return data as ChatMessageRow;
}

export async function semanticSearch(params: {
  query: string;
  top_k?: number;
  similarity_threshold?: number;
  file_type?: string | null;
  memory_id?: string | null;
}): Promise<{ query: string; count: number; results: SemanticSearchResult[] }> {
  const { accessToken } = await requireSession();
  const response = await fetch(`${API_BASE_URL}/api/v1/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      query: params.query,
      top_k: params.top_k ?? 6,
      similarity_threshold: params.similarity_threshold ?? 0.35,
      file_type: params.file_type || null,
      memory_id: params.memory_id || null,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (payload as { detail?: string; message?: string }).detail ||
        (payload as { message?: string }).message ||
        `Search failed (HTTP ${response.status}).`,
    );
  }
  return payload as { query: string; count: number; results: SemanticSearchResult[] };
}

export async function askEchoVaultRag(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  file_type?: string | null;
  memory_id?: string | null;
}): Promise<{
  answer: string;
  citations: RagCitation[];
  chunks_used: number;
  grounded: boolean;
}> {
  const { accessToken } = await requireSession();
  const response = await fetch(`${API_BASE_URL}/api/v1/rag/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      question: params.question,
      history: params.history,
      file_type: params.file_type || null,
      memory_id: params.memory_id || null,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (payload as { detail?: string; message?: string }).detail ||
        (payload as { message?: string }).message ||
        `Unable to generate answer (HTTP ${response.status}).`,
    );
  }

  return payload as {
    answer: string;
    citations: RagCitation[];
    chunks_used: number;
    grounded: boolean;
  };
}

export async function discoverRelevantDocuments(params: {
  question: string;
  top_k?: number;
  similarity_threshold?: number;
}): Promise<{ question: string; count: number; documents: DiscoveredDocument[] }> {
  const { accessToken } = await requireSession();
  const response = await fetch(`${API_BASE_URL}/api/v1/rag/discover`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      question: params.question,
      top_k: params.top_k ?? 12,
      similarity_threshold: params.similarity_threshold ?? 0.28,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      (payload as { detail?: string; message?: string }).detail ||
        (payload as { message?: string }).message ||
        `Document discovery failed (HTTP ${response.status}).`,
    );
  }

  return payload as { question: string; count: number; documents: DiscoveredDocument[] };
}
