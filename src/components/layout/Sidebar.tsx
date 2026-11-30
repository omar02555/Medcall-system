import { Lock, X } from 'lucide-react';
import { SIDEBAR_NAVIGATION, type NavItemDefinition } from '@/app/navigation';
import { Badge } from '@/components/ui/Badge';
import { useI18n } from '@/i18n/I18nContext';
import type { AppSectionId } from '@/types/domain';

interface SidebarProps {
  activeSection: AppSectionId;
  onSelectSection: (section: AppSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { t, dir } = useI18n();

  const coreItems = SIDEBAR_NAVIGATION.filter((item) => item.group === 'core');
  const upcomingItems = SIDEBAR_NAVIGATION.filter((item) => item.group === 'upcoming');
  const systemItems = SIDEBAR_NAVIGATION.filter((item) => item.group === 'system');

  const renderItem = (item: NavItemDefinition) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    const label = t.nav[item.labelKey];

    if (!item.enabled) {
      return (
        <div
          key={item.id}
          aria-disabled="true"
          title={t.nav.upcomingHint}
          className="flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm text-slate-400 select-none"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Icon className="h-4 w-4 shrink-0 text-slate-300" />
            <span className="truncate font-medium">{label}</span>
          </div>
          <Badge variant="upcoming" className="!px-2 !py-0.5 text-[10px]">
            <Lock className="h-2.5 w-2.5" />
            {t.common.futurePhaseBadge}
          </Badge>
        </div>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectSection(item.id);
          onCloseMobile();
        }}
        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-start text-sm font-semibold transition-colors ${
          isActive
            ? 'border-medical-200 bg-medical-50 text-medical-700'
            : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
        }`}
      >
        <Icon
          className={`h-4.5 w-4.5 shrink-0 ${
            isActive ? 'text-medical-600' : 'text-slate-400'
          }`}
        />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  const hiddenTransform = dir === 'rtl' ? 'translate-x-full' : '-translate-x-full';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 start-0 z-50 flex w-72 flex-col border-e border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : hiddenTransform
        }`}
        aria-label="Sidebar Navigation"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <img
              src="/medcall-logo.png"
              alt={t.brand.name}
              className="h-9 w-auto object-contain"
            />
            <p className="mt-1.5 truncate text-[11px] font-medium text-slate-500">
              {t.brand.tagline}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            aria-label={t.common.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3.5 py-5">
          <div>
            <p className="mb-2 px-3 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
              {t.nav.coreGroup}
            </p>
            <div className="space-y-1">{coreItems.map(renderItem)}</div>
          </div>

          {upcomingItems.length > 0 && (
            <div>
              <p className="mb-2 px-3 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                {t.nav.upcomingGroup}
              </p>
              <div className="space-y-1">{upcomingItems.map(renderItem)}</div>
            </div>
          )}

          <div>
            <p className="mb-2 px-3 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
              {t.nav.systemGroup}
            </p>
            <div className="space-y-1">{systemItems.map(renderItem)}</div>
          </div>
        </nav>

        <div className="border-t border-slate-100 px-5 py-3.5">
          <p className="text-[11px] font-medium text-slate-400">{t.brand.phaseLabel}</p>
        </div>
      </aside>
    </>
  );
}
