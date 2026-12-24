import { cn } from '../../utils/helpers';

interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function Logo({ compact = false, className }: LogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2 select-none', className)}>
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#252923] text-white">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M4 13C4 8.58172 7.58172 5 12 5C16.4183 5 20 8.58172 20 13"
            stroke="white"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M8 15.5C8 13.0147 9.79086 11 12 11C14.2091 11 16 13.0147 16 15.5"
            stroke="#A3B2A0"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="18.5" r="2" fill="white" />
        </svg>
      </div>
      {!compact && (
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#252923]">
          EchoVault
        </span>
      )}
    </div>
  );
}
