export type MemoryFileType = 'pdf' | 'image' | 'doc' | 'bookmark';

export interface MemoryItem {
  id: string;
  title: string;
  type: MemoryFileType;
  fileName: string;
  sizeLabel: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  summary: string;
  sourceUrl?: string;
  connectionsCount: number;
  status: 'indexed' | 'updated' | 'needs-review';
  contentPreview: string;
}

export interface Citation {
  id: string;
  memoryId: string;
  title: string;
  type: MemoryFileType;
  excerpt: string;
  updatedAt: string;
  relevance: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citations?: Citation[];
  feedback?: 'up' | 'down' | null;
}

export interface ChatConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type EntityType =
  | 'cloud'
  | 'infrastructure'
  | 'frontend'
  | 'backend'
  | 'database'
  | 'concept';

export interface GraphEntityData extends Record<string, unknown> {
  label: string;
  entityType: EntityType;
  description: string;
  memoryCount: number;
  lastUpdated: string;
  connectedMemories: { id: string; title: string; type: MemoryFileType }[];
  keyFacts: string[];
}

export interface ActivityPoint {
  date: string;
  memories: number;
  connections: number;
  changes: number;
}

export interface DashboardInsight {
  id: string;
  title: string;
  description: string;
  category: 'evolution' | 'connection' | 'warning';
  actionLabel: string;
  to: string;
}

export interface TimelineItem {
  id: string;
  action: string;
  target: string;
  time: string;
  type: 'upload' | 'connection' | 'evolution' | 'review';
}

export interface AuthUser {
  name: string;
  email: string;
  role: string;
  avatarInitials: string;
  workspace: string;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  time: string;
  read: boolean;
  to: string;
}
