import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { formatCairoDateOnly, formatCairoDateTime } from '@/lib/cairoDateTime';
import { ar } from './ar';
import { en, type Translations } from './en';

export type Language = 'ar' | 'en';

interface I18nContextValue {
  lang: Language;
  dir: 'rtl' | 'ltr';
  t: Translations;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  formatDate: (isoString: string) => string;
  formatDateOnly: (dateStr: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>('ar');
  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';
  const t: Translations = lang === 'ar' ? ar : en;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  };

  const formatDate = (isoString: string) => formatCairoDateTime(isoString, lang);
  const formatDateOnly = (dateStr: string) => formatCairoDateOnly(dateStr, lang);

  return (
    <I18nContext.Provider
      value={{
        lang,
        dir,
        t,
        setLanguage: setLang,
        toggleLanguage,
        formatDate,
        formatDateOnly,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
