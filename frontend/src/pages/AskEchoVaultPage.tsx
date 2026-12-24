import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { MarkdownAnswer } from '../components/chat/MarkdownAnswer';
import { Button } from '../components/common/Button';
import { FileTypeIcon } from '../components/common/FileTypeIcon';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  askEchoVaultRag,
  createConversation,
  deleteChatMessagesByIds,
  deleteConversation,
  discoverRelevantDocuments,
  listConversations,
  listMessages,
  renameConversation,
  saveChatMessage,
  semanticSearch,
} from '../services/chatService';
import {
  downloadMemoryBlob,
  getSignedPreviewUrl,
  listMemories,
} from '../services/memoryService';
import type { MemoryFileType } from '../types';
import type {
  ChatMessageRow,
  DiscoveredDocument,
  MemoryRow,
  RagCitation,
  SemanticSearchResult,
} from '../types/database';
import {
  buildEditResendPlan,
  copyUserPromptToClipboard,
} from '../utils/chatMessageEdit';
import { copyAnswerToClipboard } from '../utils/copyAnswer';
import {
  detectDocumentRetrievalRequest,
  isImageMemory,
  rankMatchingMemories,
} from '../utils/documentRetrieval';
import { buildVaultCitationUrl, cn, formatShortDate } from '../utils/helpers';

function normalizeFileType(raw: string | null | undefined): MemoryFileType {
  if (raw === 'pdf' || raw === 'image' || raw === 'doc' || raw === 'bookmark') return raw;
  return 'doc';
}

const fileTypeOptions: Array<{ value: string; label: string }> = [
  { value: '', label: 'All types' },
  { value: 'pdf', label: 'Documents' },
  { value: 'doc', label: 'Notes' },
  { value: 'image', label: 'Images' },
];

interface SelectedDocumentScope {
  memory_id: string;
  file_name: string;
  title: string;
}

interface PendingDiscovery {
  conversationId: string;
  originalQuestion: string;
  documents: DiscoveredDocument[];
}

const SEARCH_ALL_PATTERN =
  /^(search\s+(all|across\s+all)(\s+my)?\s+(docs?|documents?|files?)|use\s+all(\s+my)?\s+(docs?|documents?|files?)|all\s+(docs?|documents?|files?))[\s.!]*$/i;

