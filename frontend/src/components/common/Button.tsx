import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/helpers';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#879B83] text-white hover:bg-[#73876F] focus-visible:ring-[#879B83]/25',
  soft:
    'bg-[#EEF1EC] text-[#4E614B] border border-[#879B83]/25 hover:bg-[#E4EAE1] focus-visible:ring-[#879B83]/20',
  secondary:
    'border border-[#EAE9E3] bg-white text-[#252923] hover:bg-[#F3F2EE] focus-visible:ring-[#879B83]/15',
  ghost:
    'bg-transparent text-[#666B63] hover:bg-[#F3F2EE] hover:text-[#252923] focus-visible:ring-[#879B83]/15',
  danger:
    'border border-[#9B3D3D]/25 bg-white text-[#9B3D3D] hover:bg-[#F9EFEF] focus-visible:ring-[#9B3D3D]/15',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-[13px] gap-1.5 rounded-md',
  lg: 'h-10.5 px-4.5 text-sm gap-2 rounded-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
