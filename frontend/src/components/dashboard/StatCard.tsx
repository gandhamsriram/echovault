import type { ReactNode } from 'react';
import { cn } from '../../utils/helpers';
import { Card } from '../common/Card';

interface StatCardProps {
  label: string;
  value: string | number;
  delta: string;
  tone?: 'primary' | 'success' | 'warning' | 'error';
  icon: ReactNode;
}

const toneMap = {
  primary: 'bg-[#EEF2FF] text-[#4F46E5]',
  success: 'bg-[#F0FDF4] text-[#16A34A]',
  warning: 'bg-[#FFFBEB] text-[#D97706]',
  error: 'bg-[#FEF2F2] text-[#DC2626]',
};

const deltaColor = {
  primary: 'text-[#4F46E5]',
  success: 'text-[#16A34A]',
  warning: 'text-[#B45309]',
  error: 'text-[#DC2626]',
};

export function StatCard({ label, value, delta, tone = 'primary', icon }: StatCardProps) {
  return (
    <Card hover className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#64748B]">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-[#172033]">{value}</p>
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', toneMap[tone])}>
          {icon}
        </div>
      </div>
      <p className={cn('mt-3 text-xs font-medium', deltaColor[tone])}>{delta}</p>
    </Card>
  );
}
