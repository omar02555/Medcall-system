import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import {
  clearPlayerDuplicateFlag,
  fetchPlayerProfile,
} from '@/features/players/playersService';
import { MedicalQuestionnaireSummary } from '@/features/questionnaires/MedicalQuestionnaireSummary';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  IdentityDocumentType,
  Player,
  PlayerBookingSummary,
  PlayerGender,
  SportsLevel,
} from '@/types/domain';

export function PlayerProfilePage({
  playerId,
  onBack,
}: {
  playerId: string;
  onBack: () => void;
}) {
  const { lang, dir, t } = useI18n();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [player, setPlayer] = useState<Player | null>(null);
  const [bookings, setBookings] = useState<PlayerBookingSummary[]>([]);
  const [confirmClearDuplicate, setConfirmClearDuplicate] = useState(false);
  const [clearingFlag, setClearingFlag] = useState(false);
  const [inspectingBooking, setInspectingBooking] = useState<PlayerBookingSummary | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchPlayerProfile(playerId);
      setPlayer(data.player);
      setBookings(data.bookings);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [playerId, lang, showToast]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleClearDuplicateFlag = async () => {
    if (!player) return;
    setClearingFlag(true);
    try {
      await clearPlayerDuplicateFlag(player.id);
      showToast('success', t.players.duplicateClearedSuccess);
      setConfirmClearDuplicate(false);
      await loadProfile();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setClearingFlag(false);
    }
  };

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  if (!player) {
    return (
      <div className="space-y-4">
        <Button variant="outline" icon={<BackIcon className="h-4 w-4" />} onClick={onBack}>
          {t.players.backToPlayersList}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow={t.players.profileTitle}
        title={player.full_name}
        badge={
          <span
            dir="ltr"
            className="rounded-lg border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-xs font-bold text-white"
          >
            {player.player_code}
          </span>
        }
        showCubes={false}
        actions={
          <Button
            size="sm"
            variant="outline"
            className="!border-white/30 !bg-white/15 !text-white hover:!bg-white/25"
            icon={<BackIcon className="h-4 w-4" />}
            onClick={onBack}
          >
            {t.players.backToPlayersList}
          </Button>
        }
      />

      {/* Duplicate Warning Banner */}
      {player.potential_duplicate_flag && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-bold">{t.players.duplicateWarningTitle}</p>
              {player.potential_duplicate_notes && (
                <p className="mt-1 text-xs text-amber-800">{player.potential_duplicate_notes}</p>
              )}
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<CheckCircle2 className="h-4 w-4" />}
            onClick={() => setConfirmClearDuplicate(true)}
          >
            {t.players.clearDuplicateFlagBtn}
          </Button>
        </div>
      )}

      {/* Personal Info Card */}
      <Card>
        <CardHeader
          title={t.players.personalInfoCard}
          action={<User className="h-5 w-5 text-medical-600" />}
        />
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">{t.publicBooking.dateOfBirthLabel}</p>
            <p className="mt-0.5 font-bold text-slate-900">
              {formatCairoDateOnly(player.date_of_birth, lang)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.publicBooking.genderLabel}</p>
            <p className="mt-0.5 font-bold text-slate-900">
              {t.publicBooking.genders[player.gender as PlayerGender]}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.publicBooking.identityDocTypeLabel}</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {
                t.publicBooking.docTypes[
                  player.identity_document_type as IdentityDocumentType
                ]
              }
            </p>
            <p dir="ltr" className="font-mono text-xs text-slate-600">
              {player.identity_document_number}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.publicBooking.phoneLabel}</p>
            <p dir="ltr" className="mt-0.5 font-mono font-bold text-slate-900">
              {player.phone}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{t.publicBooking.sportsLevelLabel}</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {t.publicBooking.sportsLevels[player.sports_level as SportsLevel]}
            </p>
          </div>
          {player.guardian_name && (
            <div className="sm:col-span-3">
              <p className="text-xs text-slate-500">{t.publicBooking.guardianNameLabel}</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {player.guardian_name} —{' '}
                <span dir="ltr" className="font-mono">
                  {player.guardian_phone}
                </span>{' '}
                ({player.guardian_relationship})
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Historical Multi-Club Bookings & 1:1 Questionnaires */}
      <Card>
        <CardHeader
          title={t.players.bookingHistoryCard}
          subtitle={t.players.preservedAcrossCampaignsHint}
          action={<ClipboardList className="h-5 w-5 text-medical-600" />}
        />
        <CardContent className="space-y-3">
          {bookings.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              {t.players.noPlayerBookings}
            </p>
          ) : (
            bookings.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className="rounded-md bg-medical-50 px-2 py-0.5 font-mono text-xs font-bold text-medical-700"
                    >
                      {b.booking_reference}
                    </span>
                    <Badge variant={b.status === 'CONFIRMED' ? 'success' : 'danger'}>
                      {t.bookings.statuses[b.status as 'CONFIRMED' | 'CANCELLED']}
                    </Badge>
                    <span className="text-sm font-bold text-slate-900">{b.club.club_name}</span>
                    <span className="text-xs text-slate-500">• {b.campaign.campaign_name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5 text-medical-600" />
                      {formatCairoDateOnly(b.session.session_date, lang)}
                    </span>
                    <span dir="ltr" className="font-mono">
                      {formatTimeDisplay(b.slot.start_time, lang)} -{' '}
                      {formatTimeDisplay(b.slot.end_time, lang)}
                    </span>
                    <span>
                      ({t.bookings.columns.ageLevel}: {b.age_at_examination})
                    </span>
                  </div>
                </div>

                {b.questionnaire && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<FileText className="h-3.5 w-3.5" />}
                    onClick={() => setInspectingBooking(b)}
                  >
                    {t.players.viewQuestionnaireBtn}
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmClearDuplicate}
        onClose={() => setConfirmClearDuplicate(false)}
        onConfirm={handleClearDuplicateFlag}
        title={t.players.clearDuplicateFlagBtn}
        message={t.players.clearDuplicateConfirmMsg}
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        variant="primary"
        loading={clearingFlag}
      />

      <Modal
        open={Boolean(inspectingBooking)}
        onClose={() => setInspectingBooking(null)}
        title={
          inspectingBooking
            ? t.players.questionnaireHistoryModalTitle.replace(
                '{ref}',
                inspectingBooking.booking_reference,
              )
            : ''
        }
        subtitle={
          inspectingBooking
            ? `${inspectingBooking.club.club_name} — ${inspectingBooking.campaign.campaign_name}`
            : ''
        }
        size="xl"
      >
        {inspectingBooking?.questionnaire && (
          <MedicalQuestionnaireSummary
            rawAnswers={inspectingBooking.questionnaire.answers}
            questionnaireVersion={inspectingBooking.questionnaire.questionnaire_version}
            submittedAt={inspectingBooking.questionnaire.submitted_at}
            accuracyDeclaration={inspectingBooking.questionnaire.accuracy_declaration}
            medicalDataConsent={inspectingBooking.questionnaire.medical_data_consent}
            guardianConsent={inspectingBooking.questionnaire.guardian_consent}
            isUnder18={inspectingBooking.age_at_examination < 18}
          />
        )}
      </Modal>
    </div>
  );
}
