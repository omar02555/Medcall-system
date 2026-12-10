import type { ReactNode } from 'react';

export type BadgeVariant = 'success' | 'neutral' | 'medical' | 'danger' | 'upcoming';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'border-emerald-200/90 bg-emerald-50/90 text-emerald-700',
  neutral: 'border-slate-200 bg-slate-100/90 text-slate-600',
  medical: 'border-[#2DBBC7]/35 bg-[#E8F6FC]/95 text-[#075B87]',
  danger: 'border-red-200/90 bg-red-50/90 text-red-700',
  upcoming: 'border-[#217FB3]/15 bg-[#f3f9fc] text-slate-500',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors ${VARIANT_CLASSES[variant]} ${className}`}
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
        className={`h-1.5 w-1.5 rounded-full ${
          isActive
            ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
            : 'bg-slate-400'
        }`}
        aria-hidden="true"
      />
      {isActive ? activeLabel : inactiveLabel}
    </Badge>
  );
}
