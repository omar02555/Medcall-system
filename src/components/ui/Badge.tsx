import type { ReactNode } from 'react';

export type BadgeVariant = 'success' | 'neutral' | 'medical' | 'danger' | 'upcoming';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  neutral: 'border-slate-200 bg-slate-100 text-slate-600',
  medical: 'border-medical-200 bg-medical-50 text-medical-700',
  danger: 'border-red-200 bg-red-50 text-red-700',
  upcoming: 'border-slate-200 bg-slate-50 text-slate-500',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  activeLabel,
  inactiveLabel,
}: {
  status: string;
  activeLabel: string;
  inactiveLabel: string;
}) {
  const isActive = status === 'ACTIVE';
  return (
    <Badge variant={isActive ? 'success' : 'neutral'}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
        aria-hidden="true"
      />
      {isActive ? activeLabel : inactiveLabel}
    </Badge>
  );
}
