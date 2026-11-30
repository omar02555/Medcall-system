import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-9 w-9',
} as const;

export function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  return (
    <Loader2
      className={`animate-spin text-[#217FB3] ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    />
  );
}

export function FullPageLoader({ label }: { label: string }) {
  return (
    <div className="medcall-atmosphere-bg flex min-h-screen flex-col items-center justify-center px-4">
      <div className="medcall-glass-card relative flex flex-col items-center gap-3.5 rounded-2xl px-8 py-7">
        <img
          src="/medcall-logo.png"
          alt="MEDCALL"
          className="h-9 w-auto object-contain"
        />
        <div className="relative flex h-12 w-12 items-center justify-center">
          <span
            aria-hidden="true"
            className="medcall-orbit-ring pointer-events-none absolute inset-0"
          />
          <Spinner size="lg" />
        </div>
        <p className="text-sm font-semibold text-[#172B3A]">{label}</p>
      </div>
    </div>
  );
}
