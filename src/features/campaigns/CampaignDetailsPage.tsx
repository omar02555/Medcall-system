import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  List,
  MapPin,
  Plus,
  Power,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { fetchAllBookings } from '@/features/bookings/bookingsService';
import {
  generateBulkWordZipPackage,
  generateBulkZipPackage,
  triggerBlobDownload,
} from '@/features/documents/documentsService';
import { generateDailyBookingsWorkbook } from '@/features/reports/excelReportService';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay, getFutureBookingPath } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  AppointmentSlot,
  BookingWithDetails,
  CampaignDetails,
  CampaignWithStats,
  SessionStatus,
} from '@/types/domain';
import { CampaignStatusBadge, getCampaignCalendarChipClasses, SessionStatusBadge } from './campaignBadges';
import { CampaignFormModal } from './CampaignFormModal';
import {
  fetchCampaignDetails,
  setCampaignAvailability,
  setCampaignSessionStatus,
  updateCampaignStatus,
} from './campaignsService';
import { MonthCalendarGrid } from './MonthCalendarGrid';
import { AddSportsToSessionModal } from './AddSportsToSessionModal';
import { SessionCardList } from './SessionCardList';
import { SessionFormModal } from './SessionFormModal';
import { groupSessions, type SessionGroup } from './sessionGroups';
import { SlotEditModal } from './SlotEditModal';
import { SlotGeneratorModal } from './SlotGeneratorModal';

interface CampaignDetailsPageProps {
  campaignId: string;
  onBack: () => void;
  onDataChanged: () => Promise<void> | void;
}

type ConfirmActionState =
  | { type: 'publish' }
  | { type: 'complete' }
  | { type: 'cancel' }
  | { type: 'availability'; nextActive: boolean }
  | { type: 'session_status'; group: SessionGroup; nextStatus: SessionStatus }
  | null;

