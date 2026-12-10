import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  Clock,
  Globe,
  Lock,
  MapPin,
  ShieldAlert,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { InputField, SelectField } from '@/components/ui/Input';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import {
  IsometricCubesCluster,
  MedcallBrandPattern,
  MedcallHeroBanner,
} from '@/components/visual/MedcallVisuals';
import { PublicBookingConfirmationCard } from '@/features/publicBooking/PublicBookingConfirmationCard';
import {
  fetchPublicCampaignByToken,
  submitPublicBooking,
} from '@/features/publicBooking/publicBookingService';
import { MedicalQuestionnaireForm } from '@/features/questionnaires/MedicalQuestionnaireForm';
import { MedicalQuestionnaireSummary } from '@/features/questionnaires/MedicalQuestionnaireSummary';
import {
  QUESTIONNAIRE_VERSION_V1,
  createDefaultQuestionnaireAnswers,
  validateQuestionnaireAnswers,
} from '@/features/questionnaires/questionnaireSchema';
import { useI18n } from '@/i18n/I18nContext';
import {
  calculateAgeAtDate,
  formatCairoDateOnly,
  formatTimeDisplay,
  getCairoTodayIso,
  isValidContactPhone,
  isValidEgyptianNationalId,
  normalizeIdentityDoc,
} from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  IdentityDocumentType,
  PlayerGender,
  BookingWithDetails,
  PublicBookingConfirmation,
  PublicCampaignResponse,
  PublicSessionOption,
  PublicSlotOption,
  QuestionnaireAnswersV1,
  SportsLevel,
} from '@/types/domain';
import type { Json } from '@/types/database';

type BookingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const STEP_KEYS: readonly BookingStep[] = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function PublicBookingPage({ bookingToken }: { bookingToken: string }) {
  const { lang, dir, t, toggleLanguage } = useI18n();
  const pb = t.publicBooking;
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [campaignData, setCampaignData] = useState<PublicCampaignResponse | null>(null);

  const [step, setStep] = useState<BookingStep>(1);
  const [selectedSportId, setSelectedSportId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  // Player details preserved cleanly across step navigation
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<PlayerGender>('MALE');
  const [identityDocumentType, setIdentityDocumentType] =
    useState<IdentityDocumentType>('NATIONAL_ID');
  const [identityDocumentNumber, setIdentityDocumentNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [sportsLevel, setSportsLevel] = useState<SportsLevel>('COMPETITIVE');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('FATHER');
  const [honeypot, setHoneypot] = useState('');

  // Medical questionnaire & consents
  const [questionnaireAnswers, setQuestionnaireAnswers] = useState<QuestionnaireAnswersV1>(() =>
    createDefaultQuestionnaireAnswers(),
  );
  const [accuracyDeclaration, setAccuracyDeclaration] = useState(false);
  const [medicalDataConsent, setMedicalDataConsent] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);

  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<PublicBookingConfirmation | null>(null);
  const [confirmedBookingRecord, setConfirmedBookingRecord] = useState<BookingWithDetails | null>(
    null,
  );

  const loadCampaign = useCallback(async () => {
    if (!bookingToken) {
      setCampaignData({ available: false, reason: 'INVALID_OR_NOT_FOUND' });
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetchPublicCampaignByToken(bookingToken);
      setCampaignData(response);
    } catch (err) {
      setLoadError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [bookingToken, lang]);

  useEffect(() => {
    void loadCampaign();
  }, [loadCampaign]);

  const sports = campaignData?.sports ?? [];
  const sessions = campaignData?.sessions ?? [];

  const selectedSport = useMemo(
    () => sports.find((s) => s.id === selectedSportId) ?? null,
    [sports, selectedSportId],
  );

  const sportSessions = useMemo(
    () => sessions.filter((sess) => sess.sport_id === selectedSportId),
    [sessions, selectedSportId],
  );

  const availableDates = useMemo(() => {
    const map = new Map<
      string,
      { date: string; availableSlots: number; remainingCapacity: number }
    >();
    for (const sess of sportSessions) {
      const openSlots = sess.slots.filter((sl) => sl.status === 'AVAILABLE' && sl.remaining_capacity > 0);
      if (openSlots.length === 0) continue;
      const prev = map.get(sess.session_date) ?? {
        date: sess.session_date,
        availableSlots: 0,
        remainingCapacity: 0,
      };
      prev.availableSlots += openSlots.length;
      prev.remainingCapacity += openSlots.reduce((acc, sl) => acc + sl.remaining_capacity, 0);
      map.set(sess.session_date, prev);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [sportSessions]);

  const sessionsForSelectedDate: PublicSessionOption[] = useMemo(
    () => sportSessions.filter((sess) => sess.session_date === selectedDate),
    [sportSessions, selectedDate],
  );

  const selectedSession: PublicSessionOption | null = useMemo(
    () => sessionsForSelectedDate.find((sess) => sess.id === selectedSessionId) ?? null,
    [sessionsForSelectedDate, selectedSessionId],
  );

  const selectedSlot: PublicSlotOption | null = useMemo(
    () => selectedSession?.slots.find((sl) => sl.id === selectedSlotId) ?? null,
    [selectedSession, selectedSlotId],
  );

  const calculatedAge = useMemo(() => {
    if (!dateOfBirth || !selectedDate) return null;
    return calculateAgeAtDate(dateOfBirth, selectedDate);
  }, [dateOfBirth, selectedDate]);

  const isUnder18 = calculatedAge !== null && calculatedAge < 18;

  useEffect(() => {
    if (!isUnder18) {
      setGuardianConsent(false);
    }
  }, [isUnder18]);

  const stepLabels: Record<BookingStep, string> = {
    1: pb.steps.step1,
    2: pb.steps.step2,
    3: pb.steps.step3,
    4: pb.steps.step4,
    5: pb.steps.step5,
    6: pb.steps.step6,
    7: pb.steps.step7,
    8: pb.steps.step8,
  };

  const ForwardIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const validateStep4 = (): string | null => {
    if (!selectedSession || !selectedSlot) return pb.validation.selectSlot;
    if (selectedSlot.status !== 'AVAILABLE' || selectedSlot.remaining_capacity <= 0) {
      return pb.validation.selectSlot;
    }
    return null;
  };

  const validateStep5 = (): string | null => {
    if (fullName.trim().length < 3) return pb.validation.fullNameRequired;
    const today = getCairoTodayIso();
    if (!dateOfBirth || dateOfBirth < '1930-01-01' || dateOfBirth > today) {
      return pb.validation.dobRequired;
    }
    if (calculatedAge === null || calculatedAge < 3 || calculatedAge > 100) {
      return pb.validation.dobRequired;
    }
    const cleanDoc = normalizeIdentityDoc(identityDocumentNumber);
    if (cleanDoc.length < 4 || identityDocumentNumber.trim().length > 40) {
      return pb.validation.docNumberRequired;
    }
    if (
      identityDocumentType === 'NATIONAL_ID' &&
      !isValidEgyptianNationalId(identityDocumentNumber)
    ) {
      return pb.validation.nationalId14Digits;
    }
    if (!isValidContactPhone(phone)) {
      return pb.validation.phoneRequired;
    }
    if (isUnder18) {
      if (
        guardianName.trim().length < 3 ||
        !isValidContactPhone(guardianPhone) ||
        !guardianRelationship.trim()
      ) {
        return pb.validation.guardianRequired;
      }
    }
    return null;
  };

  const validateStep6 = (): string | null => {
    return validateQuestionnaireAnswers(
      questionnaireAnswers,
      {
        requireConsents: true,
        isUnder18,
        accuracyDeclaration,
        medicalDataConsent,
        guardianConsent,
      },
      t,
    );
  };

  const handleNext = () => {
    setStepError(null);
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!selectedSportId) {
        setStepError(pb.validation.selectSport);
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      if (!selectedDate) {
        setStepError(pb.validation.selectDate);
        return;
      }
      setStep(4);
      return;
    }
    if (step === 4) {
      const err = validateStep4();
      if (err) {
        setStepError(err);
        return;
      }
      setStep(5);
      return;
    }
    if (step === 5) {
      const err = validateStep5();
      if (err) {
        setStepError(err);
        return;
      }
      setStep(6);
      return;
    }
    if (step === 6) {
      const err = validateStep6();
      if (err) {
        setStepError(err);
        return;
      }
      setStep(7);
    }
  };

  const handleSubmit = async () => {
    setStepError(null);
    const s4Err = validateStep4();
    if (s4Err) {
      setStep(4);
      setStepError(s4Err);
      return;
    }
    const s5Err = validateStep5();
    if (s5Err) {
      setStep(5);
      setStepError(s5Err);
      return;
    }
    const s6Err = validateStep6();
    if (s6Err) {
      setStep(6);
      setStepError(s6Err);
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicBooking({
        bookingToken,
        sessionId: selectedSessionId,
        slotId: selectedSlotId,
        fullName,
        dateOfBirth,
        gender,
        identityDocumentType,
        identityDocumentNumber,
        phone,
        sportsLevel,
        guardianName: isUnder18 || guardianName.trim() ? guardianName : undefined,
        guardianPhone: isUnder18 || guardianPhone.trim() ? guardianPhone : undefined,
        guardianRelationship:
          isUnder18 || guardianName.trim() ? guardianRelationship : undefined,
        questionnaireAnswers,
        accuracyDeclaration,
        medicalDataConsent,
        guardianConsent: isUnder18 ? guardianConsent : false,
        questionnaireVersion: QUESTIONNAIRE_VERSION_V1,
        honeypot,
      });

      // Resolve exact 1-based sequential booking number (1, 2, 3...) within this campaign
      const preBookedTotal = (campaignData?.sessions ?? []).reduce(
        (sum, sess) =>
          sum + (sess.slots ?? []).reduce((sSum, sl) => sSum + (sl.booked_count ?? 0), 0),
        0,
      );
      let sequentialNumber = preBookedTotal + 1;
      try {
        const refreshed = await fetchPublicCampaignByToken(bookingToken);
        const postBookedTotal = (refreshed?.sessions ?? []).reduce(
          (sum, sess) =>
            sum + (sess.slots ?? []).reduce((sSum, sl) => sSum + (sl.booked_count ?? 0), 0),
          0,
        );
        if (postBookedTotal >= 1) {
          sequentialNumber = postBookedTotal;
        }
      } catch {
        // Fallback to preBookedTotal + 1
      }

      const displayReference = /^\d+$/.test(result.booking_reference)
        ? result.booking_reference
        : String(sequentialNumber);

      const normalizedConfirmation = {
        ...result,
        booking_reference: displayReference,
      };
      setConfirmation(normalizedConfirmation);

      const nowIso = new Date().toISOString();
      const campaignInfo = campaignData?.campaign;
      const medicalLevel =
        result.medical_level ?? campaignInfo?.medical_level ?? 'LEVEL_2';

      if (campaignInfo) {
        const record: BookingWithDetails = {
          id: result.booking_reference,
          booking_reference: displayReference,
          campaign_id: campaignInfo.id ?? '',
          club_id: '',
          sport_id: selectedSportId,
          session_id: selectedSessionId,
          slot_id: selectedSlotId,
          player_id: `local-player-${result.booking_reference}`,
          age_at_examination: result.age_at_examination ?? calculatedAge ?? 0,
          sports_level: result.sports_level ?? sportsLevel,
          status: 'CONFIRMED',
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
          created_at: nowIso,
          updated_at: nowIso,
          player: {
            id: `local-player-${result.booking_reference}`,
            player_code: '',
            full_name: fullName.trim(),
            date_of_birth: dateOfBirth,
            gender,
            identity_document_type: identityDocumentType,
            identity_document_number: identityDocumentNumber.trim(),
            identity_document_normalized: identityDocumentNumber.trim(),
            phone: phone.trim(),
            sports_level: sportsLevel,
            guardian_name: isUnder18 ? guardianName.trim() : null,
            guardian_phone: isUnder18 ? guardianPhone.trim() : null,
            guardian_relationship: isUnder18 ? guardianRelationship : null,
            potential_duplicate_flag: false,
            potential_duplicate_notes: null,
            created_at: nowIso,
            updated_at: nowIso,
          },
          club: {
            id: '',
            club_name: campaignInfo.club_name,
            club_code: campaignInfo.club_code ?? '',
          },
          campaign: {
            id: campaignInfo.id ?? '',
            campaign_name: campaignInfo.campaign_name,
            campaign_code: campaignInfo.campaign_code ?? '',
            location: campaignInfo.location,
            status: 'ACTIVE',
            medical_level: medicalLevel,
          },
          sport: {
            id: selectedSportId,
            sport_name_ar: selectedSport?.sport_name_ar ?? result.sport_name_ar,
            sport_name_en: selectedSport?.sport_name_en ?? result.sport_name_en,
            sport_code: selectedSport?.sport_code ?? '',
          },
          session: {
            id: selectedSessionId,
            session_date: selectedSession?.session_date ?? result.session_date,
            start_time: selectedSession?.start_time ?? result.start_time,
            end_time: selectedSession?.end_time ?? result.end_time,
            status: 'OPEN',
          },
          slot: {
            id: selectedSlotId,
            start_time: selectedSlot?.start_time ?? result.start_time,
            end_time: selectedSlot?.end_time ?? result.end_time,
            capacity: selectedSlot?.capacity ?? 1,
            booked_count: selectedSlot?.booked_count ?? 1,
            status: selectedSlot?.status ?? 'AVAILABLE',
          },
          questionnaire: {
            id: `local-${result.booking_reference}`,
            booking_id: result.booking_reference,
            answers: questionnaireAnswers as unknown as Json,
            accuracy_declaration: accuracyDeclaration,
            medical_data_consent: medicalDataConsent,
            guardian_consent: isUnder18 ? guardianConsent : false,
            questionnaire_version: QUESTIONNAIRE_VERSION_V1,
            submitted_at: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          },
        };
        setConfirmedBookingRecord(record);
      }

      setStep(8);
      showToast('success', pb.confirmationTitle);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message.toUpperCase() : '';
      const friendly = mapSupabaseError(err, lang);
      setStepError(friendly);
      showToast('error', friendly);

      if (
        rawMessage.includes('SLOT_FULL') ||
        rawMessage.includes('SESSION_UNAVAILABLE') ||
        rawMessage.includes('SLOT_CLOSED') ||
        rawMessage.includes('SLOT_NOT_FOUND')
      ) {
        setSelectedSlotId('');
        await loadCampaign();
        setStep(4);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAnother = async () => {
    setConfirmation(null);
    setConfirmedBookingRecord(null);
    setSelectedSportId('');
    setSelectedDate('');
    setSelectedSessionId('');
    setSelectedSlotId('');
    setFullName('');
    setDateOfBirth('');
    setGender('MALE');
    setIdentityDocumentType('NATIONAL_ID');
    setIdentityDocumentNumber('');
    setPhone('');
    setSportsLevel('COMPETITIVE');
    setGuardianName('');
    setGuardianPhone('');
    setGuardianRelationship('FATHER');
    setQuestionnaireAnswers(createDefaultQuestionnaireAnswers());
    setAccuracyDeclaration(false);
    setMedicalDataConsent(false);
    setGuardianConsent(false);
    setStepError(null);
    setStep(1);
    await loadCampaign();
  };

  if (loading) {
    return <FullPageLoader label={pb.loadingCampaign} />;
  }

  return (
    <div
      className="medcall-atmosphere-bg relative min-h-screen overflow-x-clip pb-14 print:bg-white print:pb-0"
      dir={dir}
    >
      <MedcallBrandPattern
        tone="subtle"
        className="pointer-events-none fixed inset-0 z-0 opacity-35 print:hidden"
      />

      {/* Clean Glassmorphic Public Header */}
      <header className="sticky top-0 z-30 border-b border-[#217FB3]/12 bg-white/88 backdrop-blur-md print:static print:border-b print:bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3.5">
            <img
              src="/medcall-logo.png"
              alt={t.brand.name}
              className="h-9 w-auto shrink-0 object-contain sm:h-10"
            />
            <div className="border-s border-[#217FB3]/15 ps-3">
              <p className="text-sm font-bold text-[#172B3A]">
                {campaignData?.campaign?.club_name ?? t.brand.tagline}
              </p>
              <p className="text-xs text-slate-500">
                {campaignData?.campaign?.campaign_name ?? pb.brandSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#217FB3]/20 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#075B87] transition-all hover:border-[#2DBBC7]/50 hover:bg-[#E8F6FC]/60 print:hidden"
          >
            <Globe className="h-3.5 w-3.5 text-[#217FB3]" />
            {t.common.languageLabel}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto mt-6 max-w-4xl px-4 sm:px-6">
        {loadError && (
          <Card className="border-red-200">
            <CardContent className="flex flex-col items-center py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold text-slate-900">{pb.unavailableTitle}</h1>
              <p className="mt-2 max-w-md text-sm text-slate-600">{loadError}</p>
            </CardContent>
          </Card>
        )}

        {!loadError && campaignData && !campaignData.available && (
          <Card className="relative overflow-hidden border-[#217FB3]/20">
            <MedcallBrandPattern tone="subtle" className="absolute inset-0 opacity-40" />
            <CardContent className="relative z-10 flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex items-center gap-3">
                <IsometricCubesCluster compact className="hidden sm:block" />
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600 shadow-xs">
                  <ShieldAlert className="h-7 w-7" />
                </div>
              </div>
              <h1 className="text-xl font-extrabold text-[#172B3A]">{pb.unavailableTitle}</h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
                {campaignData.reason === 'INVALID_OR_NOT_FOUND'
                  ? pb.invalidTokenDesc
                  : campaignData.reason === 'NO_AVAILABLE_SLOTS'
                    ? pb.noAvailableSlotsDesc
                    : pb.campaignClosedDesc}
              </p>
              {campaignData.campaign && (
                <div className="mt-6 w-full max-w-md rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-start text-xs text-slate-700">
                  <p className="font-bold text-slate-900">{campaignData.campaign.campaign_name}</p>
                  <p className="mt-1">{campaignData.campaign.club_name}</p>
                  <p className="mt-1">
                    {formatCairoDateOnly(campaignData.campaign.start_date, lang)} —{' '}
                    {formatCairoDateOnly(campaignData.campaign.end_date, lang)}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!loadError && campaignData?.available && campaignData.campaign && (
          <div className="space-y-5">
            {/* Stepper Progress */}
            {step < 8 && (
              <nav
                aria-label="Booking progress"
                className="medcall-glass-card overflow-x-auto rounded-2xl p-3 print:hidden"
              >
                <ol className="flex min-w-[600px] items-center justify-between gap-2">
                  {STEP_KEYS.filter((s) => s < 8).map((item) => {
                    const isActive = step === item;
                    const isCompleted = step > item;
                    return (
                      <li key={item} className="flex flex-1 items-center gap-2">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all ${
                            isActive
                              ? 'bg-gradient-to-br from-[#217FB3] to-[#2DBBC7] text-white shadow-[0_4px_12px_rgba(45,187,199,0.45)]'
                              : isCompleted
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#E8F6FC] text-slate-500'
                          }`}
                        >
                          {isCompleted ? <Check className="h-3.5 w-3.5" /> : item}
                        </span>
                        <span
                          className={`truncate text-xs font-semibold transition-colors ${
                            isActive
                              ? 'text-[#075B87]'
                              : isCompleted
                                ? 'text-[#172B3A]'
                                : 'text-slate-400'
                          }`}
                        >
                          {stepLabels[item]}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </nav>
            )}

            {stepError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 print:hidden"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <span>{stepError}</span>
              </div>
            )}

            {/* Anti-spam hidden honeypot */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="medcall-hp-website">Website</label>
              <input
                id="medcall-hp-website"
                name="website_url"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {/* STEP 1: Campaign Overview */}
            {step === 1 && (
              <div className="medcall-page-enter space-y-5">
                <MedcallHeroBanner
                  eyebrow={campaignData.campaign.club_name}
                  title={campaignData.campaign.campaign_name}
                  subtitle={campaignData.campaign.description ?? undefined}
                  badge={
                    <div className="flex flex-wrap items-center gap-2">
                      {campaignData.campaign.campaign_code && (
                        <span
                          dir="ltr"
                          className="rounded-lg border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-xs font-bold text-white"
                        >
                          {campaignData.campaign.campaign_code}
                        </span>
                      )}
                      <span className="rounded-lg border border-cyan-200/40 bg-cyan-500/25 px-2.5 py-0.5 text-xs font-semibold text-white">
                        {t.campaigns.medicalLevels[
                          campaignData.campaign.medical_level ?? 'LEVEL_2'
                        ]}
                      </span>
                    </div>
                  }
                  showCubes
                />

                <Card>
                  <CardContent className="space-y-6 p-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="medcall-stat-card rounded-xl p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                          <CalendarDays className="h-4 w-4 text-[#217FB3]" />
                          <span>{pb.campaignPeriodLabel}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-[#172B3A]">
                          {formatCairoDateOnly(campaignData.campaign.start_date, lang)} —{' '}
                          {formatCairoDateOnly(campaignData.campaign.end_date, lang)}
                        </p>
                      </div>

                      <div className="medcall-stat-card rounded-xl p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                          <MapPin className="h-4 w-4 text-[#217FB3]" />
                          <span>{pb.locationLabel}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-[#172B3A]">
                          {campaignData.campaign.location || '—'}
                        </p>
                      </div>

                      <div className="medcall-stat-card rounded-xl p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                          <Trophy className="h-4 w-4 text-[#217FB3]" />
                          <span>{pb.availableSportsCount}</span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-[#172B3A]">
                          {sports.length} {t.dashboard.sportsCountSuffix}
                        </p>
                      </div>
                    </div>

                    <p className="flex items-center gap-2 rounded-xl border border-[#2DBBC7]/30 bg-[#E8F6FC]/75 px-4 py-3 text-xs font-medium text-[#075B87]">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#217FB3]" />
                      <span>{pb.clubLockedHint}</span>
                    </p>

                    <div className="flex justify-end">
                      <Button size="lg" onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                        {pb.startCampaignBooking}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* STEP 2: Sport Selection */}
            {step === 2 && (
              <Card>
                <CardContent className="space-y-5 p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{pb.selectSportTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">{pb.selectSportSubtitle}</p>
                  </div>

                  {sports.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                      {pb.noSportsAvailable}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {sports.map((sport) => {
                        const active = selectedSportId === sport.id;
                        const sportSlotsLeft = sessions
                          .filter((sess) => sess.sport_id === sport.id)
                          .reduce(
                            (acc, sess) =>
                              acc +
                              sess.slots
                                .filter((sl) => sl.status === 'AVAILABLE')
                                .reduce((sum, sl) => sum + sl.remaining_capacity, 0),
                            0,
                          );
                        return (
                          <button
                            key={sport.id}
                            type="button"
                            onClick={() => {
                              if (selectedSportId !== sport.id) {
                                setSelectedSportId(sport.id);
                                setSelectedDate('');
                                setSelectedSessionId('');
                                setSelectedSlotId('');
                              }
                              setStepError(null);
                            }}
                            className={`flex items-center justify-between rounded-xl border p-4 text-start transition-all ${
                              active
                                ? 'border-medical-600 bg-medical-50 ring-2 ring-medical-200'
                                : 'border-slate-200 bg-white hover:border-medical-300 hover:bg-slate-50/70'
                            }`}
                          >
                            <div>
                              <p className="text-base font-bold text-slate-900">
                                {lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {lang === 'ar' ? sport.sport_name_en : sport.sport_name_ar}
                              </p>
                            </div>
                            <Badge variant="success">
                              {pb.remainingSeatsBadge.replace('{count}', String(sportSlotsLeft))}
                            </Badge>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={() => setStep(1)}>
                      {pb.prevStep}
                    </Button>
                    <Button onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                      {pb.nextStep}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* STEP 3: Examination Date Selection */}
            {step === 3 && (
              <Card>
                <CardContent className="space-y-5 p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{pb.selectDateTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {pb.selectDateSubtitle.replace(
                        '{sport}',
                        selectedSport
                          ? lang === 'ar'
                            ? selectedSport.sport_name_ar
                            : selectedSport.sport_name_en
                          : '',
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {availableDates.map((d) => {
                      const active = selectedDate === d.date;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onClick={() => {
                            if (selectedDate !== d.date) {
                              setSelectedDate(d.date);
                              setSelectedSessionId('');
                              setSelectedSlotId('');
                            }
                            setStepError(null);
                          }}
                          className={`rounded-xl border p-4 text-start transition-all ${
                            active
                              ? 'border-medical-600 bg-medical-50 ring-2 ring-medical-200'
                              : 'border-slate-200 bg-white hover:border-medical-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                            <CalendarDays className="h-4 w-4 text-medical-600" />
                            <span>{formatCairoDateOnly(d.date, lang)}</span>
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <Badge variant="medical">
                              {pb.availableSlotsBadge.replace('{count}', String(d.availableSlots))}
                            </Badge>
                            <Badge variant="success">
                              {pb.remainingSeatsBadge.replace('{count}', String(d.remainingCapacity))}
                            </Badge>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={() => setStep(2)}>
                      {pb.prevStep}
                    </Button>
                    <Button onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                      {pb.nextStep}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* STEP 4: Appointment Slot Selection */}
            {step === 4 && (
              <Card>
                <CardContent className="space-y-5 p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{pb.selectSlotTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatCairoDateOnly(selectedDate, lang)} — {pb.selectSlotSubtitle}
                    </p>
                  </div>

                  <div className="space-y-5">
                    {sessionsForSelectedDate.map((sess) => (
                      <div key={sess.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700">
                            {pb.slotHoursRange}:{' '}
                            <span dir="ltr">
                              {formatTimeDisplay(sess.start_time, lang)} -{' '}
                              {formatTimeDisplay(sess.end_time, lang)}
                            </span>
                          </span>
                          <Badge variant="medical">
                            {lang === 'ar' ? sess.sport_name_ar : sess.sport_name_en}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {sess.slots.map((slot) => {
                            const isFull =
                              slot.status === 'FULL' || slot.remaining_capacity <= 0;
                            const isSelected = selectedSlotId === slot.id && !isFull;

                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={isFull}
                                onClick={() => {
                                  setSelectedSessionId(sess.id);
                                  setSelectedSlotId(slot.id);
                                  setStepError(null);
                                }}
                                className={`rounded-xl border p-3.5 text-start transition-all ${
                                  isFull
                                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-65'
                                    : isSelected
                                      ? 'border-medical-600 bg-medical-50 ring-2 ring-medical-200'
                                      : 'border-slate-200 bg-white hover:border-medical-300'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    dir="ltr"
                                    className="flex items-center gap-1.5 text-sm font-bold text-slate-900"
                                  >
                                    <Clock className="h-4 w-4 text-medical-600" />
                                    {formatTimeDisplay(slot.start_time, lang)} -{' '}
                                    {formatTimeDisplay(slot.end_time, lang)}
                                  </span>
                                  <Badge variant={isFull ? 'danger' : 'success'}>
                                    {isFull ? pb.slotFullBadge : pb.slotAvailableBadge}
                                  </Badge>
                                </div>
                                <p className="mt-2 text-xs text-slate-600">
                                  {pb.slotCapacityInfo
                                    .replace('{remaining}', String(slot.remaining_capacity))
                                    .replace('{capacity}', String(slot.capacity))
                                    .replace('{booked}', String(slot.booked_count))}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={() => setStep(3)}>
                      {pb.prevStep}
                    </Button>
                    <Button onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                      {pb.nextStep}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* STEP 5: Player Personal & Guardian Info */}
            {step === 5 && (
              <Card>
                <CardContent className="space-y-5 p-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{pb.playerFormTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">{pb.playerFormSubtitle}</p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <InputField
                        id="pb-full-name"
                        label={pb.fullNameLabel}
                        requiredLabel={t.common.requiredField}
                        placeholder={pb.fullNamePlaceholder}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                      />
                    </div>

                    <InputField
                      id="pb-dob"
                      type="date"
                      label={pb.dateOfBirthLabel}
                      requiredLabel={t.common.requiredField}
                      max={getCairoTodayIso()}
                      min="1930-01-01"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                    />

                    <SelectField
                      id="pb-gender"
                      label={pb.genderLabel}
                      requiredLabel={t.common.requiredField}
                      value={gender}
                      onChange={(e) => setGender(e.target.value as PlayerGender)}
                    >
                      <option value="MALE">{pb.genders.MALE}</option>
                      <option value="FEMALE">{pb.genders.FEMALE}</option>
                    </SelectField>

                    {calculatedAge !== null && (
                      <div
                        className={`sm:col-span-2 rounded-xl border px-4 py-3 text-xs ${
                          isUnder18
                            ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        }`}
                      >
                        <p className="font-bold">
                          {pb.calculatedAgeNotice
                            .replace('{date}', formatCairoDateOnly(selectedDate, lang))
                            .replace('{age}', String(calculatedAge))}
                        </p>
                        <p className="mt-1">{isUnder18 ? pb.underageNotice : pb.adultNotice}</p>
                      </div>
                    )}

                    <SelectField
                      id="pb-doc-type"
                      label={pb.identityDocTypeLabel}
                      requiredLabel={t.common.requiredField}
                      value={identityDocumentType}
                      onChange={(e) =>
                        setIdentityDocumentType(e.target.value as IdentityDocumentType)
                      }
                    >
                      <option value="NATIONAL_ID">{pb.docTypes.NATIONAL_ID}</option>
                      <option value="BIRTH_CERTIFICATE">{pb.docTypes.BIRTH_CERTIFICATE}</option>
                      <option value="PASSPORT">{pb.docTypes.PASSPORT}</option>
                      <option value="OTHER">{pb.docTypes.OTHER}</option>
                    </SelectField>

                    <InputField
                      id="pb-doc-number"
                      label={pb.identityDocNumberLabel}
                      requiredLabel={t.common.requiredField}
                      hint={
                        identityDocumentType === 'NATIONAL_ID'
                          ? pb.nationalIdHint
                          : pb.otherDocHint
                      }
                      dir="ltr"
                      value={identityDocumentNumber}
                      onChange={(e) => setIdentityDocumentNumber(e.target.value)}
                    />

                    <InputField
                      id="pb-phone"
                      type="tel"
                      dir="ltr"
                      label={pb.phoneLabel}
                      requiredLabel={t.common.requiredField}
                      placeholder={pb.phonePlaceholder}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />

                    <SelectField
                      id="pb-sports-level"
                      label={pb.sportsLevelLabel}
                      requiredLabel={t.common.requiredField}
                      value={sportsLevel}
                      onChange={(e) => setSportsLevel(e.target.value as SportsLevel)}
                    >
                      <option value="RECREATIONAL">{pb.sportsLevels.RECREATIONAL}</option>
                      <option value="COMPETITIVE">{pb.sportsLevels.COMPETITIVE}</option>
                      <option value="PROFESSIONAL">{pb.sportsLevels.PROFESSIONAL}</option>
                    </SelectField>
                  </div>

                  {/* Guardian Block (Mandatory under 18, optional otherwise) */}
                  <div
                    className={`rounded-xl border p-4 ${
                      isUnder18
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                      <UserCheck className="h-4.5 w-4.5 text-medical-600" />
                      <span>{isUnder18 ? pb.guardianSectionTitle : pb.guardianOptionalTitle}</span>
                    </h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <InputField
                        id="pb-guardian-name"
                        label={pb.guardianNameLabel}
                        requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                      />
                      <InputField
                        id="pb-guardian-phone"
                        type="tel"
                        dir="ltr"
                        label={pb.guardianPhoneLabel}
                        requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
                        value={guardianPhone}
                        onChange={(e) => setGuardianPhone(e.target.value)}
                      />
                      <SelectField
                        id="pb-guardian-rel"
                        label={pb.guardianRelationshipLabel}
                        requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
                        value={guardianRelationship}
                        onChange={(e) => setGuardianRelationship(e.target.value)}
                      >
                        <option value="FATHER">{pb.relationships.FATHER}</option>
                        <option value="MOTHER">{pb.relationships.MOTHER}</option>
                        <option value="BROTHER">{pb.relationships.BROTHER}</option>
                        <option value="SISTER">{pb.relationships.SISTER}</option>
                        <option value="LEGAL_GUARDIAN">{pb.relationships.LEGAL_GUARDIAN}</option>
                        <option value="OTHER">{pb.relationships.OTHER}</option>
                      </SelectField>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                    <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={() => setStep(4)}>
                      {pb.prevStep}
                    </Button>
                    <Button onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                      {pb.nextStep}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* STEP 6: Medical Questionnaire */}
            {step === 6 && (
              <div className="space-y-4">
                <MedicalQuestionnaireForm
                  answers={questionnaireAnswers}
                  onChange={setQuestionnaireAnswers}
                  showConsents={true}
                  isUnder18={isUnder18}
                  accuracyDeclaration={accuracyDeclaration}
                  medicalDataConsent={medicalDataConsent}
                  guardianConsent={guardianConsent}
                  onAccuracyChange={setAccuracyDeclaration}
                  onMedicalConsentChange={setMedicalDataConsent}
                  onGuardianConsentChange={setGuardianConsent}
                />

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
                  <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={() => setStep(5)}>
                    {pb.prevStep}
                  </Button>
                  <Button onClick={handleNext} icon={<ForwardIcon className="h-4 w-4" />}>
                    {pb.nextStep}
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 7: Review & Edit */}
            {step === 7 && (
              <div className="space-y-5">
                <Card>
                  <CardContent className="space-y-5 p-6">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{pb.reviewTitle}</h2>
                      <p className="mt-1 text-xs text-slate-500">{pb.reviewSubtitle}</p>
                    </div>

                    {/* Appointment Summary */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <Building2 className="h-4 w-4 text-medical-600" />
                          {pb.steps.step4}
                        </span>
                        <Button size="sm" variant="outline" onClick={() => setStep(4)}>
                          {pb.editAppointmentBtn}
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
                        <p>
                          <strong>{t.campaigns.columns.club}:</strong> {campaignData.campaign.club_name}
                        </p>
                        <p>
                          <strong>{t.campaigns.columns.campaign}:</strong>{' '}
                          {campaignData.campaign.campaign_name}
                        </p>
                        <p>
                          <strong>{t.campaigns.sessions.sportLabel}:</strong>{' '}
                          {selectedSport
                            ? lang === 'ar'
                              ? selectedSport.sport_name_ar
                              : selectedSport.sport_name_en
                            : '—'}
                        </p>
                        <p>
                          <strong>{t.campaigns.sessions.dateLabel}:</strong>{' '}
                          {formatCairoDateOnly(selectedDate, lang)}
                        </p>
                        {selectedSlot && (
                          <p>
                            <strong>{t.bookings.columns.slotTime}:</strong>{' '}
                            <span dir="ltr">
                              {formatTimeDisplay(selectedSlot.start_time, lang)} -{' '}
                              {formatTimeDisplay(selectedSlot.end_time, lang)}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Player Summary */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <UserCheck className="h-4 w-4 text-medical-600" />
                          {pb.steps.step5}
                        </span>
                        <Button size="sm" variant="outline" onClick={() => setStep(5)}>
                          {pb.editPlayerBtn}
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
                        <p>
                          <strong>{pb.fullNameLabel}:</strong> {fullName}
                        </p>
                        <p>
                          <strong>{pb.dateOfBirthLabel}:</strong> {formatCairoDateOnly(dateOfBirth, lang)} (
                          {calculatedAge})
                        </p>
                        <p>
                          <strong>{pb.genderLabel}:</strong> {pb.genders[gender]}
                        </p>
                        <p>
                          <strong>{pb.identityDocNumberLabel}:</strong>{' '}
                          {pb.docTypes[identityDocumentType]} —{' '}
                          <span dir="ltr" className="font-mono">
                            {identityDocumentNumber}
                          </span>
                        </p>
                        <p>
                          <strong>{pb.phoneLabel}:</strong>{' '}
                          <span dir="ltr" className="font-mono">
                            {phone}
                          </span>
                        </p>
                        <p>
                          <strong>{pb.sportsLevelLabel}:</strong> {pb.sportsLevels[sportsLevel]}
                        </p>
                        {(isUnder18 || guardianName.trim()) && (
                          <p className="sm:col-span-2">
                            <strong>{pb.guardianNameLabel}:</strong> {guardianName} —{' '}
                            <span dir="ltr" className="font-mono">
                              {guardianPhone}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Questionnaire Summary */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900">{pb.steps.step6}</h3>
                        <Button size="sm" variant="outline" onClick={() => setStep(6)}>
                          {pb.editQuestionnaireBtn}
                        </Button>
                      </div>
                      <MedicalQuestionnaireSummary
                        rawAnswers={questionnaireAnswers}
                        accuracyDeclaration={accuracyDeclaration}
                        medicalDataConsent={medicalDataConsent}
                        guardianConsent={guardianConsent}
                        isUnder18={isUnder18}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <Button
                        variant="outline"
                        icon={<BackIcon className="h-4 w-4" />}
                        disabled={submitting}
                        onClick={() => setStep(6)}
                      >
                        {pb.prevStep}
                      </Button>
                      <Button
                        size="lg"
                        variant="primary"
                        loading={submitting}
                        onClick={handleSubmit}
                      >
                        {submitting ? pb.submittingBooking : pb.submitBooking}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* STEP 8: Confirmation */}
            {step === 8 && confirmation && (
              <PublicBookingConfirmationCard
                confirmation={confirmation}
                bookingRecord={confirmedBookingRecord}
                onBookAnother={handleBookAnother}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
