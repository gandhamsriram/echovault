import type { ReactNode } from 'react';
import { cn } from '../../utils/helpers';

type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'error';

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const badgeStyles: Record<BadgeVariant, string> = {
  neutral: 'bg-[#F3F2EE] text-[#5B6058] border-[#EAE9E3]',
  primary: 'bg-[#EEF1EC] text-[#4E614B] border-[#879B83]/30',
  success: 'bg-[#EEF3ED] text-[#4A6847] border-[#879B83]/30',
  warning: 'bg-[#FBF6EB] text-[#8F6524] border-[#D9B87A]/35',
  error: 'bg-[#F9EFEF] text-[#9B3D3D] border-[#C98A8A]/35',
};

export function Badge({ variant = 'neutral', className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        badgeStyles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