export function CampaignDetailsPage({
  campaignId,
  onBack,
  onDataChanged,
}: CampaignDetailsPageProps) {
  const { t, lang, dir, formatDateOnly } = useI18n();
  const { showToast } = useToast();
  const scheduleRef = useRef<HTMLDivElement | null>(null);

  const [details, setDetails] = useState<CampaignDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scheduleView, setScheduleView] = useState<'list' | 'calendar'>('list');
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(0);
  const [calSelectedDate, setCalSelectedDate] = useState('');

  const [editCampaignOpen, setEditCampaignOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSessionGroup, setEditingSessionGroup] = useState<SessionGroup | null>(null);
  const [addingSportsGroup, setAddingSportsGroup] = useState<SessionGroup | null>(null);
  const [slotGenGroup, setSlotGenGroup] = useState<SessionGroup | null>(null);
  const [editingSlot, setEditingSlot] = useState<AppointmentSlot | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [campaignBookings, setCampaignBookings] = useState<BookingWithDetails[]>([]);
  const [exportDay, setExportDay] = useState<string>('ALL');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdfZip, setExportingPdfZip] = useState(false);
  const [exportingWordZip, setExportingWordZip] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, allBookings] = await Promise.all([
        fetchCampaignDetails(campaignId),
        fetchAllBookings().catch(() => [] as BookingWithDetails[]),
      ]);
      setDetails(data);
      setCampaignBookings(allBookings.filter((b) => b.campaign_id === campaignId));
      const [y, m] = data.start_date.split('-').map(Number);
      if (y && m) {
        setCalYear((prev) => (calSelectedDate ? prev : y));
        setCalMonth((prev) => (calSelectedDate ? prev : m - 1));
      }
      setCalSelectedDate((prev) => prev || data.start_date);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [calSelectedDate, campaignId, lang]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const campaignSportsUsed = useMemo(() => {
    if (!details) return [];
    const map = new Map<string, { sportName: string; code: string; sessionsCount: number }>();
    for (const s of details.sessions) {
      if (s.status === 'CANCELLED') continue;
      const existing = map.get(s.sport_id);
      const sportName = lang === 'ar' ? s.sport.sport_name_ar : s.sport.sport_name_en;
      if (existing) {
        existing.sessionsCount += 1;
      } else {
        map.set(s.sport_id, {
          sportName,
          code: s.sport.sport_code,
          sessionsCount: 1,
        });
      }
    }
    return Array.from(map.entries()).map(([id, info]) => ({ id, ...info }));
  }, [details, lang]);

  const availableCampaignDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of details?.sessions ?? []) set.add(s.session_date);
    for (const b of campaignBookings) {
      if (b.session?.session_date) set.add(b.session.session_date);
    }
    return Array.from(set).sort();
  }, [details, campaignBookings]);

  const confirmedForExport = useMemo(
    () =>
      campaignBookings.filter(
        (b) =>
          b.status === 'CONFIRMED' &&
          (exportDay === 'ALL' || b.session?.session_date === exportDay),
      ),
    [campaignBookings, exportDay],
  );

  const handleCopyFutureLink = async () => {
    if (!details) return;
    const url = `${window.location.origin}${getFutureBookingPath(details.booking_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('success', t.campaigns.details.copiedLink);
    } catch {
      showToast('info', url);
    }
  };

  const handleConfirmAction = async () => {
    if (!details || !confirmState) return;
    setActionLoading(true);
    try {
      if (confirmState.type === 'publish') {
        await updateCampaignStatus(details.id, 'PUBLISHED');
        showToast('success', t.campaigns.messages.publishSuccess);
      } else if (confirmState.type === 'complete') {
        await updateCampaignStatus(details.id, 'COMPLETED');
        showToast('success', t.campaigns.messages.completeSuccess);
      } else if (confirmState.type === 'cancel') {
        await updateCampaignStatus(details.id, 'CANCELLED');
        showToast('success', t.campaigns.messages.cancelSuccess);
      } else if (confirmState.type === 'availability') {
        await setCampaignAvailability(details.id, confirmState.nextActive);
        showToast('success', t.campaigns.messages.availabilityUpdated);
      } else if (confirmState.type === 'session_status') {
        await Promise.all(
          confirmState.group.memberSessions.map((member) =>
            setCampaignSessionStatus(member.id, confirmState.nextStatus),
          ),
        );
        showToast('success', t.campaigns.messages.sessionStatusUpdated);
      }

      setConfirmState(null);
      await loadDetails();
      await onDataChanged();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setActionLoading(false);
    }
  };

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (loading && !details) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" icon={<BackIcon className="h-4 w-4" />} onClick={onBack}>
          {t.campaigns.backToList}
        </Button>
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? t.common.noData}
        </div>
      </div>
    );
  }

  const campaignLocked = details.status === 'CANCELLED' || details.status === 'COMPLETED';
  const canPublish =
    details.status === 'DRAFT' &&
    details.is_active &&
    details.sessions.some((s) => s.status === 'OPEN' && s.availableSlotsCount > 0);

  const asCampaignWithStats: CampaignWithStats = {
    ...details,
  };

  const futureBookingUrl = `${window.location.origin}${getFutureBookingPath(details.booking_token)}`;

  const confirmCopy = (() => {
    if (!confirmState) {
      return { title: '', message: '', label: '', variant: 'primary' as const };
    }
    if (confirmState.type === 'publish') {
      return {
        title: t.campaigns.confirmations.publishTitle,
        message: t.campaigns.confirmations.publishMessage.replace('{name}', details.campaign_name),
        label: t.campaigns.publishAction,
        variant: 'primary' as const,
      };
    }
    if (confirmState.type === 'complete') {
      return {
        title: t.campaigns.confirmations.completeTitle,
        message: t.campaigns.confirmations.completeMessage.replace('{name}', details.campaign_name),
        label: t.campaigns.completeAction,
        variant: 'primary' as const,
      };
    }
    if (confirmState.type === 'cancel') {
      return {
        title: t.campaigns.confirmations.cancelTitle,
        message: t.campaigns.confirmations.cancelMessage.replace('{name}', details.campaign_name),
        label: t.campaigns.cancelAction,
        variant: 'danger' as const,
      };
    }
    if (confirmState.type === 'availability') {
      return {
        title: confirmState.nextActive
          ? t.campaigns.confirmations.activateTitle
          : t.campaigns.confirmations.deactivateTitle,
        message: (confirmState.nextActive
          ? t.campaigns.confirmations.activateMessage
          : t.campaigns.confirmations.deactivateMessage
        ).replace('{name}', details.campaign_name),
        label: confirmState.nextActive
          ? t.campaigns.activateAvailability
          : t.campaigns.deactivateAvailability,
        variant: confirmState.nextActive ? ('primary' as const) : ('danger' as const),
      };
    }
    const sportLabel = confirmState.group.sports
      .map((sp) => (lang === 'ar' ? sp.sport_name_ar : sp.sport_name_en))
      .join(lang === 'ar' ? '، ' : ', ');
    return {
      title:
        confirmState.nextStatus === 'CANCELLED'
          ? t.campaigns.confirmations.cancelSessionTitle
          : t.campaigns.confirmations.closeSessionTitle,
      message: (confirmState.nextStatus === 'CANCELLED'
        ? t.campaigns.confirmations.cancelSessionMessage
        : t.campaigns.confirmations.closeSessionMessage
      ).replace('{name}', sportLabel),
      label:
        confirmState.nextStatus === 'CANCELLED'
          ? t.campaigns.sessions.cancelSession
          : t.campaigns.sessions.closeSession,
      variant: 'danger' as const,
    };
  })();

  const groupedAllSessions = groupSessions(details.sessions);
  const dayCalendarGroups = groupedAllSessions.filter((g) => g.session_date === calSelectedDate);

  const handleExportCampaignExcel = async () => {
    setExportingExcel(true);
    try {
      const daySlotsCount = details.sessions
        .filter((s) => exportDay === 'ALL' || s.session_date === exportDay)
        .reduce((sum, s) => sum + s.slotsCount, 0);
      const res = await generateDailyBookingsWorkbook({
        clubId: details.club_id,
        clubName: details.club.club_name,
        campaignId: details.id,
        campaignName: details.campaign_name,
        sessionDate: exportDay === 'ALL' ? 'ALL' : exportDay,
        bookings: campaignBookings,
        slotsCount: daySlotsCount,
        download: true,
      });
      showToast(
        'success',
        lang === 'ar'
          ? `تم تصدير شيت Excel (${res.confirmedCount} لاعب)`
          : `Exported Excel sheet (${res.confirmedCount} players)`,
      );
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportCampaignPdfZip = async () => {
    if (confirmedForExport.length === 0) return;
    setExportingPdfZip(true);
    try {
      const label = `${details.club.club_name}_${exportDay === 'ALL' ? details.campaign_code : exportDay}_PDF`;
      const res = await generateBulkZipPackage(confirmedForExport, label);
      triggerBlobDownload(res.zipBlob, res.zipFileName);
      showToast(
        'success',
        t.forms.zipReadyMessage
          .replace('{fileName}', res.zipFileName)
          .replace('{count}', String(res.pdfEntriesCount)),
      );
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setExportingPdfZip(false);
    }
  };

  const handleExportCampaignWordZip = async () => {
    if (confirmedForExport.length === 0) return;
    setExportingWordZip(true);
    try {
      const label = `${details.club.club_name}_${exportDay === 'ALL' ? details.campaign_code : exportDay}_Word`;
      const res = await generateBulkWordZipPackage(confirmedForExport, label);
      showToast(
        'success',
        t.forms.zipReadyMessage
          .replace('{fileName}', res.zipFileName)
          .replace('{count}', String(res.entriesCount)),
      );
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setExportingWordZip(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" icon={<BackIcon className="h-4 w-4" />} onClick={onBack}>
          {t.campaigns.backToList}
        </Button>

        <span className="text-xs font-medium text-slate-500">{t.campaigns.timezoneNotice}</span>
      </div>

      <MedcallHeroBanner
        eyebrow={details.club.club_name}
        title={details.campaign_name}
        subtitle={details.description ?? t.campaigns.details.overviewTitle}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="medical">
              {details.medical_level === 'LEVEL_3'
                ? t.campaigns.medicalLevels.LEVEL_3
                : t.campaigns.medicalLevels.LEVEL_2}
            </Badge>
            <CampaignStatusBadge status={details.status} />
            <Badge variant={details.is_active ? 'success' : 'neutral'}>
              {details.is_active ? t.campaigns.availableState : t.campaigns.pausedState}
            </Badge>
          </div>
        }
        showCubes
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#E8F6FC]">
          <span
            dir="ltr"
            className="rounded-lg border border-white/25 bg-white/12 px-2.5 py-0.5 font-mono font-semibold text-white"
          >
            {details.campaign_code}
          </span>
          <span>
            {formatDateOnly(details.start_date)} — {formatDateOnly(details.end_date)}
          </span>
          {details.location && <span>· {details.location}</span>}
        </div>
      </MedcallHeroBanner>

      {/* A. Campaign Overview & E. Campaign Actions */}
      <Card>
        <CardHeader
          title={t.campaigns.details.overviewTitle}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <CampaignStatusBadge status={details.status} />
              <Badge variant={details.is_active ? 'success' : 'neutral'}>
                {details.is_active ? t.campaigns.availableState : t.campaigns.pausedState}
              </Badge>
            </div>
          }
        />
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-4">
              {details.club.logo_url ? (
                <img
                  src={details.club.logo_url}
                  alt={details.club.club_name}
                  className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
                  <Building2 className="h-7 w-7" />
                </div>
              )}

              <div>
                <h2 className="text-xl font-bold text-slate-900">{details.campaign_name}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span
                    dir="ltr"
                    className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700"
                  >
                    {details.campaign_code}
                  </span>
                  <span className="font-semibold text-medical-700">{details.club.club_name}</span>
                </div>
                {details.description && (
                  <p className="mt-2 max-w-3xl text-sm text-slate-600">{details.description}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!campaignLocked && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => setEditCampaignOpen(true)}
                >
                  {t.campaigns.editCampaign}
                </Button>
              )}

              {!campaignLocked && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setEditingSessionGroup(null);
                    setSessionModalOpen(true);
                  }}
                >
                  {t.campaigns.sessions.addSession}
                </Button>
              )}

              <Button
                variant="secondary"
                size="sm"
                icon={<Calendar className="h-3.5 w-3.5" />}
                onClick={() => scheduleRef.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                {t.campaigns.viewScheduleAction}
              </Button>

              {details.status === 'DRAFT' && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Send className="h-3.5 w-3.5" />}
                  disabled={!canPublish}
                  title={!canPublish ? t.campaigns.details.publishRequirementHint : undefined}
                  onClick={() => setConfirmState({ type: 'publish' })}
                >
                  {t.campaigns.publishAction}
                </Button>
              )}

              {details.status === 'PUBLISHED' && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                  onClick={() => setConfirmState({ type: 'complete' })}
                >
                  {t.campaigns.completeAction}
                </Button>
              )}

              {!campaignLocked && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Power className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setConfirmState({ type: 'availability', nextActive: !details.is_active })
                  }
                >
                  {details.is_active
                    ? t.campaigns.deactivateAvailability
                    : t.campaigns.activateAvailability}
                </Button>
              )}

              {!campaignLocked && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<XCircle className="h-3.5 w-3.5" />}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setConfirmState({ type: 'cancel' })}
                >
                  {t.campaigns.cancelAction}
                </Button>
              )}
            </div>
          </div>

          {details.status === 'DRAFT' && !canPublish && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
              {t.campaigns.details.publishRequirementHint}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <p className="text-xs font-semibold text-slate-400">{t.campaigns.startDateLabel}</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatDateOnly(details.start_date)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <p className="text-xs font-semibold text-slate-400">{t.campaigns.endDateLabel}</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatDateOnly(details.end_date)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {t.campaigns.locationLabel}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">{details.location || '—'}</p>
            </div>
          </div>

          {/* Public Convoy Booking Portal Link */}
          {(() => {
            const isPublicReady =
              details.status === 'PUBLISHED' &&
              details.is_active &&
              details.availableSlotsCount > 0;
            const hasClubSports = details.clubSports.some((s) => s.status === 'ACTIVE');
            const hasOpenSlots =
              details.openSessionsCount > 0 && details.availableSlotsCount > 0;

            return (
              <div
                className={`space-y-3 rounded-xl border p-4 ${
                  isPublicReady
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-amber-200 bg-amber-50/50'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {t.campaigns.details.futureBookingTitle}
                      </p>
                      <Badge variant={isPublicReady ? 'success' : 'danger'}>
                        {isPublicReady
                          ? t.campaigns.details.bookingLinkActiveHint
                          : t.campaigns.details.bookingLinkInactiveHint}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {t.campaigns.details.futureBookingNotice}
                    </p>
                    <p dir="ltr" className="mt-1.5 truncate font-mono text-[11px] text-slate-600">
                      {futureBookingUrl}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isPublicReady ? (
                      <a
                        href={getFutureBookingPath(details.booking_token)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-medical-600 px-3 text-xs font-semibold text-white hover:bg-medical-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {t.campaigns.details.openBookingPage}
                      </a>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled
                        title={t.campaigns.details.bookingLinkInactiveHint}
                        icon={<ExternalLink className="h-3.5 w-3.5" />}
                      >
                        {t.campaigns.details.openBookingPage}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Copy className="h-3.5 w-3.5" />}
                      onClick={() => void handleCopyFutureLink()}
                    >
                      {t.campaigns.details.copyBookingLink}
                    </Button>
                  </div>
                </div>

                {!isPublicReady && details.status !== 'CANCELLED' && details.status !== 'COMPLETED' && (
                  <div className="rounded-lg border border-amber-200/80 bg-white/80 px-3.5 py-2.5 text-xs">
                    <p className="mb-1.5 font-bold text-amber-950">
                      {t.campaigns.details.bookingLinkChecklistTitle}
                    </p>
                    <ul className="space-y-1 text-slate-700">
                      <li className="flex items-center gap-2">
                        {hasClubSports ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        )}
                        <span className={hasClubSports ? 'text-emerald-800 line-through' : 'font-semibold'}>
                          {t.campaigns.details.checklistNeedSport}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        {hasOpenSlots ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        )}
                        <span className={hasOpenSlots ? 'text-emerald-800 line-through' : 'font-semibold'}>
                          {t.campaigns.details.checklistNeedSessionSlots}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        {details.is_active ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        )}
                        <span className={details.is_active ? 'text-emerald-800 line-through' : 'font-semibold'}>
                          {t.campaigns.details.checklistNeedActive}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        {details.status === 'PUBLISHED' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        )}
                        <span className={details.status === 'PUBLISHED' ? 'text-emerald-800 line-through' : 'font-semibold'}>
                          {t.campaigns.details.checklistNeedPublish}
                        </span>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Direct Daily / Campaign Excel & Forms ZIP Export Bar */}
          <div className="rounded-xl border border-[#217FB3]/20 bg-[#E8F6FC]/45 p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h4 className="text-sm font-bold text-[#172B3A]">
                  {lang === 'ar'
                    ? 'تصدير شيت Excel واستمارات اللاعبين لهذه القافلة'
                    : 'Export Campaign Excel & Player Forms'}
                </h4>
                <p className="mt-0.5 text-xs text-slate-600">
                  {lang === 'ar'
                    ? 'اختر يوم القافلة (أو جميع الأيام) لتنزيل شيت Excel شامل الرقم القومي والاسم والهاتف والرياضة والنادي والمحافظة، أو تحميل ملفات PDF / Word لجميع الحاجزين.'
                    : 'Choose a campaign day (or all days) to download Excel with National ID, Name, Phone, Sport, Club & Governorate, or download all players PDF / Word ZIP.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={lang === 'ar' ? 'اختر اليوم' : 'Select day'}
                  value={exportDay}
                  onChange={(e) => setExportDay(e.target.value)}
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                >
                  <option value="ALL">
                    {lang === 'ar'
                      ? `جميع أيام القافلة (${campaignBookings.filter((b) => b.status === 'CONFIRMED').length})`
                      : `All Campaign Days (${campaignBookings.filter((b) => b.status === 'CONFIRMED').length})`}
                  </option>
                  {availableCampaignDates.map((d) => {
                    const count = campaignBookings.filter(
                      (b) => b.status === 'CONFIRMED' && b.session?.session_date === d,
                    ).length;
                    return (
                      <option key={d} value={d}>
                        {formatDateOnly(d)} ({count})
                      </option>
                    );
                  })}
                </select>

                <Button
                  size="sm"
                  variant="primary"
                  icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                  loading={exportingExcel}
                  disabled={confirmedForExport.length === 0 || exportingExcel}
                  onClick={() => void handleExportCampaignExcel()}
                >
                  {lang === 'ar' ? 'تصدير Excel' : 'Export Excel'}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FileArchive className="h-3.5 w-3.5" />}
                  loading={exportingPdfZip}
                  disabled={confirmedForExport.length === 0 || exportingPdfZip}
                  onClick={() => void handleExportCampaignPdfZip()}
                >
                  {lang === 'ar' ? 'استمارات PDF (ZIP)' : 'PDF ZIP'}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  icon={<FileArchive className="h-3.5 w-3.5" />}
                  loading={exportingWordZip}
                  disabled={confirmedForExport.length === 0 || exportingWordZip}
                  onClick={() => void handleExportCampaignWordZip()}
                >
                  {lang === 'ar' ? 'استمارات Word (ZIP)' : 'Word ZIP'}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* D. Campaign Statistics & C. Campaign Sports */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader title={t.campaigns.details.statsTitle} />
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <p className="text-xs font-semibold text-slate-500">
                  {t.campaigns.columns.sessions}
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                  {details.sessionsCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <p className="text-xs font-semibold text-slate-500">
                  {t.campaigns.columns.slots}
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                  {details.slotsCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <p className="text-xs font-semibold text-slate-500">
                  {t.campaigns.columns.capacity}
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-medical-700">
                  {details.totalCapacity}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <p className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Users className="h-3.5 w-3.5" />
                  {t.campaigns.details.confirmedBookingsLabel}
                </p>
                <p className="mt-1.5 text-2xl font-extrabold text-emerald-800">
                  {details.confirmedBookingsCount}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  {t.campaigns.details.registeredPlayersLabel}
                </span>
                <span className="font-bold text-slate-900">{details.uniquePlayersCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  {t.campaigns.details.cancelledBookingsLabel}
                </span>
                <span className="font-bold text-red-700">{details.cancelledBookingsCount}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-600">{t.campaigns.details.occupancyLabel}</span>
                <span className="font-bold text-medical-700">
                  {details.totalCapacity > 0
                    ? `${Math.round((details.bookedCount / details.totalCapacity) * 100)}%`
                    : '0%'}
                </span>
              </div>
            </div>

            {(details.bookingsBySport.length > 0 || details.bookingsByDate.length > 0) && (
              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-700">
                    {t.campaigns.details.bookingsBySportTitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {details.bookingsBySport.map((sp) => (
                      <Badge key={sp.sportId} variant="medical">
                        {lang === 'ar' ? sp.sportNameAr : sp.sportNameEn}: {sp.confirmedCount}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-700">
                    {t.campaigns.details.bookingsByDateTitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {details.bookingsByDate.map((dt) => (
                      <Badge key={dt.date} variant="neutral">
                        {formatDateOnly(dt.date)}: {dt.confirmedCount}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
          <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            {t.campaigns.details.bookedNotImplemented}
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader title={t.campaigns.details.sportsTitle} />
          <CardContent>
            {campaignSportsUsed.length === 0 ? (
              <p className="text-xs text-slate-500">{t.campaigns.details.noSportsInSchedule}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {campaignSportsUsed.map((sport) => (
                  <Badge key={sport.id} variant="medical">
                    <Activity className="h-3 w-3" />
                    {sport.sportName} ({sport.sessionsCount})
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* B. Campaign Schedule */}
      <div ref={scheduleRef}>
        <Card>
          <CardHeader
            title={t.campaigns.details.scheduleTitle}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setScheduleView('list')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      scheduleView === 'list'
                        ? 'bg-white text-medical-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    {t.campaigns.details.listView}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleView('calendar')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      scheduleView === 'calendar'
                        ? 'bg-white text-medical-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {t.campaigns.details.calendarView}
                  </button>
                </div>

                {!campaignLocked && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus className="h-4 w-4" />}
                    onClick={() => {
                      setEditingSessionGroup(null);
                      setSessionModalOpen(true);
                    }}
                  >
                    {t.campaigns.sessions.addSession}
                  </Button>
                )}
              </div>
            }
          />
          <CardContent>
            {scheduleView === 'list' ? (
              <SessionCardList
                sessions={details.sessions}
                campaignLocked={campaignLocked}
                onAddSession={() => {
                  setEditingSessionGroup(null);
                  setSessionModalOpen(true);
                }}
                onAddSportsToGroup={(group) => setAddingSportsGroup(group)}
                onEditSessionGroup={(group) => {
                  setEditingSessionGroup(group);
                  setSessionModalOpen(true);
                }}
                onGenerateSlotsGroup={(group) => setSlotGenGroup(group)}
                onRequestGroupStatusChange={(group, nextStatus) => {
                  if (nextStatus === 'OPEN') {
                    void Promise.all(
                      group.memberSessions.map((member) =>
                        setCampaignSessionStatus(member.id, 'OPEN'),
                      ),
                    )
                      .then(async () => {
                        showToast('success', t.campaigns.messages.sessionStatusUpdated);
                        await loadDetails();
                        await onDataChanged();
                      })
                      .catch((err) => showToast('error', mapSupabaseError(err, lang)));
                  } else {
                    setConfirmState({ type: 'session_status', group, nextStatus });
                  }
                }}
                onEditSlot={(slot) => setEditingSlot(slot)}
              />
            ) : (
              <div className="space-y-5">
                <MonthCalendarGrid
                  year={calYear}
                  monthIndex={calMonth}
                  selectedDate={calSelectedDate}
                  onSelectDate={setCalSelectedDate}
                  onChangeMonth={(y, m) => {
                    setCalYear(y);
                    setCalMonth(m);
                  }}
                  getDayMeta={(dateStr) => {
                    const dayGroups = groupedAllSessions.filter((g) => g.session_date === dateStr);
                    return {
                      sessionsCount: dayGroups.length,
                      isInCampaignSpan:
                        dateStr >= details.start_date && dateStr <= details.end_date,
                      badges: dayGroups.map((g) => {
                        const firstSport =
                          lang === 'ar'
                            ? g.primarySession.sport.sport_name_ar
                            : g.primarySession.sport.sport_name_en;
                        const labelPrefix =
                          g.sports.length > 1
                            ? `${firstSport} (+${g.sports.length - 1})`
                            : firstSport;
                        return {
                          key: g.groupKey,
                          label: `${labelPrefix} · ${formatTimeDisplay(g.start_time, lang)}`,
                          className: getCampaignCalendarChipClasses(
                            g.status === 'CANCELLED' ? 'CANCELLED' : details.status,
                          ),
                        };
                      }),
                    };
                  }}
                />

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <h4 className="mb-3 text-sm font-bold text-slate-900">
                    {t.campaigns.calendar.selectedDayTitle.replace(
                      '{date}',
                      formatDateOnly(calSelectedDate),
                    )}
                  </h4>
                  {dayCalendarGroups.length === 0 ? (
                    <p className="text-xs text-slate-500">{t.campaigns.calendar.noDaySessions}</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {dayCalendarGroups.map((g) => (
                        <div
                          key={g.groupKey}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {g.sports.map((sp) => (
                                <span
                                  key={sp.id}
                                  className="rounded-md bg-[#E8F6FC] px-2 py-0.5 text-xs font-bold text-[#075B87]"
                                >
                                  {lang === 'ar' ? sp.sport_name_ar : sp.sport_name_en}
                                </span>
                              ))}
                              <SessionStatusBadge status={g.status} />
                            </div>
                            <p className="mt-1.5 text-xs text-slate-500">
                              {formatTimeDisplay(g.start_time, lang)} –{' '}
                              {formatTimeDisplay(g.end_time, lang)} · {g.timeIntervalsCount}{' '}
                              {t.campaigns.sessions.slotsCountLabel}
                            </p>
                          </div>
                          {!campaignLocked && g.status === 'OPEN' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setSlotGenGroup(g)}
                            >
                              {t.campaigns.slots.generateButton}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <CampaignFormModal
        open={editCampaignOpen}
        campaign={asCampaignWithStats}
        onClose={() => setEditCampaignOpen(false)}
        onSaved={async () => {
          await loadDetails();
          await onDataChanged();
        }}
      />

      <SessionFormModal
        open={sessionModalOpen}
        campaign={details}
        sessionGroup={editingSessionGroup}
        onClose={() => setSessionModalOpen(false)}
        onSaved={async () => {
          await loadDetails();
          await onDataChanged();
        }}
      />

      <AddSportsToSessionModal
        open={Boolean(addingSportsGroup)}
        campaign={details}
        sessionGroup={addingSportsGroup}
        onClose={() => setAddingSportsGroup(null)}
        onSaved={async () => {
          await loadDetails();
          await onDataChanged();
        }}
      />

      <SlotGeneratorModal
        sessionGroup={slotGenGroup}
        onClose={() => setSlotGenGroup(null)}
        onGenerated={async () => {
          await loadDetails();
          await onDataChanged();
        }}
      />

      <SlotEditModal
        slot={editingSlot}
        onClose={() => setEditingSlot(null)}
        onSaved={async () => {
          await loadDetails();
          await onDataChanged();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
        title={confirmCopy.title}
        message={confirmCopy.message}
        confirmLabel={confirmCopy.label}
        cancelLabel={t.common.cancel}
        variant={confirmCopy.variant}
        loading={actionLoading}
      />
    </div>
  );
}
