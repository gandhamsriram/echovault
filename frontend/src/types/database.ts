export interface ProfileRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface MemoryRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  file_type: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  storage_path: string | null;
  source_type: string | null;
  processing_status?: ProcessingStatus;
  processing_error?: string | null;
  processed_at?: string | null;
  chunk_count?: number;
  created_at: string;
  updated_at: string;
}

export interface MemoryVersionRow {
  id: string;
  memory_id: string;
  user_id: string;
  version_number: number;
  content_summary: string | null;
  change_description: string | null;
  created_at: string;
}

export interface KnowledgeEntityRow {
  id: string;
  user_id: string;
  name: string;
  normalized_name: string | null;
  entity_type: string | null;
  description: string | null;
  confidence: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeRelationshipRow {
  id: string;
  user_id: string;
  source_entity_id: string;
  target_entity_id: string;
  relationship_type: string;
  confidence: number;
  evidence: string | null;
  source_memory_id: string | null;
  created_at: string;
}

export interface KnowledgeEntityMemoryRow {
  id: string;
  user_id: string;
  entity_id: string;
  memory_id: string;
  location_ref: string | null;
  excerpt: string | null;
  confidence: number;
  created_at: string;
}

export interface GraphExtractionSummary {
  memory_id?: string;
  memories_processed: number;
  chunks_processed: number;
  entities_extracted: number;
  entities_created: number;
  existing_entities_reused: number;
  relationships_extracted: number;
  relationships_created: number;
  entity_memory_links_created: number;
  skipped_items: number;
  failed_memories?: Array<{
    memory_id: string;
    file_name: string | null;
    error: string;
  }>;
  processing_duration: number;
  status: string;
}

export interface ActivityLogRow {
  id: string;
  user_id: string;
  action: string;
  description: string | null;
  created_at: string;
}

export interface RagCitation {
  index: number;
  chunk_id: string;
  memory_id: string;
  title: string;
  file_name: string;
  file_type: string;
  location_ref: string | null;
  excerpt: string;
  similarity: number;
}

export interface SemanticSearchResult {
  chunk_id: string;
  memory_id: string;
  title: string;
  file_name: string;
  file_type: string;
  location_ref: string | null;
  chunk_index: number;
  content: string;
  excerpt: string;
  similarity: number;
  created_at: string;
}

export interface ChatConversationRow {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: RagCitation[];
  created_at: string;
}

export interface DiscoveredDocument {
  memory_id: string;
  title: string;
  file_name: string;
  file_type: string;
  best_similarity: number;
  matching_chunks: number;
  sample_location: string | null;
}
