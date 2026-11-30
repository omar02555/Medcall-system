import { Globe, LogOut, Menu, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthContext';
import { useI18n } from '@/i18n/I18nContext';

interface TopbarProps {
  title: string;
  onOpenMobileMenu: () => void;
}

export function Topbar({ title, onOpenMobileMenu }: TopbarProps) {
  const { t, toggleLanguage } = useI18n();
  const { adminProfile, signOut } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">{title}</h1>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <Button
          variant="outline"
          size="sm"
          icon={<Globe className="h-4 w-4 text-medical-600" />}
          onClick={toggleLanguage}
        >
          <span className="hidden sm:inline">{t.common.languageLabel}</span>
        </Button>

        {adminProfile && (
          <div className="hidden items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 md:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-medical-100 text-medical-700">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="text-start">
              <p className="text-xs font-bold text-slate-800">{adminProfile.full_name}</p>
              <p className="text-[11px] text-slate-500" dir="ltr">
                {adminProfile.email}
              </p>
            </div>
            <Badge variant="medical">{t.auth.adminRoleBadge}</Badge>
          </div>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={() => void signOut()}
          icon={<LogOut className="h-4 w-4 text-slate-500" />}
          className="text-slate-600 hover:text-red-600"
        >
          <span className="hidden sm:inline">{t.auth.signOut}</span>
        </Button>
      </div>
    </header>
  );
}
