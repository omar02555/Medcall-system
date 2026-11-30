import { useState, type FormEvent } from 'react';
import { AlertCircle, Globe, Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { InputField } from '@/components/ui/Input';
import { useI18n } from '@/i18n/I18nContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const { t, toggleLanguage } = useI18n();
  const { signIn, authError, clearAuthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    clearAuthError();

    const trimmedEmail = email.trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

    setEmailError(isValidEmail ? '' : t.auth.validationEmailRequired);
    setPasswordError(password.length > 0 ? '' : t.auth.validationPasswordRequired);

    if (!isValidEmail || password.length === 0) return;

    setSubmitting(true);
    await signIn(trimmedEmail, password);
    setSubmitting(false);
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="absolute top-5 end-5">
        <Button
          variant="outline"
          size="sm"
          icon={<Globe className="h-4 w-4 text-medical-600" />}
          onClick={toggleLanguage}
        >
          {t.common.languageLabel}
        </Button>
      </div>

      <div className="mx-auto w-full max-w-md">
        <div className="mb-7 text-center">
          <img
            src="/medcall-logo.png"
            alt={t.brand.name}
            className="mx-auto h-14 w-auto object-contain"
          />
          <p className="mt-2.5 text-sm font-semibold text-slate-600">{t.brand.tagline}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{t.auth.loginTitle}</h1>
              <p className="text-xs text-slate-500">{t.auth.loginSubtitle}</p>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
              <p className="font-bold">{t.auth.configErrorTitle}</p>
              <p className="mt-1 leading-relaxed">{t.auth.configErrorBody}</p>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <p className="leading-relaxed font-medium">{authError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <InputField
              id="admin-email"
              type="email"
              autoComplete="email"
              dir="ltr"
              label={t.auth.emailLabel}
              placeholder={t.auth.emailPlaceholder}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError('');
              }}
              error={emailError}
              disabled={!isSupabaseConfigured || submitting}
            />

            <InputField
              id="admin-password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
              label={t.auth.passwordLabel}
              placeholder={t.auth.passwordPlaceholder}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError('');
              }}
              error={passwordError}
              disabled={!isSupabaseConfigured || submitting}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="mt-2 w-full"
              loading={submitting}
              disabled={!isSupabaseConfigured}
              icon={<Lock className="h-4 w-4" />}
            >
              {submitting ? t.auth.signingIn : t.auth.signInButton}
            </Button>
          </form>

          <div className="mt-6 rounded-xl border border-medical-100 bg-medical-50/70 px-3.5 py-3 text-xs leading-relaxed text-medical-900">
            {t.auth.securityNotice}
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-slate-400">{t.brand.phaseLabel}</p>
      </div>
    </div>
  );
}
