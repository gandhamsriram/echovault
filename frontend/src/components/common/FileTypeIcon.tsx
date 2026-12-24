import type { ReactNode } from 'react';
import { Bookmark, FileText, Globe, Image as ImageIcon } from 'lucide-react';
import type { MemoryFileType } from '../../types';
import { cn } from '../../utils/helpers';

interface FileTypeIconProps {
  type: MemoryFileType;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const config: Record<MemoryFileType, { icon: ReactNode; bg: string; label: string }> = {
  pdf: {
    icon: <FileText className="h-4 w-4 text-[#9B4A4A]" />,
    bg: 'bg-[#F8F0EF] border-[#E6D1CE]',
    label: 'PDF',
  },
  doc: {
    icon: <FileText className="h-4 w-4 text-[#647660]" />,
    bg: 'bg-[#EEF1EC] border-[#D7DFD5]',
    label: 'Document',
  },
  image: {
    icon: <ImageIcon className="h-4 w-4 text-[#557153]" />,
    bg: 'bg-[#EEF3ED] border-[#D4E0D2]',
    label: 'Image',
  },
  bookmark: {
    icon: <Globe className="h-4 w-4 text-[#8F6524]" />,
    bg: 'bg-[#FBF6EB] border-[#E8D8B9]',
    label: 'Bookmark',
  },
};

export function FileTypeIcon({ type, size = 'md', className }: FileTypeIconProps) {
  const item = config[type] ?? {
    icon: <Bookmark className="h-4 w-4 text-[#64748B]" />,
    bg: 'bg-[#F1F5F9] border-[#E2E8F0]',
    label: 'File',
  };

  const sizeMap = {
    sm: 'h-7 w-7 rounded-lg',
    md: 'h-9 w-9 rounded-lg',
    lg: 'h-11 w-11 rounded-xl',
  };

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        sizeMap[size],
        item.bg,
        className,
      )}
      title={item.label}
    >
      {item.icon}
    </div>
  );
}
