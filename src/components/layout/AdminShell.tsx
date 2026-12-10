import { useState, type ReactNode } from 'react';
import { SIDEBAR_NAVIGATION } from '@/app/navigation';
import { MedcallBrandPattern } from '@/components/visual/MedcallVisuals';
import { useI18n } from '@/i18n/I18nContext';
import type { AppSectionId } from '@/types/domain';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

interface AdminShellProps {
  activeSection: AppSectionId;
  onSelectSection: (section: AppSectionId) => void;
  children: ReactNode;
}

export function AdminShell({
  activeSection,
  onSelectSection,
  children,
}: AdminShellProps) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navEntry = SIDEBAR_NAVIGATION.find((item) => item.id === activeSection);
  const pageTitle = navEntry ? t.nav[navEntry.labelKey] : t.nav.dashboard;

  return (
    <div className="medcall-atmosphere-bg relative flex min-h-screen overflow-x-clip">
      <MedcallBrandPattern
        tone="subtle"
        className="pointer-events-none fixed inset-0 z-0 opacity-30 print:hidden"
      />

      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Topbar title={pageTitle} onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={activeSection} className="medcall-page-enter mx-auto max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
