import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/helpers';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  hover?: boolean;
}

export function Card({ children, className, hover = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-lg border border-[#EAE9E3] bg-white',
        hover && 'transition-colors duration-150 hover:border-[#D7D5CC]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