const SWITCH_DOC_PATTERN =
  /^(?:(?:please|can\s+i|can\s+we|i\s+want\s+to|i\s+would\s+like\s+to|i'd\s+like\s+to|let\s+me)\s+)?(?:change|switch|choose|select|pick|use)(?:\s+to)?(?:\s+(?:a\s+|an\s+|the\s+|my\s+)?(?:another|different|new|other))?\s+(?:doc|docs|document|documents|file|files)(?:\s+please)?[\s.!?]*$/i;

const AFFIRMATIVE_PATTERN =
  /^(yes|yep|yeah|sure|ok|okay|please|go\s+ahead|use\s+(it|this|that)(\s+(one|doc|document|file))?)[\s.!]*$/i;

const SCOPE_STORAGE_PREFIX = 'echovault_conv_doc_scope_v1:';

interface PersistedConversationScopes {
  selectedDocByConv: Record<string, SelectedDocumentScope | null>;
  forceAllDocsByConv: Record<string, boolean>;
}

function readPersistedScopes(userId: string | undefined): PersistedConversationScopes {
  if (!userId || typeof window === 'undefined') {
    return { selectedDocByConv: {}, forceAllDocsByConv: {} };
  }
  try {
    const raw = window.localStorage.getItem(`${SCOPE_STORAGE_PREFIX}${userId}`);
    if (!raw) return { selectedDocByConv: {}, forceAllDocsByConv: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedConversationScopes>;
    return {
      selectedDocByConv:
        parsed.selectedDocByConv && typeof parsed.selectedDocByConv === 'object'
          ? parsed.selectedDocByConv
          : {},
      forceAllDocsByConv:
        parsed.forceAllDocsByConv && typeof parsed.forceAllDocsByConv === 'object'
          ? parsed.forceAllDocsByConv
          : {},
    };
  } catch {
    return { selectedDocByConv: {}, forceAllDocsByConv: {} };
  }
}

function writePersistedScopes(userId: string | undefined, scopes: PersistedConversationScopes) {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${SCOPE_STORAGE_PREFIX}${userId}`, JSON.stringify(scopes));
  } catch {
    // Ignore storage quota errors
  }
}

function matchSuggestedDocument(
  userInput: string,
  documents: DiscoveredDocument[],
): DiscoveredDocument | null {
  const cleaned = userInput.trim().toLowerCase();
  if (!cleaned) return null;

  // Numeric pick: "1", "2.", "#2", "option 1"
  const numMatch = /^(?:option|#|number)?\s*(\d{1,2})\.?$/.exec(cleaned);
  if (numMatch) {
    const idx = Number.parseInt(numMatch[1], 10) - 1;
    if (idx >= 0 && idx < documents.length) {
      return documents[idx];
    }
  }

  // Affirmative pick when exactly one document was suggested
  if (documents.length === 1 && AFFIRMATIVE_PATTERN.test(cleaned)) {
    return documents[0];
  }

  // Match by filename or title (ignoring file extension)
  const strippedInput = cleaned.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  const byExact = documents.find((doc) => {
    const fn = doc.file_name.toLowerCase();
    const fnBase = fn.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
    const title = doc.title.toLowerCase();
    return fn === cleaned || fnBase === strippedInput || title === cleaned;
  });
  if (byExact) return byExact;

  // Fuzzy substring match (only if unambiguous single match)
  if (strippedInput.length >= 3) {
    const matches = documents.filter((doc) => {
      const fn = doc.file_name.toLowerCase();
      const title = doc.title.toLowerCase();
      return fn.includes(strippedInput) || title.includes(strippedInput);
    });
    if (matches.length === 1) return matches[0];
  }

  return null;
}

export function AskEchoVaultPage() {
  const { authUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeMode, setActiveMode] = useState<'chat' | 'search'>('chat');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [activeCitationKey, setActiveCitationKey] = useState<string | null>(null);
  const [activeSourceMessageId, setActiveSourceMessageId] = useState<string | null>(null);
  const [sourcesClearedForSwitch, setSourcesClearedForSwitch] = useState(false);
  const [fileTypeFilter, setFileTypeFilter] = useState<string>('');
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendStatus, setSendStatus] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  // Per-conversation document selection & conversational discovery state
  // Persisted per user + conversation in localStorage and mirrored in refs to avoid stale closures
  const [selectedDocByConv, setSelectedDocByConv] = useState<
    Record<string, SelectedDocumentScope | null>
  >(() => readPersistedScopes(authUser?.id).selectedDocByConv);
  const [forceAllDocsByConv, setForceAllDocsByConv] = useState<Record<string, boolean>>(
    () => readPersistedScopes(authUser?.id).forceAllDocsByConv,
  );
  const [draftSelectedDoc, setDraftSelectedDoc] = useState<SelectedDocumentScope | null>(null);
  const [pendingDiscovery, setPendingDiscovery] = useState<PendingDiscovery | null>(null);

  const selectedDocRef = useRef(selectedDocByConv);
  const forceAllDocsRef = useRef(forceAllDocsByConv);
  const draftDocRef = useRef<SelectedDocumentScope | null>(draftSelectedDoc);

  // Sync persisted scopes when authenticated user changes (never leak across accounts)
  useEffect(() => {
    const loaded = readPersistedScopes(authUser?.id);
    selectedDocRef.current = loaded.selectedDocByConv;
    forceAllDocsRef.current = loaded.forceAllDocsByConv;
    draftDocRef.current = null;
    setSelectedDocByConv(loaded.selectedDocByConv);
    setForceAllDocsByConv(loaded.forceAllDocsByConv);
    setDraftSelectedDoc(null);
    setPendingDiscovery(null);
  }, [authUser?.id]);

  // Semantic search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMemoryId, setSearchMemoryId] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SemanticSearchResult[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [pendingRetrieval, setPendingRetrieval] = useState<{
    conversationId: string;
    query: string;
    matches: MemoryRow[];
  } | null>(null);
  const [retrievedDocsByMsgId, setRetrievedDocsByMsgId] = useState<
    Record<string, { memory: MemoryRow; signedUrl: string }>
  >({});
  const [editingMessage, setEditingMessage] = useState<ChatMessageRow | null>(null);
  const [copiedUserMsgId, setCopiedUserMsgId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const answerRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setEditingMessage(null);
  }, [selectedConversationId]);

  const conversationsQuery = useQuery({
    queryKey: ['chat-conversations', authUser?.id],
    queryFn: listConversations,
    enabled: Boolean(authUser?.id),
  });

  const memoriesQuery = useQuery({
    queryKey: ['memories', authUser?.id],
    queryFn: listMemories,
    enabled: Boolean(authUser?.id),
  });

  const indexedMemories = useMemo<MemoryRow[]>(() => {
    const all = memoriesQuery.data ?? [];
    return all.filter((m) => m.processing_status === 'completed' || (m.chunk_count ?? 0) > 0);
  }, [memoriesQuery.data]);

  const conversations = conversationsQuery.data ?? [];

  useEffect(() => {
    if (!selectedConversationId && conversations.length > 0) {
      setSelectedConversationId(conversations[0].id);
    } else if (
      selectedConversationId &&
      conversations.length > 0 &&
      !conversations.some((c) => c.id === selectedConversationId)
    ) {
      setSelectedConversationId(conversations[0].id);
    }
  }, [conversations, selectedConversationId]);

  const messagesQuery = useQuery({
    queryKey: ['chat-messages', selectedConversationId],
    queryFn: () => listMessages(selectedConversationId!),
    enabled: Boolean(selectedConversationId),
  });

  const messages = messagesQuery.data ?? [];

  // Scope the right-side Sources panel to a single active assistant message
  // instead of flattening citations from the entire conversation.
  const activeSourceMessage = useMemo(() => {
    if (sourcesClearedForSwitch) return null;
    if (activeSourceMessageId) {
      const explicit = messages.find(
        (m) => m.id === activeSourceMessageId && m.role === 'assistant',
      );
      if (explicit) return explicit;
    }
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role === 'assistant' && Array.isArray(msg.citations) && msg.citations.length > 0) {
        return msg;
      }
    }
    return null;
  }, [messages, activeSourceMessageId, sourcesClearedForSwitch]);

  const panelCitations: RagCitation[] =
    activeSourceMessage && Array.isArray(activeSourceMessage.citations)
      ? activeSourceMessage.citations
      : [];

  const isViewingLatestCited = useMemo(() => {
    if (!activeSourceMessage) return false;
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role === 'assistant' && Array.isArray(msg.citations) && msg.citations.length > 0) {
        return msg.id === activeSourceMessage.id;
      }
    }
    return false;
  }, [messages, activeSourceMessage]);

  const selectedDocument = selectedConversationId
    ? selectedDocByConv[selectedConversationId] ?? null
    : draftSelectedDoc;
  const forceAllDocs = selectedConversationId
    ? Boolean(forceAllDocsByConv[selectedConversationId])
    : false;
  const activePending =
    pendingDiscovery && pendingDiscovery.conversationId === selectedConversationId
      ? pendingDiscovery
      : null;
  const activePendingRetrieval =
    pendingRetrieval && pendingRetrieval.conversationId === selectedConversationId
      ? pendingRetrieval
      : null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, activePending?.originalQuestion]);

  const commitScopes = (
    nextSelected: Record<string, SelectedDocumentScope | null>,
    nextForceAll: Record<string, boolean>,
  ) => {
    selectedDocRef.current = nextSelected;
    forceAllDocsRef.current = nextForceAll;
    setSelectedDocByConv(nextSelected);
    setForceAllDocsByConv(nextForceAll);
    writePersistedScopes(authUser?.id, {
      selectedDocByConv: nextSelected,
      forceAllDocsByConv: nextForceAll,
    });
  };

  const setConversationDocument = (convId: string, doc: SelectedDocumentScope | null) => {
    const prevDoc = selectedDocRef.current[convId] ?? null;
    const changed = (prevDoc?.memory_id ?? null) !== (doc?.memory_id ?? null);
    const nextSelected = { ...selectedDocRef.current, [convId]: doc };
    const nextForceAll = doc
      ? { ...forceAllDocsRef.current, [convId]: false }
      : forceAllDocsRef.current;
    commitScopes(nextSelected, nextForceAll);
    if (doc) {
      setSearchMemoryId(doc.memory_id);
    }
    if (changed && convId === selectedConversationId) {
      setActiveSourceMessageId(null);
      setActiveCitationKey(null);
      setSourcesClearedForSwitch(true);
    }
  };

  const setConversationForceAll = (convId: string, enabled: boolean) => {
    const wasEnabled = Boolean(forceAllDocsRef.current[convId]);
    const hadDoc = Boolean(selectedDocRef.current[convId]);
    const nextSelected = enabled
      ? { ...selectedDocRef.current, [convId]: null }
      : selectedDocRef.current;
    const nextForceAll = { ...forceAllDocsRef.current, [convId]: enabled };
    commitScopes(nextSelected, nextForceAll);
    if ((enabled !== wasEnabled || (enabled && hadDoc)) && convId === selectedConversationId) {
      setActiveSourceMessageId(null);
      setActiveCitationKey(null);
      setSourcesClearedForSwitch(true);
    }
  };

  const clearConversationScope = (convId: string) => {
    const nextSelected = { ...selectedDocRef.current, [convId]: null };
    const nextForceAll = { ...forceAllDocsRef.current, [convId]: false };
    commitScopes(nextSelected, nextForceAll);
    if (convId === selectedConversationId) {
      setActiveSourceMessageId(null);
      setActiveCitationKey(null);
      setSourcesClearedForSwitch(true);
    }
  };

  // Clear persisted selection only if the referenced memory was deleted from Memory Vault
  useEffect(() => {
    if (!memoriesQuery.isSuccess || !selectedConversationId) return;
    const current = selectedDocRef.current[selectedConversationId];
    if (!current) return;
    const stillExists = (memoriesQuery.data ?? []).some((m) => m.id === current.memory_id);
    if (!stillExists) {
      clearConversationScope(selectedConversationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoriesQuery.isSuccess, memoriesQuery.data, selectedConversationId]);

  const handleNewThread = async () => {
    try {
      const conv = await createConversation('New conversation');
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
      setSelectedConversationId(conv.id);
      setActiveCitationKey(null);
      setActiveSourceMessageId(null);
      setSourcesClearedForSwitch(false);
      setPendingDiscovery(null);
      setSendError(null);
      setActiveMode('chat');
      draftDocRef.current = null;
      setDraftSelectedDoc(null);
    } catch (err) {
      toast({
        title: 'Could not create conversation',
        description: err instanceof Error ? err.message : 'Check Supabase migration 006.',
        variant: 'error',
      });
    }
  };

  const handleDeleteThread = async (id: string) => {
    try {
      await deleteConversation(id);
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
      if (selectedConversationId === id) {
        setSelectedConversationId(null);
        setActiveCitationKey(null);
        setActiveSourceMessageId(null);
        setSourcesClearedForSwitch(false);
        setPendingDiscovery(null);
      }
      const nextSelected = { ...selectedDocRef.current };
      delete nextSelected[id];
      const nextForceAll = { ...forceAllDocsRef.current };
      delete nextForceAll[id];
      commitScopes(nextSelected, nextForceAll);
      toast({ title: 'Conversation deleted', variant: 'info' });
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete conversation.',
        variant: 'error',
      });
    }
  };

  const runRagAndSave = async (params: {
    convId: string;
    question: string;
    historyPayload: Array<{ role: 'user' | 'assistant'; content: string }>;
    memoryId: string | null;
  }) => {
    setSendStatus(
      params.memoryId
        ? 'Searching selected document and generating answer…'
        : 'Searching your documents and generating answer…',
    );
    const rag = await askEchoVaultRag({
      question: params.question,
      history: params.historyPayload,
      file_type: fileTypeFilter || null,
      memory_id: params.memoryId,
    });

    const saved = await saveChatMessage(params.convId, 'assistant', rag.answer, rag.citations);
    setActiveSourceMessageId(saved.id);
    setSourcesClearedForSwitch(false);
    await queryClient.invalidateQueries({ queryKey: ['chat-messages', params.convId] });
    await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });

    if (rag.citations.length > 0) {
      setActiveCitationKey(`${rag.citations[0].chunk_id}-1`);
    } else {
      setActiveCitationKey(null);
    }
  };

  const deliverRetrievedDocument = async (convId: string, memory: MemoryRow) => {
    if (!memory.storage_path) {
      await saveChatMessage(
        convId,
        'assistant',
        `**${memory.file_name ?? memory.title}** has no downloadable file attached.`,
        [],
      );
      await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
      return;
    }

    const signedUrl = await getSignedPreviewUrl(memory.storage_path, 300);
    const saved = await saveChatMessage(
      convId,
      'assistant',
      `Here is **${memory.file_name ?? memory.title}** from your Memory Vault.`,
      [],
    );
    setRetrievedDocsByMsgId((prev) => ({
      ...prev,
      [saved.id]: { memory, signedUrl },
    }));
    await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
    await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
  };

  const handleSelectRetrievedMemory = async (memory: MemoryRow) => {
    if (!activePendingRetrieval || isSending) return;
    const { conversationId } = activePendingRetrieval;
    setPendingRetrieval(null);
    setIsSending(true);
    setSendError(null);
    try {
      await saveChatMessage(conversationId, 'user', memory.file_name ?? memory.title, []);
      await deliverRetrievedDocument(conversationId, memory);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to retrieve document.';
      setSendError(msg);
      toast({ title: 'Retrieval failed', description: msg, variant: 'error' });
    } finally {
      setIsSending(false);
      setSendStatus(null);
    }
  };

  const handleDownloadRetrievedDoc = async (memory: MemoryRow) => {
    if (!memory.storage_path) return;
    try {
      const blob = await downloadMemoryBlob(memory.storage_path);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = memory.file_name ?? `${memory.title}.bin`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast({
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Unable to download file.',
        variant: 'error',
      });
    }
  };

  const handleSelectDiscoveredDoc = async (doc: DiscoveredDocument) => {
    if (!activePending || isSending) return;
    const { conversationId, originalQuestion } = activePending;
    setPendingDiscovery(null);
    setConversationDocument(conversationId, {
      memory_id: doc.memory_id,
      file_name: doc.file_name,
      title: doc.title,
    });

    setIsSending(true);
    setSendError(null);
    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      await saveChatMessage(conversationId, 'user', doc.file_name, []);

      if (!originalQuestion) {
        await saveChatMessage(
          conversationId,
          'assistant',
          `Now using **${doc.file_name}**. What would you like to know about it?`,
          [],
        );
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', conversationId] });
        await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ['chat-messages', conversationId] });

      await runRagAndSave({
        convId: conversationId,
        question: originalQuestion,
        historyPayload,
        memoryId: doc.memory_id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to answer right now.';
      setSendError(msg);
      toast({ title: 'Question failed', description: msg, variant: 'error' });
    } finally {
      setIsSending(false);
      setSendStatus(null);
    }
  };

  const handleSearchAllFromDiscovery = async () => {
    if (!activePending || isSending) return;
    const { conversationId, originalQuestion } = activePending;
    setPendingDiscovery(null);
    setConversationForceAll(conversationId, true);

    setIsSending(true);
    setSendError(null);
    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      await saveChatMessage(conversationId, 'user', 'Search all my documents', []);

      if (!originalQuestion) {
        await saveChatMessage(
          conversationId,
          'assistant',
          'Okay — I will search across **all indexed documents** in your Memory Vault for your next questions.',
          [],
        );
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', conversationId] });
        await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ['chat-messages', conversationId] });

      await runRagAndSave({
        convId: conversationId,
        question: originalQuestion,
        historyPayload,
        memoryId: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to answer right now.';
      setSendError(msg);
      toast({ title: 'Question failed', description: msg, variant: 'error' });
    } finally {
      setIsSending(false);
      setSendStatus(null);
    }
  };

  const ensureConversation = async (firstMessage: string): Promise<string> => {
    let convId = selectedConversationId;
    if (!convId) {
      const created = await createConversation(firstMessage.slice(0, 60));
      convId = created.id;
      setSelectedConversationId(convId);
      if (draftDocRef.current) {
        setConversationDocument(convId, draftDocRef.current);
        draftDocRef.current = null;
        setDraftSelectedDoc(null);
      }
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
    } else if (messages.length === 0) {
      await renameConversation(convId, firstMessage.slice(0, 60));
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
    }
    return convId;
  };

  const handleCopyUserMessage = async (msg: ChatMessageRow) => {
    try {
      await copyUserPromptToClipboard(msg.content);
      setCopiedUserMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedUserMsgId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      toast({ title: 'Unable to copy message', variant: 'error' });
    }
  };

  const handleStartEditUserMessage = (msg: ChatMessageRow) => {
    if (isSending) return;
    setEditingMessage(msg);
    setInput(msg.content);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleCancelEditUserMessage = () => {
    setEditingMessage(null);
    setInput('');
  };

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setSendError(null);

    try {
      const convId = await ensureConversation(trimmed);
      let historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      if (editingMessage && editingMessage.conversation_id === convId) {
        const plan = buildEditResendPlan(messages, editingMessage.id);
        historyPayload = plan.priorHistory;
        setEditingMessage(null);
        setPendingDiscovery(null);
        setPendingRetrieval(null);
        if (plan.staleMessageIds.length > 0) {
          const staleSet = new Set(plan.staleMessageIds);
          if (activeSourceMessageId && staleSet.has(activeSourceMessageId)) {
            setActiveSourceMessageId(null);
            setActiveCitationKey(null);
          }
          setRetrievedDocsByMsgId((prev) => {
            const next = { ...prev };
            for (const id of plan.staleMessageIds) {
              delete next[id];
            }
            return next;
          });
          await deleteChatMessagesByIds(convId, plan.staleMessageIds);
          await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        }
      }

      // 1. Handle explicit "Search all my documents" command
      if (SEARCH_ALL_PATTERN.test(trimmed)) {
        const questionToAnswer =
          pendingDiscovery?.conversationId === convId ? pendingDiscovery.originalQuestion : null;
        setPendingDiscovery(null);
        setConversationForceAll(convId, true);

        await saveChatMessage(convId, 'user', trimmed, []);
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        setInput('');

        if (questionToAnswer) {
          await runRagAndSave({
            convId,
            question: questionToAnswer,
            historyPayload,
            memoryId: null,
          });
        } else {
          await saveChatMessage(
            convId,
            'assistant',
            'Okay — I will search across **all indexed documents** in your Memory Vault for your next questions.',
            [],
          );
          await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        }
        return;
      }

      // 2. Handle explicit document-switching commands BEFORE calling RAG or Gemini
      if (SWITCH_DOC_PATTERN.test(trimmed)) {
        setPendingDiscovery(null);
        clearConversationScope(convId);
        setInput('');

        await saveChatMessage(convId, 'user', trimmed, []);

        // Load real user-owned indexed documents (RLS-isolated via listMemories)
        let availableDocs = indexedMemories;
        if (availableDocs.length === 0) {
          try {
            const fresh = await listMemories();
            queryClient.setQueryData(['memories', authUser?.id], fresh);
            availableDocs = fresh.filter(
              (m) => m.processing_status === 'completed' || (m.chunk_count ?? 0) > 0,
            );
          } catch {
            availableDocs = [];
          }
        }

        if (availableDocs.length === 0) {
          await saveChatMessage(
            convId,
            'assistant',
            'Document filter cleared, but no indexed documents were found in your Memory Vault. Upload and index a file in **Memory Vault** first.',
            [],
          );
          await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
          await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
          return;
        }

        const docOptions: DiscoveredDocument[] = availableDocs.map((m) => ({
          memory_id: m.id,
          title: m.title,
          file_name: m.file_name ?? m.title,
          file_type: m.file_type ?? 'doc',
          best_similarity: 0,
          matching_chunks: m.chunk_count ?? 0,
          sample_location: null,
        }));

        const listLines = docOptions
          .map((doc, idx) => `${idx + 1}. **${doc.file_name}**`)
          .join('\n');

        await saveChatMessage(
          convId,
          'assistant',
          `Available documents in your Memory Vault:\n\n${listLines}\n\nWhich document would you like to use? Click a button below, type its filename, or enter its number.`,
          [],
        );

        setPendingDiscovery({
          conversationId: convId,
          originalQuestion: '',
          documents: docOptions,
        });
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
        return;
      }

      // 3. Resolve a pending conversational document clarification if the user replies to it
      if (pendingDiscovery && pendingDiscovery.conversationId === convId) {
        const matched = matchSuggestedDocument(trimmed, pendingDiscovery.documents);
        if (matched) {
          const originalQuestion = pendingDiscovery.originalQuestion;
          setPendingDiscovery(null);
          setConversationDocument(convId, {
            memory_id: matched.memory_id,
            file_name: matched.file_name,
            title: matched.title,
          });

          await saveChatMessage(convId, 'user', trimmed, []);
          setInput('');

          if (!originalQuestion) {
            await saveChatMessage(
              convId,
              'assistant',
              `Now using **${matched.file_name}**. What would you like to know about it?`,
              [],
            );
            await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
            await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
            return;
          }

          await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });

          await runRagAndSave({
            convId,
            question: originalQuestion,
            historyPayload,
            memoryId: matched.memory_id,
          });
          return;
        }
        // User asked a completely new question instead of picking one
        setPendingDiscovery(null);
      }

      // 3b. Resolve a pending ambiguous document retrieval selection
      if (pendingRetrieval && pendingRetrieval.conversationId === convId) {
        const mapped: DiscoveredDocument[] = pendingRetrieval.matches.map((m) => ({
          memory_id: m.id,
          title: m.title,
          file_name: m.file_name ?? m.title,
          file_type: m.file_type ?? 'doc',
          best_similarity: 0,
          matching_chunks: m.chunk_count ?? 0,
          sample_location: null,
        }));
        const pickedDoc = matchSuggestedDocument(trimmed, mapped);
        if (pickedDoc) {
          const pickedMem = pendingRetrieval.matches.find((m) => m.id === pickedDoc.memory_id);
          setPendingRetrieval(null);
          await saveChatMessage(convId, 'user', trimmed, []);
          setInput('');
          if (pickedMem) {
            setSendStatus('Generating secure file access…');
            await deliverRetrievedDocument(convId, pickedMem);
          }
          return;
        }
        setPendingRetrieval(null);
      }

      // 3c. Detect explicit file retrieval request (e.g. "Give me my resume", "Download my PPT")
      const retrievalIntent = detectDocumentRetrievalRequest(trimmed);
      if (retrievalIntent.isRetrieval) {
        await saveChatMessage(convId, 'user', trimmed, []);
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        setInput('');
        setSendStatus('Searching your Memory Vault for matching files…');

        let allUserMemories = memoriesQuery.data ?? [];
        if (allUserMemories.length === 0) {
          allUserMemories = await listMemories();
          queryClient.setQueryData(['memories', authUser?.id], allUserMemories);
        }

        let matches = rankMatchingMemories(
          retrievalIntent.query,
          allUserMemories,
          [],
          retrievalIntent.fileTypeHint,
        );
        // Only run semantic search when filename/title did not already produce a direct match.
        // This prevents unrelated images from diluting exact filename queries like "smith pics".
        if (matches.length === 0 && retrievalIntent.query) {
          try {
            const semanticQuery =
              retrievalIntent.query === 'personal photo'
                ? 'personal_photo portrait face person selfie'
                : retrievalIntent.query;
            const sem = await semanticSearch({
              query: semanticQuery,
              top_k: 6,
              similarity_threshold: retrievalIntent.fileTypeHint === 'image' ? 0.54 : 0.38,
              file_type: retrievalIntent.fileTypeHint ?? (fileTypeFilter || null),
            });
            matches = rankMatchingMemories(
              retrievalIntent.query,
              allUserMemories,
              sem.results,
              retrievalIntent.fileTypeHint,
            );
          } catch {
            // Fall back to metadata matches only if semantic search is unavailable
          }
        }

        if (matches.length === 0) {
          const notFoundLabel = retrievalIntent.fileTypeHint === 'image'
            ? retrievalIntent.query
              ? `image matching **"${retrievalIntent.query}"**`
              : 'uploaded images'
            : `file matching **"${retrievalIntent.query}"**`;
          await saveChatMessage(
            convId,
            'assistant',
            `I couldn't find any ${notFoundLabel} in your Memory Vault.`,
            [],
          );
          await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
          await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
          return;
        }

        if (matches.length === 1) {
          await deliverRetrievedDocument(convId, matches[0]);
          return;
        }

        const topMatches = matches.slice(0, 5);
        const listLines = topMatches
          .map((m, idx) => `${idx + 1}. **${m.file_name ?? m.title}**`)
          .join('\n');

        await saveChatMessage(
          convId,
          'assistant',
          `I found multiple matching files in your Memory Vault:\n\n${listLines}\n\nWhich file would you like to open or download?`,
          [],
        );
        setPendingRetrieval({
          conversationId: convId,
          query: retrievalIntent.query,
          matches: topMatches,
        });
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
        return;
      }

      await saveChatMessage(convId, 'user', trimmed, []);
      await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
      setInput('');

      const activeDoc = selectedDocRef.current[convId] ?? null;
      const shouldSearchAll = Boolean(forceAllDocsRef.current[convId]);

      // 4. If a document is already selected (or user opted to search all), answer directly
      if (activeDoc || shouldSearchAll) {
        await runRagAndSave({
          convId,
          question: trimmed,
          historyPayload,
          memoryId: activeDoc ? activeDoc.memory_id : null,
        });
        return;
      }

      // 5. No document selected yet → run conversational document discovery first
      setSendStatus('Finding relevant documents in your Memory Vault…');
      const discovery = await discoverRelevantDocuments({
        question: trimmed,
        top_k: 12,
        similarity_threshold: 0.28,
      });

      if (discovery.documents.length === 0) {
        await saveChatMessage(
          convId,
          'assistant',
          "I couldn't find any indexed documents in your Memory Vault that match this question. Try rephrasing, or check that your relevant files have finished indexing in **Memory Vault**.",
          [],
        );
        await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
        return;
      }

      if (discovery.documents.length === 1) {
        const doc = discovery.documents[0];
        const loc = doc.sample_location ? ` (${doc.sample_location})` : '';
        await saveChatMessage(
          convId,
          'assistant',
          `I found **${doc.file_name}**${loc} in your Memory Vault.\n\nWould you like me to use this document to answer your question?`,
          [],
        );
      } else {
        const listLines = discovery.documents
          .map((doc, idx) => {
            const loc = doc.sample_location ? ` · ${doc.sample_location}` : '';
            return `${idx + 1}. **${doc.file_name}**${loc} (${Math.round(doc.best_similarity * 100)}% match)`;
          })
          .join('\n');
        await saveChatMessage(
          convId,
          'assistant',
          `I found these relevant documents in your Memory Vault:\n\n${listLines}\n\nWhich document would you like me to use?`,
          [],
        );
      }

      setPendingDiscovery({
        conversationId: convId,
        originalQuestion: trimmed,
        documents: discovery.documents,
      });
      await queryClient.invalidateQueries({ queryKey: ['chat-messages', convId] });
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations', authUser?.id] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to answer right now.';
      setSendError(msg);
      toast({ title: 'Question failed', description: msg, variant: 'error' });
    } finally {
      setIsSending(false);
      setSendStatus(null);
    }
  };

  const handleManualDocChange = (memoryId: string) => {
    if (activeMode === 'search') {
      setSearchMemoryId(memoryId);
      return;
    }

    if (!selectedConversationId) {
      setSearchMemoryId(memoryId);
      if (!memoryId) {
        draftDocRef.current = null;
        setDraftSelectedDoc(null);
        return;
      }
      const found = indexedMemories.find((m) => m.id === memoryId);
      if (found) {
        const scope = {
          memory_id: found.id,
          file_name: found.file_name ?? found.title,
          title: found.title,
        };
        draftDocRef.current = scope;
        setDraftSelectedDoc(scope);
      }
      return;
    }

    setPendingDiscovery(null);
    if (!memoryId) {
      setConversationForceAll(selectedConversationId, true);
      return;
    }
    const found = indexedMemories.find((m) => m.id === memoryId);
    if (found) {
      setConversationDocument(selectedConversationId, {
        memory_id: found.id,
        file_name: found.file_name ?? found.title,
        title: found.title,
      });
    }
  };

  const handleSemanticSearch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || isSearching) return;

    setIsSearching(true);
    setSearchError(null);
    try {
      const data = await semanticSearch({
        query: trimmed,
        top_k: 8,
        similarity_threshold: 0.3,
        file_type: fileTypeFilter || null,
        memory_id: searchMemoryId || null,
      });
      setSearchResults(data.results);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Search failed.';
      setSearchError(msg);
      setSearchResults(null);
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopy = async (messageId: string, text: string) => {
    try {
      await copyAnswerToClipboard(text, answerRefs.current[messageId] ?? null);
      toast({ title: 'Answer copied without citations', variant: 'success' });
    } catch {
      toast({ title: 'Unable to copy', variant: 'error' });
    }
  };

  const manualSelectValue =
    activeMode === 'search' ? searchMemoryId : selectedDocument?.memory_id ?? '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="grid overflow-hidden rounded-lg border border-[#EAE9E3] bg-white lg:grid-cols-12 min-h-[calc(100vh-140px)]"
    >
      {/* Left Rail: Conversation History & Optional Manual Filters */}
      <aside className="flex flex-col border-b border-[#EAE9E3] bg-[#F6F5F1] p-3 lg:col-span-3 lg:border-b-0 lg:border-r">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void handleNewThread()}
          className="w-full justify-start"
        >
          <Plus className="h-3.5 w-3.5" />
          New conversation
        </Button>

        <div className="mt-3 inline-flex w-full rounded-md border border-[#EAE9E3] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setActiveMode('chat')}
            className={cn(
              'flex-1 rounded px-2 py-1 text-xs font-medium transition cursor-pointer',
              activeMode === 'chat'
                ? 'bg-[#879B83] text-white'
                : 'text-[#666B63] hover:text-[#252923]',
            )}
          >
            Ask
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('search')}
            className={cn(
              'flex-1 rounded px-2 py-1 text-xs font-medium transition cursor-pointer',
              activeMode === 'search'
                ? 'bg-[#879B83] text-white'
                : 'text-[#666B63] hover:text-[#252923]',
            )}
          >
            Search
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <div>
            <label className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
              Document (optional)
            </label>
            <select
              value={manualSelectValue}
              onChange={(e) => handleManualDocChange(e.target.value)}
              className="h-8 w-full rounded-md border border-[#EAE9E3] bg-white px-2 text-xs text-[#252923] focus:border-[#879B83] focus:outline-none"
            >
              <option value="">Auto-discover / All documents</option>
              {indexedMemories.map((mem) => (
                <option key={mem.id} value={mem.id}>
                  {mem.file_name ?? mem.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
              File filter
            </label>
            <select
              value={fileTypeFilter}
              onChange={(e) => setFileTypeFilter(e.target.value)}
              className="h-8 w-full rounded-md border border-[#EAE9E3] bg-white px-2 text-xs text-[#252923] focus:border-[#879B83] focus:outline-none"
            >
              {fileTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-5 px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
          Conversations
        </p>

        <div className="mt-1.5 flex-1 space-y-1 overflow-y-auto">
          {conversationsQuery.isLoading ? (
            <div className="flex items-center gap-2 px-2 py-3 text-xs text-[#8C9088]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#879B83]" />
              Loading…
            </div>
          ) : conversationsQuery.isError ? (
            <p className="px-2 py-3 text-xs text-[#9B3D3D]">Could not load conversations.</p>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-[#8C9088]">
              No conversations yet. Ask a question to start.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => {
                  setSelectedConversationId(conv.id);
                  setActiveCitationKey(null);
                  setActiveSourceMessageId(null);
                  setSourcesClearedForSwitch(false);
                  setPendingDiscovery(null);
                  setActiveMode('chat');
                }}
                className={cn(
                  'group flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 transition',
                  conv.id === selectedConversationId
                    ? 'bg-white text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.05)] ring-1 ring-[#EAE9E3]'
                    : 'text-[#666B63] hover:bg-white/60 hover:text-[#252923]',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium">{conv.title}</p>
                  <p className="mt-0.5 text-[10px] text-[#8C9088] tabular-nums">
                    {formatShortDate(conv.updated_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteThread(conv.id);
                  }}
                  className="rounded p-1 text-[#8C9088] opacity-0 transition hover:bg-[#F9EFEF] hover:text-[#9B3D3D] group-hover:opacity-100 cursor-pointer"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Center Panel */}
      {activeMode === 'search' ? (
        <div className="flex flex-col lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE9E3] px-6 py-3.5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#252923]">Semantic Search</h2>
              <p className="text-xs text-[#8C9088]">
                {searchMemoryId
                  ? 'Searching inside the selected document only.'
                  : 'Search across your indexed files by meaning using Gemini 768-dim embeddings.'}
              </p>
            </div>
            {searchMemoryId && (
              <button
                type="button"
                onClick={() => setSearchMemoryId('')}
                className="inline-flex items-center gap-1 rounded border border-[#D4DDD1] bg-[#EEF1EC] px-2 py-1 text-[11px] font-medium text-[#4E614B] hover:bg-[#E1E8DE] cursor-pointer"
              >
                <span className="max-w-[180px] truncate">
                  {indexedMemories.find((m) => m.id === searchMemoryId)?.file_name ?? 'Selected doc'}
                </span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSemanticSearch(e)}
            className="border-b border-[#EAE9E3] bg-[#FAF9F6] p-4"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C9088]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Describe what you are looking for…"
                  className="h-9.5 w-full rounded-md border border-[#EAE9E3] bg-white pl-9 pr-3 text-[13px] text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none focus:ring-2 focus:ring-[#879B83]/20"
                />
              </div>
              <Button type="submit" size="md" disabled={!searchQuery.trim() || isSearching}>
                {isSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Search
              </Button>
            </div>
          </form>

          <div className="flex-1 overflow-y-auto p-6">
            {searchError && (
              <div className="flex items-center gap-2 rounded-md border border-[#E6D1CE] bg-[#F8F0EF] px-3.5 py-2.5 text-xs text-[#9B3D3D]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {searchError}
              </div>
            )}

            {searchResults === null && !searchError && (
              <div className="py-16 text-center text-sm text-[#8C9088]">
                Enter a natural-language query to find relevant passages in your uploaded documents.
              </div>
            )}

            {searchResults !== null && searchResults.length === 0 && (
              <div className="py-16 text-center text-sm text-[#8C9088]">
                No matching passages found. Make sure your files have finished indexing in Memory
                Vault.
              </div>
            )}

            {searchResults && searchResults.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs text-[#666B63]">
                  Found {searchResults.length} matching{' '}
                  {searchResults.length === 1 ? 'passage' : 'passages'}
                </p>
                {searchResults.map((res) => (
                  <Link
                    key={res.chunk_id}
                    to={buildVaultCitationUrl(res.memory_id, res.location_ref)}
                    className="block rounded-lg border border-[#EAE9E3] bg-white p-4 transition hover:border-[#879B83]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileTypeIcon type={normalizeFileType(res.file_type)} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-[#252923]">
                            {res.title}
                          </p>
                          <p className="truncate text-[11px] text-[#8C9088]">
                            {res.file_name}
                            {res.location_ref ? ` · ${res.location_ref}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-[#EEF1EC] px-2 py-0.5 text-[11px] font-medium text-[#4E614B] tabular-nums">
                        {Math.round(res.similarity * 100)}% match
                      </span>
                    </div>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#666B63]">
                      {res.excerpt}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex min-w-0 flex-col lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE9E3] px-4 py-3 sm:px-6">
              <div>
                <h2 className="text-[15px] font-semibold text-[#252923]">Ask EchoVault</h2>
                <p className="text-[11px] text-[#8C9088]">
                  Answers grounded in your uploaded documents
                </p>
              </div>

              {selectedDocument ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[#D4DDD1] bg-[#EEF1EC] px-2.5 py-1 text-[11px] text-[#4E614B]">
                  <FileText className="h-3 w-3 shrink-0" />
                  <span className="max-w-[165px] truncate font-medium">
                    {selectedDocument.file_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedConversationId) {
                        clearConversationScope(selectedConversationId);
                      } else {
                        draftDocRef.current = null;
                        setDraftSelectedDoc(null);
                      }
                    }}
                    title="Switch document"
                    aria-label="Clear selected document"
                    className="ml-0.5 rounded p-0.5 hover:bg-[#D8E2D4] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : forceAllDocs ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-[#EAE9E3] bg-[#F3F2EE] px-2.5 py-1 text-[11px] text-[#666B63]">
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>All documents</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedConversationId) {
                        setConversationForceAll(selectedConversationId, false);
                      }
                    }}
                    title="Enable auto-discovery"
                    aria-label="Switch back to auto-discovery"
                    className="ml-0.5 rounded p-0.5 hover:bg-[#E2E1DA] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 max-h-[540px]">
              {messagesQuery.isLoading && selectedConversationId ? (
                <div className="flex items-center justify-center gap-2 py-16 text-xs text-[#8C9088]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
                  Loading messages…
                </div>
              ) : messages.length === 0 ? (
                <div className="py-10">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF1EC] text-[#647660]">
                    <MessageSquareText className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-[20px] font-semibold text-[#252923]">
                    Ask a question about your files
                  </h3>
                  <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-[#666B63]">
                    Ask naturally — EchoVault finds the matching documents in your Memory Vault,
                    lets you confirm which one to use, and answers with exact page or slide
                    citations.
                  </p>
                </div>
              ) : (
                messages.map((msg) =>
                  msg.role === 'user' ? (
                    <div
                      key={msg.id}
                      className={cn(
                        'group border-b border-[#EAE9E3] pb-3.5 transition-colors',
                        editingMessage?.id === msg.id && 'rounded-md bg-[#EEF3ED]/50 px-2.5 pt-2',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-[#8C9088]">
                          You · {formatShortDate(msg.created_at)}
                        </p>
                        <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-75 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => void handleCopyUserMessage(msg)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#666B63] transition hover:bg-[#F3F2EE] hover:text-[#252923] cursor-pointer"
                            title="Copy message"
                            aria-label="Copy message"
                          >
                            {copiedUserMsgId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#3F593D]" />
                                <span className="text-[#3F593D] font-medium">Copied</span>
                              </>
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => handleStartEditUserMessage(msg)}
                            className="inline-flex items-center rounded p-1 text-[#666B63] transition hover:bg-[#F3F2EE] hover:text-[#252923] disabled:opacity-40 cursor-pointer"
                            title="Edit message"
                            aria-label="Edit message"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="mt-1 text-[18px] font-semibold leading-snug text-[#252923]">
                        {msg.content}
                      </h3>
                    </div>
                  ) : (
                    <div key={msg.id} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#647660]">
                          Answer
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="rounded p-1 text-[#8C9088] hover:bg-[#F3F2EE] hover:text-[#252923] cursor-pointer"
                          title="Copy answer without citations"
                          aria-label="Copy answer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div
                        ref={(el) => {
                          answerRefs.current[msg.id] = el;
                        }}
                      >
                        <MarkdownAnswer
                          content={msg.content}
                          citations={msg.citations}
                          onHoverCitation={(key) => {
                            if (activeSourceMessage?.id === msg.id) {
                              setActiveCitationKey(key);
                            }
                          }}
                        />
                      </div>

                      {retrievedDocsByMsgId[msg.id] && (
                        <div className="space-y-2.5 rounded-lg border border-[#D4DDD1] bg-[#FAF9F6] px-4 py-3">
                          {isImageMemory(retrievedDocsByMsgId[msg.id].memory) && (
                            <div className="overflow-hidden rounded-md border border-[#EAE9E3] bg-white">
                              <img
                                src={retrievedDocsByMsgId[msg.id].signedUrl}
                                alt={
                                  retrievedDocsByMsgId[msg.id].memory.file_name ??
                                  retrievedDocsByMsgId[msg.id].memory.title
                                }
                                className="max-h-64 w-full object-contain"
                              />
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <FileTypeIcon
                                type={normalizeFileType(
                                  isImageMemory(retrievedDocsByMsgId[msg.id].memory)
                                    ? 'image'
                                    : retrievedDocsByMsgId[msg.id].memory.file_type,
                                )}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-[#252923]">
                                  {retrievedDocsByMsgId[msg.id].memory.file_name ??
                                    retrievedDocsByMsgId[msg.id].memory.title}
                                </p>
                                <p className="font-mono-tech text-[11px] uppercase text-[#647660]">
                                  {isImageMemory(retrievedDocsByMsgId[msg.id].memory)
                                    ? 'image'
                                    : retrievedDocsByMsgId[msg.id].memory.file_type ?? 'document'}{' '}
                                  · Private file
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <Link
                                to={`/vault?memory=${encodeURIComponent(
                                  retrievedDocsByMsgId[msg.id].memory.id,
                                )}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#EAE9E3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#252923] transition hover:border-[#879B83] hover:bg-[#EEF1EC]"
                              >
                                Open
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDownloadRetrievedDoc(
                                    retrievedDocsByMsgId[msg.id].memory,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-[#879B83] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#768A72] cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {msg.citations.map((cit) => {
                            const key = `${cit.chunk_id}-${cit.index}`;
                            return (
                              <Link
                                key={key}
                                to={buildVaultCitationUrl(cit.memory_id, cit.location_ref)}
                                onMouseEnter={() => {
                                  if (activeSourceMessage?.id === msg.id) {
                                    setActiveCitationKey(key);
                                  }
                                }}
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] transition',
                                  activeSourceMessage?.id === msg.id && activeCitationKey === key
                                    ? 'border-[#879B83] bg-[#EEF1EC] text-[#4E614B]'
                                    : 'border-[#EAE9E3] bg-[#FAF9F6] text-[#666B63] hover:border-[#879B83] hover:text-[#252923]',
                                )}
                              >
                                <span className="font-semibold text-[#647660]">[{cit.index}]</span>
                                <span className="max-w-[170px] truncate">{cit.file_name}</span>
                                {cit.location_ref && (
                                  <span className="text-[#8C9088]">· {cit.location_ref}</span>
                                )}
                              </Link>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSourceMessageId(msg.id);
                              setSourcesClearedForSwitch(false);
                              setActiveCitationKey(`${msg.citations[0].chunk_id}-${msg.citations[0].index}`);
                            }}
                            className="ml-auto text-[10px] font-medium text-[#647660] hover:underline cursor-pointer"
                          >
                            {activeSourceMessage?.id === msg.id ? 'Showing sources' : 'View sources'}
                          </button>
                        </div>
                      )}
                    </div>
                  ),
                )
              )}

              {/* Interactive Document Retrieval Selection Chips */}
              {activePendingRetrieval && !isSending && (
                <div className="rounded-lg border border-[#D4DDD1] bg-[#FAF9F6] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647660]">
                    Select a file to retrieve
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activePendingRetrieval.matches.map((mem) => (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => void handleSelectRetrievedMemory(mem)}
                        className="inline-flex items-center gap-2 rounded-md border border-[#EAE9E3] bg-white px-3 py-1.5 text-left text-xs font-medium text-[#252923] transition hover:border-[#879B83] hover:bg-[#EEF1EC] cursor-pointer"
                      >
                        <FileTypeIcon type={normalizeFileType(mem.file_type)} size="sm" />
                        <span className="max-w-[210px] truncate">
                          {mem.file_name ?? mem.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Document Discovery Selection Chips */}
              {activePending && !isSending && (
                <div className="rounded-lg border border-[#D4DDD1] bg-[#FAF9F6] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647660]">
                    Select a document
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activePending.documents.map((doc) => (
                      <button
                        key={doc.memory_id}
                        type="button"
                        onClick={() => void handleSelectDiscoveredDoc(doc)}
                        className="inline-flex items-center gap-2 rounded-md border border-[#EAE9E3] bg-white px-3 py-1.5 text-left text-xs font-medium text-[#252923] transition hover:border-[#879B83] hover:bg-[#EEF1EC] cursor-pointer"
                      >
                        <FileTypeIcon type={normalizeFileType(doc.file_type)} size="sm" />
                        <span className="max-w-[210px] truncate">{doc.file_name}</span>
                        {doc.best_similarity > 0 && (
                          <span className="text-[10px] text-[#8C9088] tabular-nums">
                            {Math.round(doc.best_similarity * 100)}%
                          </span>
                        )}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void handleSearchAllFromDiscovery()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#EAE9E3] bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-[#666B63] transition hover:border-[#879B83] hover:text-[#252923] cursor-pointer"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Search all documents
                    </button>
                  </div>
                </div>
              )}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-[#666B63]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#879B83]" />
                  {sendStatus ?? 'Working…'}
                </div>
              )}

              {sendError && (
                <div className="flex items-center gap-2 rounded-md border border-[#E6D1CE] bg-[#F8F0EF] px-3.5 py-2.5 text-xs text-[#9B3D3D]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {sendError}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => void handleAsk(e)}
              className="border-t border-[#EAE9E3] bg-[#FAF9F6] p-3.5"
            >
              {editingMessage && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-[#D4DDD1] bg-[#EEF3ED] px-3 py-1.5 text-xs text-[#3F593D]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Pencil className="h-3 w-3" />
                    Editing message — resending will replace its previous reply
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelEditUserMessage}
                    disabled={isSending}
                    className="rounded px-2 py-0.5 text-[11px] font-medium text-[#252923] hover:bg-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && editingMessage && !isSending) {
                      handleCancelEditUserMessage();
                    }
                  }}
                  disabled={isSending}
                  placeholder={
                    editingMessage
                      ? 'Edit your message…'
                      : activePending
                        ? 'Type a filename, number, "yes", or "Search all my documents"…'
                        : selectedDocument
                          ? `Ask about ${selectedDocument.file_name}…`
                          : 'Ask a question about your saved documents…'
                  }
                  className="h-9.5 flex-1 rounded-md border border-[#EAE9E3] bg-white px-3.5 text-[13px] text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none focus:ring-2 focus:ring-[#879B83]/20 disabled:opacity-60"
                />
                {editingMessage && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isSending}
                    onClick={handleCancelEditUserMessage}
                  >
                    Cancel
                  </Button>
                )}
                <Button type="submit" size="md" disabled={!input.trim() || isSending}>
                  {isSending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {editingMessage ? 'Resend' : 'Ask'}
                </Button>
              </div>
            </form>
          </div>

          {/* Right Rail: Message-Scoped Source Citations */}
          <aside className="overflow-y-auto border-t border-[#EAE9E3] bg-[#FAF9F6] p-4 lg:col-span-3 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
                Sources ({panelCitations.length})
              </p>
              {activeSourceMessage && panelCitations.length > 0 && (
                <span className="text-[10px] text-[#8C9088]">
                  {isViewingLatestCited ? 'Latest answer' : 'Selected answer'}
                </span>
              )}
            </div>

            {panelCitations.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-[#8C9088]">
                {sourcesClearedForSwitch
                  ? 'Sources cleared for the new document selection. Ask a question to see citations for the new answer.'
                  : 'Cited passages for the active answer will appear here. Click any source to open the exact slide or page in Memory Vault.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {panelCitations.map((cit, i) => {
                  const key = `${cit.chunk_id}-${cit.index}`;
                  return (
                    <Link
                      key={`${activeSourceMessage?.id ?? 'active'}-${key}-${i}`}
                      to={buildVaultCitationUrl(cit.memory_id, cit.location_ref)}
                      onMouseEnter={() => setActiveCitationKey(key)}
                      className={cn(
                        'block rounded-md border bg-white p-3 transition',
                        activeCitationKey === key
                          ? 'border-[#879B83] ring-1 ring-[#879B83]/30'
                          : 'border-[#EAE9E3] hover:border-[#D7D5CC]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-[#647660] tabular-nums">
                          [{cit.index}] · {Math.round(cit.similarity * 100)}% match
                        </span>
                        <ArrowUpRight className="h-3 w-3 text-[#8C9088]" />
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-[#252923]">
                        {cit.file_name}
                      </p>
                      {cit.location_ref && (
                        <p className="text-[10px] text-[#8C9088]">{cit.location_ref}</p>
                      )}
                      <p className="mt-1.5 line-clamp-3 border-l-2 border-[#EAE9E3] pl-2 text-[11px] leading-relaxed text-[#666B63]">
                        {cit.excerpt}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </aside>
        </>
      )}
    </motion.div>
  );
}
