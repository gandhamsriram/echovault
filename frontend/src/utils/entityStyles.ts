import {
  Building2,
  Calendar,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileText,
  FolderKanban,
  Layers,
  MapPin,
  Server,
  Tag,
  User,
} from 'lucide-react';

export interface LiveEntityNodeData extends Record<string, unknown> {
  label: string;
  entityType: string;
  memoryCount: number;
  confidence?: number;
  dimmed?: boolean;
}

export interface EntityTypeStyle {
  label: string;
  color: string;
  accent: string;
  softBg: string;
  icon: typeof Cpu;
}

const DEFAULT_META: EntityTypeStyle = {
  label: 'Other',
  color: 'text-[#5A5F57]',
  accent: 'bg-[#A6ABA2]',
  softBg: 'bg-[#F3F2EE]',
  icon: Tag,
};

export const entityMeta: Record<string, EntityTypeStyle> = {
  technology: {
    label: 'Technology',
    color: 'text-[#4E614B]',
    accent: 'bg-[#879B83]',
    softBg: 'bg-[#EEF1EC]',
    icon: Cpu,
  },
  concept: {
    label: 'Concept',
    color: 'text-[#475361]',
    accent: 'bg-[#7A8B9C]',
    softBg: 'bg-[#F0F3F6]',
    icon: Layers,
  },
  organization: {
    label: 'Organization',
    color: 'text-[#6E563B]',
    accent: 'bg-[#B39572]',
    softBg: 'bg-[#F7F3EE]',
    icon: Building2,
  },
  person: {
    label: 'Person',
    color: 'text-[#5B526E]',
    accent: 'bg-[#9489A8]',
    softBg: 'bg-[#F4F2F7]',
    icon: User,
  },
  project: {
    label: 'Project',
    color: 'text-[#3F5F5A]',
    accent: 'bg-[#6F968F]',
    softBg: 'bg-[#EDF4F2]',
    icon: FolderKanban,
  },
  document: {
    label: 'Document',
    color: 'text-[#595D55]',
    accent: 'bg-[#8F948B]',
    softBg: 'bg-[#F3F2EE]',
    icon: FileText,
  },
  location: {
    label: 'Location',
    color: 'text-[#735048]',
    accent: 'bg-[#B3867C]',
    softBg: 'bg-[#F8F1EF]',
    icon: MapPin,
  },
  event: {
    label: 'Event',
    color: 'text-[#6E5C3E]',
    accent: 'bg-[#B09B72]',
    softBg: 'bg-[#F7F4EC]',
    icon: Calendar,
  },
  other: DEFAULT_META,
  cloud: {
    label: 'Cloud',
    color: 'text-[#475361]',
    accent: 'bg-[#7A8B9C]',
    softBg: 'bg-[#F0F3F6]',
    icon: Cloud,
  },
  infrastructure: {
    label: 'Infra',
    color: 'text-[#3F5F5A]',
    accent: 'bg-[#6F968F]',
    softBg: 'bg-[#EDF4F2]',
    icon: Server,
  },
  frontend: {
    label: 'Frontend',
    color: 'text-[#4E614B]',
    accent: 'bg-[#879B83]',
    softBg: 'bg-[#EEF1EC]',
    icon: Code2,
  },
  backend: {
    label: 'Backend',
    color: 'text-[#4E614B]',
    accent: 'bg-[#879B83]',
    softBg: 'bg-[#EEF1EC]',
    icon: Cpu,
  },
  database: {
    label: 'Database',
    color: 'text-[#6E563B]',
    accent: 'bg-[#B39572]',
    softBg: 'bg-[#F7F3EE]',
    icon: Database,
  },
};

export function getEntityTypeMeta(rawType: string | null | undefined): EntityTypeStyle {
  const key = (rawType ?? 'other').trim().toLowerCase();
  if (entityMeta[key]) return entityMeta[key];
  if (!key) return DEFAULT_META;
  return {
    ...DEFAULT_META,
    label: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  };
}
