import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Download,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  Printer,
  Save,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import {
  BookingCancelModal,
  BookingEditRegistrationModal,
  BookingRescheduleModal,
} from '@/features/bookings/BookingActionModals';
import {
  adminUpdateBookingQuestionnaire,
  fetchBookingHistory,
} from '@/features/bookings/bookingsService';
import {
  generateAndDownloadBookingWordDoc,
  generateIndividualBookingPdfDocument,
} from '@/features/documents/documentsService';
import { MedicalQuestionnaireForm } from '@/features/questionnaires/MedicalQuestionnaireForm';
import { MedicalQuestionnaireSummary } from '@/features/questionnaires/MedicalQuestionnaireSummary';
import {
  normalizeQuestionnaireAnswers,
  validateQuestionnaireAnswers,
} from '@/features/questionnaires/questionnaireSchema';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  BookingHistoryEventType,
  BookingHistoryWithAdmin,
  BookingWithDetails,
  IdentityDocumentType,
  PlayerGender,
  QuestionnaireAnswersV1,
  SportsLevel,
} from '@/types/domain';

type DetailTab = 'overview' | 'questionnaire' | 'history';

export function BookingDetailModal({
  open,
  booking,
  onClose,
  onRefresh,
  onOpenPlayerProfile,
}: {
  open: boolean;
  booking: BookingWithDetails | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenPlayerProfile: (playerId: string) => void;
}) {
  const { lang, t, formatDate } = useI18n();
  const { showToast } = useToast();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [history, setHistory] = useState<BookingHistoryWithAdmin[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [editingQuestionnaire, setEditingQuestionnaire] = useState(false);
  const [draftAnswers, setDraftAnswers] = useState<QuestionnaireAnswersV1 | null>(null);
  const [savingQuestionnaire, setSavingQuestionnaire] = useState(false);

  const [showEditRegModal, setShowEditRegModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingWord, setGeneratingWord] = useState(false);
  const [printingForm, setPrintingForm] = useState(false);

  const loadHistory = useCallback(async (bookingId: string) => {
    setLoadingHistory(true);
    try {
      const rows = await fetchBookingHistory(bookingId);
      setHistory(rows);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoadingHistory(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    if (!open || !booking) return;
    setTab('overview');
    setEditingQuestionnaire(false);
    setDraftAnswers(
      booking.questionnaire ? normalizeQuestionnaireAnswers(booking.questionnaire.answers) : null,
    );
    void loadHistory(booking.id);
  }, [open, booking, loadHistory]);

  if (!booking) return null;

  const isConfirmed = booking.status === 'CONFIRMED';

  const handleSaveQuestionnaire = async () => {
    if (!booking.questionnaire || !draftAnswers) return;
    const validationError = validateQuestionnaireAnswers(
      draftAnswers,
      {
        requireConsents: false,
        isUnder18: booking.age_at_examination < 18,
        accuracyDeclaration: booking.questionnaire.accuracy_declaration,
        medicalDataConsent: booking.questionnaire.medical_data_consent,
        guardianConsent: booking.questionnaire.guardian_consent,
      },
      t,
    );
    if (validationError) {
      showToast('error', validationError);
      return;
    }

    setSavingQuestionnaire(true);
    try {
      await adminUpdateBookingQuestionnaire(booking.questionnaire.id, draftAnswers);
      showToast('success', t.bookings.messages.questionnaireUpdated);
      setEditingQuestionnaire(false);
      await onRefresh();
      await loadHistory(booking.id);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setSavingQuestionnaire(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`${t.bookings.detailTitle} — ${booking.booking_reference}`}
        subtitle={`${booking.player.full_name} (${booking.player.player_code})`}
        size="xl"
      >
        <div className="space-y-5">
          {/* Sub-navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap gap-2">
              {(['overview', 'questionnaire', 'history'] as const).map((tabId) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setTab(tabId)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    tab === tabId
                      ? 'bg-medical-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {t.bookings.tabs[tabId]}
                </button>
              ))}
            </div>

            <Badge variant={isConfirmed ? 'success' : 'danger'}>
              {t.bookings.statuses[booking.status as 'CONFIRMED' | 'CANCELLED']}
            </Badge>
          </div>

          {tab === 'overview' && (
            <div className="space-y-5">
              {/* Appointment & Campaign Info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="grid grid-cols-1 gap-3 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <span className="text-slate-500">{t.campaigns.columns.club}:</span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {booking.club.club_name}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.campaigns.columns.campaign}:</span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {booking.campaign.campaign_name}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.campaigns.sessions.sportLabel}:</span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {lang === 'ar' ? booking.sport.sport_name_ar : booking.sport.sport_name_en}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.campaigns.sessions.dateLabel}:</span>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {formatCairoDateOnly(booking.session.session_date, lang)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.bookings.columns.slotTime}:</span>
                    <p dir="ltr" className="mt-0.5 font-mono font-semibold text-medical-700">
                      {formatTimeDisplay(booking.slot.start_time, lang)} -{' '}
                      {formatTimeDisplay(booking.slot.end_time, lang)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.bookings.columns.ageLevel}:</span>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {booking.age_at_examination} —{' '}
                      {t.publicBooking.sportsLevels[booking.sports_level as SportsLevel]}
                    </p>
                  </div>
                </div>
                {booking.status === 'CANCELLED' && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    <strong>{t.bookings.cancelReasonLabel}:</strong>{' '}
                    {booking.cancellation_reason || '—'}
                    {booking.cancelled_at && ` (${formatDate(booking.cancelled_at)})`}
                  </div>
                )}
              </div>

              {/* Player & Guardian Info */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">{booking.player.full_name}</h4>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<ExternalLink className="h-3.5 w-3.5" />}
                    onClick={() => {
                      onClose();
                      onOpenPlayerProfile(booking.player_id);
                    }}
                  >
                    {t.players.openProfileBtn}
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-3">
                  <p>
                    <strong className="text-slate-500">{t.players.columns.playerCode}:</strong>{' '}
                    <span dir="ltr" className="font-mono font-semibold">
                      {booking.player.player_code}
                    </span>
                  </p>
                  <p>
                    <strong className="text-slate-500">{t.publicBooking.dateOfBirthLabel}:</strong>{' '}
                    {formatCairoDateOnly(booking.player.date_of_birth, lang)}
                  </p>
                  <p>
                    <strong className="text-slate-500">{t.publicBooking.genderLabel}:</strong>{' '}
                    {t.publicBooking.genders[booking.player.gender as PlayerGender]}
                  </p>
                  <p>
                    <strong className="text-slate-500">{t.publicBooking.identityDocTypeLabel}:</strong>{' '}
                    {
                      t.publicBooking.docTypes[
                        booking.player.identity_document_type as IdentityDocumentType
                      ]
                    }
                  </p>
                  <p>
                    <strong className="text-slate-500">
                      {t.publicBooking.identityDocNumberLabel}:
                    </strong>{' '}
                    <span dir="ltr" className="font-mono font-semibold">
                      {booking.player.identity_document_number}
                    </span>
                  </p>
                  <p>
                    <strong className="text-slate-500">{t.publicBooking.phoneLabel}:</strong>{' '}
                    <span dir="ltr" className="font-mono font-semibold">
                      {booking.player.phone}
                    </span>
                  </p>
                  {booking.player.guardian_name && (
                    <p className="sm:col-span-3 rounded-lg bg-slate-50 px-3 py-2">
                      <strong className="text-slate-500">
                        {t.publicBooking.guardianNameLabel}:
                      </strong>{' '}
                      {booking.player.guardian_name} —{' '}
                      <span dir="ltr" className="font-mono">
                        {booking.player.guardian_phone}
                      </span>{' '}
                      ({booking.player.guardian_relationship})
                    </p>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    icon={<Download className="h-4 w-4" />}
                    loading={generatingPdf}
                    onClick={async () => {
                      setGeneratingPdf(true);
                      try {
                        await generateIndividualBookingPdfDocument(booking, {
                          triggerDownload: true,
                        });
                        showToast('success', t.bookings.pdfGeneratedSuccess);
                      } catch (err) {
                        showToast('error', mapSupabaseError(err, lang));
                      } finally {
                        setGeneratingPdf(false);
                      }
                    }}
                  >
                    {t.bookings.downloadPdfBtn}
                  </Button>
                  <Button
                    variant="outline"
                    icon={<Download className="h-4 w-4" />}
                    loading={generatingWord}
                    onClick={async () => {
                      setGeneratingWord(true);
                      try {
                        await generateAndDownloadBookingWordDoc(booking);
                        showToast('success', t.bookings.wordGeneratedSuccess);
                      } catch (err) {
                        showToast('error', mapSupabaseError(err, lang));
                      } finally {
                        setGeneratingWord(false);
                      }
                    }}
                  >
                    {t.bookings.downloadWordBtn}
                  </Button>
                  <Button
                    variant="outline"
                    icon={<Printer className="h-4 w-4" />}
                    loading={printingForm}
                    onClick={async () => {
                      setPrintingForm(true);
                      try {
                        await generateIndividualBookingPdfDocument(booking, {
                          printAfterGenerate: true,
                        });
                        showToast('success', t.bookings.pdfGeneratedSuccess);
                      } catch (err) {
                        showToast('error', mapSupabaseError(err, lang));
                      } finally {
                        setPrintingForm(false);
                      }
                    }}
                  >
                    {t.bookings.printFormBtn}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    icon={<Edit3 className="h-4 w-4" />}
                    onClick={() => setShowEditRegModal(true)}
                  >
                    {t.bookings.editRegistrationBtn}
                  </Button>
                  {isConfirmed && (
                    <>
                      <Button
                        variant="secondary"
                        icon={<CalendarClock className="h-4 w-4" />}
                        onClick={() => setShowRescheduleModal(true)}
                      >
                        {t.bookings.rescheduleBtn}
                      </Button>
                      <Button
                        variant="danger"
                        icon={<XCircle className="h-4 w-4" />}
                        onClick={() => setShowCancelModal(true)}
                      >
                        {t.bookings.cancelBookingBtn}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'questionnaire' && (
            <div className="space-y-4">
              {!booking.questionnaire ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  —
                </p>
              ) : editingQuestionnaire && draftAnswers ? (
                <>
                  <MedicalQuestionnaireForm
                    answers={draftAnswers}
                    onChange={setDraftAnswers}
                    showConsents={false}
                    disabled={savingQuestionnaire}
                  />
                  <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-3">
                    <Button
                      variant="outline"
                      disabled={savingQuestionnaire}
                      onClick={() => {
                        setEditingQuestionnaire(false);
                        setDraftAnswers(
                          normalizeQuestionnaireAnswers(booking.questionnaire?.answers),
                        );
                      }}
                    >
                      {t.common.cancel}
                    </Button>
                    <Button
                      variant="primary"
                      icon={<Save className="h-4 w-4" />}
                      loading={savingQuestionnaire}
                      onClick={handleSaveQuestionnaire}
                    >
                      {t.bookings.saveQuestionnaireBtn}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => setEditingQuestionnaire(true)}
                    >
                      {t.bookings.editQuestionnaireBtn}
                    </Button>
                  </div>
                  <MedicalQuestionnaireSummary
                    rawAnswers={booking.questionnaire.answers}
                    questionnaireVersion={booking.questionnaire.questionnaire_version}
                    submittedAt={booking.questionnaire.submitted_at}
                    accuracyDeclaration={booking.questionnaire.accuracy_declaration}
                    medicalDataConsent={booking.questionnaire.medical_data_consent}
                    guardianConsent={booking.questionnaire.guardian_consent}
                    isUnder18={booking.age_at_examination < 18}
                  />
                </>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-3">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-8 text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : history.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  {t.dashboard.noActivityYet}
                </p>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <History className="h-4 w-4 text-medical-600" />
                        <span>
                          {t.bookings.historyEvents[item.event_type as BookingHistoryEventType] ??
                            item.event_type}
                        </span>
                      </div>
                      <span className="text-slate-500">{formatDate(item.created_at)}</span>
                    </div>
                    {item.notes && <p className="mt-1.5 text-slate-600">{item.notes}</p>}
                    {item.old_slot && item.new_slot && (
                      <p dir="ltr" className="mt-1.5 font-mono text-[11px] text-medical-700">
                        {item.old_session?.session_date} ({formatTimeDisplay(item.old_slot.start_time, lang)}) {'->'}{' '}
                        {item.new_session?.session_date} ({formatTimeDisplay(item.new_slot.start_time, lang)})
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-400">
                      {item.admin ? item.admin.full_name : t.common.systemActor}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </Modal>

      <BookingEditRegistrationModal
        open={showEditRegModal}
        booking={booking}
        onClose={() => setShowEditRegModal(false)}
        onSaved={async () => {
          await onRefresh();
          await loadHistory(booking.id);
        }}
      />

      <BookingRescheduleModal
        open={showRescheduleModal}
        booking={booking}
        onClose={() => setShowRescheduleModal(false)}
        onRescheduled={async () => {
          await onRefresh();
          await loadHistory(booking.id);
        }}
      />

      <BookingCancelModal
        open={showCancelModal}
        booking={booking}
        onClose={() => setShowCancelModal(false)}
        onCancelled={async () => {
          await onRefresh();
          await loadHistory(booking.id);
        }}
      />
    </>
  );
}
