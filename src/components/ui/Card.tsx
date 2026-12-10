import type { ReactNode } from 'react';

export function Card({
  children,
  variant = 'default',
  className = '',
}: {
  children: ReactNode;
  variant?: 'default' | 'stat' | 'interactive';
  className?: string;
}) {
  const variantClass =
    variant === 'stat'
      ? 'medcall-stat-card rounded-2xl'
      : variant === 'interactive'
        ? 'medcall-glass-card medcall-glass-card-interactive rounded-2xl'
        : 'medcall-glass-card rounded-2xl';

  return <div className={`${variantClass} ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  subtitle,
  action,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#217FB3]/10 bg-gradient-to-l from-[#E8F6FC]/40 to-transparent px-5 py-4 ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-base font-bold text-[#172B3A]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
