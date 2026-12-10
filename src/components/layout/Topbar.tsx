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
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#217FB3]/12 bg-white/85 px-4 backdrop-blur-md sm:px-6 print:hidden">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#217FB3]/20 bg-white text-[#075B87] hover:bg-[#E8F6FC] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span
          aria-hidden="true"
          className="hidden h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br from-[#217FB3] to-[#2DBBC7] shadow-[0_0_8px_rgba(45,187,199,0.75)] sm:inline-block"
        />
        <h1 className="truncate text-base font-extrabold text-[#172B3A] sm:text-lg">{title}</h1>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <Button
          variant="outline"
          size="sm"
          icon={<Globe className="h-4 w-4 text-[#217FB3]" />}
          onClick={toggleLanguage}
        >
          <span className="hidden sm:inline">{t.common.languageLabel}</span>
        </Button>

        {adminProfile && (
          <div className="hidden items-center gap-2.5 rounded-xl border border-[#217FB3]/18 bg-[#E8F6FC]/55 px-3 py-1.5 md:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#217FB3] to-[#2DBBC7] text-white shadow-2xs">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="text-start">
              <p className="text-xs font-bold text-[#172B3A]">{adminProfile.full_name}</p>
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
          className="text-slate-600 hover:bg-red-50/70 hover:text-red-600"
        >
          <span className="hidden sm:inline">{t.auth.signOut}</span>
        </Button>
      </div>
    </header>
  );
}
