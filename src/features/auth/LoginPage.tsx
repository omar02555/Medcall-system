import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileCheck2,
  Globe,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';
import {
  AmbientParticles,
  IsometricCubesCluster,
  MedcallBrandPattern,
} from '@/components/visual/MedcallVisuals';
import { useI18n } from '@/i18n/I18nContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const { lang, dir, t, toggleLanguage } = useI18n();
  const { signIn, authError, clearAuthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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

  const showcaseSteps =
    lang === 'ar'
      ? [
          {
            num: 1,
            label: 'تنظيم القوافل الطبية والمواعيد الذكية للأندية',
            icon: CalendarClock,
            active: true,
          },
          {
            num: 2,
            label: 'تسجيل اللاعبين واستيفاء الاستبيانات الطبية',
            icon: ClipboardCheck,
            active: false,
          },
          {
            num: 3,
            label: 'توليد شهادات PDF الرسمية وتقارير Excel الآمنة',
            icon: FileCheck2,
            active: false,
          },
        ]
      : [
          {
            num: 1,
            label: 'Organize Medical Campaigns & Smart Slots',
            icon: CalendarClock,
            active: true,
          },
          {
            num: 2,
            label: 'Player Registration & Medical Questionnaires',
            icon: ClipboardCheck,
            active: false,
          },
          {
            num: 3,
            label: 'Generate Official PDFs & Excel Reports',
            icon: FileCheck2,
            active: false,
          },
        ];

  return (
    <div className="medcall-auth-backdrop relative flex min-h-screen items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Split frame forced LTR at container level so the MEDCALL showcase panel stays on the LEFT matching reference screenshot */}
      <div
        dir="ltr"
        className="medcall-page-enter grid w-full max-w-6xl grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-10"
      >
        {/* LEFT SHOWCASE PANEL: MEDCALL Brand Aura, Logo, 3D Cubes & Step Pills */}
        <section
          aria-label="MEDCALL Brand Showcase"
          className="medcall-auth-showcase relative flex min-h-[380px] flex-col justify-between rounded-[28px] border border-[#2DBBC7]/25 p-7 sm:p-9 lg:col-span-6 lg:min-h-[640px] lg:p-11"
        >
          <MedcallBrandPattern tone="white" className="absolute inset-0 opacity-45" />
          <AmbientParticles count={6} />

          {/* Upper Ambient 3D Cube Accent & Orbital Glow */}
          <div className="relative z-10 flex items-start justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wider text-white/95 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#2DBBC7] shadow-[0_0_10px_#2DBBC7]" />
              <span>MEDCALL SYSTEM</span>
            </div>
            <IsometricCubesCluster compact className="hidden opacity-90 sm:block" />
          </div>

          {/* Center-Bottom Identity Stack matching reference screenshot proportions */}
          <div dir={dir} className="relative z-10 mt-8 flex flex-col items-center text-center">
            <div className="mb-4 inline-flex items-center justify-center rounded-2xl border border-white/35 bg-white/95 px-5 py-2.5 shadow-[0_14px_34px_-10px_rgba(45,187,199,0.55)]">
              <img
                src="/medcall-logo.png"
                alt={t.brand.name}
                className="h-10 w-auto object-contain sm:h-11"
              />
            </div>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#A5DFF0] uppercase">
              YOUR HEALTH IS OUR PRIORITY
            </p>

            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t.brand.tagline}
            </h2>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-300 sm:text-sm">
              {t.auth.loginSubtitle}
            </p>

            {/* 3 Vertical Workflow Pills matching reference UI card style */}
            <div className="mt-7 w-full max-w-sm space-y-2.5 text-start">
              {showcaseSteps.map((stepItem) => {
                const StepIcon = stepItem.icon;
                return (
                  <div
                    key={stepItem.num}
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-semibold transition-all duration-200 ${
                      stepItem.active
                        ? 'bg-white text-[#231F20] shadow-[0_12px_28px_-8px_rgba(45,187,199,0.55)]'
                        : 'border border-white/12 bg-white/[0.07] text-slate-200 backdrop-blur-md hover:border-[#2DBBC7]/35 hover:bg-white/[0.11]'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        stepItem.active
                          ? 'bg-[#217FB3] text-white'
                          : 'bg-white/12 text-[#6CD0DC]'
                      }`}
                    >
                      {stepItem.num}
                    </span>
                    <span className="flex-1 truncate">{stepItem.label}</span>
                    <StepIcon
                      className={`h-4 w-4 shrink-0 ${
                        stepItem.active ? 'text-[#217FB3]' : 'text-[#2DBBC7]/75'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Sleek Minimal Dark-Surface Admin Auth Form */}
        <section
          dir={dir}
          aria-label="Administrator Authentication"
          className="flex flex-col justify-between py-2 sm:px-6 lg:col-span-6 lg:px-10 lg:py-6"
        >
          {/* Top bar: Language Toggle & Protected Pill */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
              <ShieldCheck className="h-4 w-4 text-[#2DBBC7]" />
              <span>{t.auth.adminRoleBadge}</span>
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-all hover:border-[#2DBBC7]/50 hover:bg-white/[0.11] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DBBC7]"
            >
              <Globe className="h-3.5 w-3.5 text-[#2DBBC7]" />
              <span>{t.common.languageLabel}</span>
            </button>
          </div>

          {/* Centered Form Column matching reference screenshot spacing */}
          <div className="mx-auto my-8 w-full max-w-md lg:my-auto">
            <div className="mb-7 text-center">
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-[28px]">
                {t.auth.loginTitle}
              </h1>
              <p className="mt-2 text-sm text-slate-400">{t.auth.loginSubtitle}</p>
            </div>

            {!isSupabaseConfigured && (
              <div className="mb-5 rounded-xl border border-red-500/40 bg-red-950/50 p-3.5 text-xs text-red-200">
                <p className="font-bold">{t.auth.configErrorTitle}</p>
                <p className="mt-1 leading-relaxed">{t.auth.configErrorBody}</p>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/60 p-3.5 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <p className="leading-relaxed font-medium">{authError}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {/* Email Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.auth.emailLabel}
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  dir="ltr"
                  placeholder={t.auth.emailPlaceholder}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  disabled={!isSupabaseConfigured || submitting}
                  className={`h-11 w-full rounded-xl border bg-[#101D2A] px-3.5 text-sm text-white placeholder:text-slate-500 transition-all duration-200 focus:bg-[#132333] focus:outline-none focus:ring-3 ${
                    emailError
                      ? 'border-red-500/70 focus:border-red-400 focus:ring-red-500/20'
                      : 'border-white/12 hover:border-[#217FB3]/60 focus:border-[#2DBBC7] focus:ring-[#2DBBC7]/25'
                  }`}
                />
                {emailError && (
                  <p className="text-xs font-medium text-red-400" role="alert">
                    {emailError}
                  </p>
                )}
              </div>

              {/* Password Field with Visibility Toggle */}
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.auth.passwordLabel}
                </label>
                <div className="relative" dir="ltr">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder={t.auth.passwordPlaceholder}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    disabled={!isSupabaseConfigured || submitting}
                    className={`h-11 w-full rounded-xl border bg-[#101D2A] ps-3.5 pe-11 text-sm text-white placeholder:text-slate-500 transition-all duration-200 focus:bg-[#132333] focus:outline-none focus:ring-3 ${
                      passwordError
                        ? 'border-red-500/70 focus:border-red-400 focus:ring-red-500/20'
                        : 'border-white/12 hover:border-[#217FB3]/60 focus:border-[#2DBBC7] focus:ring-[#2DBBC7]/25'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 end-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-[#2DBBC7]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-xs font-medium text-red-400" role="alert">
                    {passwordError}
                  </p>
                )}
              </div>

              {/* High-Contrast Crisp Primary Button matching screenshot visual style */}
              <button
                type="submit"
                disabled={!isSupabaseConfigured || submitting}
                className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-[#231F20] shadow-[0_10px_28px_-8px_rgba(45,187,199,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E8F6FC] hover:shadow-[0_14px_34px_-6px_rgba(45,187,199,0.6)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DBBC7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060f18] disabled:pointer-events-none disabled:opacity-55"
              >
                {submitting ? (
                  <Spinner size="sm" className="!text-[#217FB3]" />
                ) : (
                  <Lock className="h-4 w-4 text-[#217FB3]" />
                )}
                <span>{submitting ? t.auth.signingIn : t.auth.signInButton}</span>
              </button>
            </form>

            <div className="mt-6 rounded-xl border border-[#2DBBC7]/20 bg-[#217FB3]/10 px-4 py-3 text-xs leading-relaxed text-[#A5DFF0]">
              {t.auth.securityNotice}
            </div>
          </div>

          <p className="text-center text-[11px] font-medium text-slate-500">
            {t.brand.phaseLabel}
          </p>
        </section>
      </div>
    </div>
  );
}
