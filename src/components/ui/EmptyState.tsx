import type { ReactNode } from 'react';
import { AmbientParticles, MedcallBrandPattern } from '@/components/visual/MedcallVisuals';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#217FB3]/25 bg-gradient-to-b from-[#E8F6FC]/55 to-white/90 px-6 py-12 text-center shadow-2xs">
      <MedcallBrandPattern tone="subtle" className="absolute inset-0 opacity-60" />
      <AmbientParticles count={4} />
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#2DBBC7]/35 bg-gradient-to-br from-[#E8F6FC] to-white text-[#217FB3] shadow-[0_8px_20px_-6px_rgba(33,127,179,0.28)]">
          <span
            aria-hidden="true"
            className="medcall-orbit-ring pointer-events-none absolute -inset-1.5 opacity-60"
          />
          {icon}
        </div>
        <h3 className="text-sm font-bold text-[#172B3A]">{title}</h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">{description}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}
