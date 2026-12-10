import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  Layers,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { AppSectionId, AuditLogWithAdmin } from '@/types/domain';
import { fetchDashboardData, type DashboardData } from './dashboardService';

interface DashboardPageProps {
  onNavigate: (section: AppSectionId) => void;
  onQuickAddCampaign: () => void;
  onQuickAddClub: () => void;
  onQuickAddSport: () => void;
}

function getAuditDetailsSummary(log: AuditLogWithAdmin, lang: 'ar' | 'en'): string {
  const details = (log.details ?? {}) as Record<string, unknown>;
  const clubName = typeof details.club_name === 'string' ? details.club_name : null;
  const clubCode = typeof details.club_code === 'string' ? details.club_code : null;
  const campaignName = typeof details.campaign_name === 'string' ? details.campaign_name : null;
  const campaignCode = typeof details.campaign_code === 'string' ? details.campaign_code : null;
  const createdCount = typeof details.created_count === 'number' ? details.created_count : null;
  const sportName =
    lang === 'ar'
      ? typeof details.sport_name_ar === 'string'
        ? details.sport_name_ar
        : null
      : typeof details.sport_name_en === 'string'
        ? details.sport_name_en
        : null;
  const sportCode = typeof details.sport_code === 'string' ? details.sport_code : null;
  const adminName = typeof details.full_name === 'string' ? details.full_name : null;
  const adminEmail = typeof details.email === 'string' ? details.email : null;

  if (log.entity_type === 'CAMPAIGN_SESSION' && log.action === 'SLOTS_GENERATED') {
    const base = campaignName ?? 'Session';
    return createdCount !== null ? `${base} (+${createdCount})` : base;
  }
  if (log.entity_type === 'CAMPAIGN_SESSION' && campaignName && sportName) {
    return `${campaignName} · ${sportName}`;
  }
  if (log.entity_type === 'CAMPAIGN' && campaignName) {
    return campaignCode ? `${campaignName} (${campaignCode})` : campaignName;
  }
  if (log.entity_type === 'APPOINTMENT_SLOT') {
    const start = typeof details.start_time === 'string' ? details.start_time.slice(0, 5) : '';
    const end = typeof details.end_time === 'string' ? details.end_time.slice(0, 5) : '';
    const cap = typeof details.capacity === 'number' ? details.capacity : null;
    if (start && end) {
      return cap !== null ? `${start}–${end} (${cap})` : `${start}–${end}`;
    }
  }
  if (log.entity_type === 'BOOKING') {
    const ref = typeof details.booking_reference === 'string' ? details.booking_reference : null;
    if (ref && campaignName) return `${ref} · ${campaignName}`;
    if (ref) return ref;
  }
  if (log.entity_type === 'PLAYER') {
    const code = typeof details.player_code === 'string' ? details.player_code : null;
    if (code && adminName) return `${adminName} (${code})`;
    if (code) return code;
  }
  if (log.entity_type === 'MEDICAL_QUESTIONNAIRE') {
    const ver =
      typeof details.questionnaire_version === 'string' ? details.questionnaire_version : null;
    if (ver) return `Questionnaire (${ver.toUpperCase()})`;
  }
  if (
    log.entity_type === 'GENERATED_DOCUMENT' ||
    log.entity_type === 'EXCEL_REPORT' ||
    log.entity_type === 'PRINT_BATCH'
  ) {
    const fileName = typeof details.file_name === 'string' ? details.file_name : null;
    const recCount = typeof details.record_count === 'number' ? details.record_count : null;
    if (fileName && recCount !== null) return `${fileName} (${recCount})`;
    if (fileName) return fileName;
  }
  if (log.entity_type === 'CLUB_SPORT' && clubName && sportName) {
    return `${clubName} ↔ ${sportName}`;
  }
  if (clubName) {
    return clubCode ? `${clubName} (${clubCode})` : clubName;
  }
  if (sportName) {
    return sportCode ? `${sportName} (${sportCode})` : sportName;
  }
  if (adminName) {
    return adminEmail ? `${adminName} (${adminEmail})` : adminName;
  }
  return log.entity_type;
}

export function DashboardPage({
  onNavigate,
  onQuickAddCampaign,
  onQuickAddClub,
  onQuickAddSport,
}: DashboardPageProps) {
  const { t, lang, dir, formatDate } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchDashboardData();
      setData(result);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const DirectionalArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  if (loading && !data) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL · YOUR HEALTH IS OUR PRIORITY"
        title={t.dashboard.title}
        subtitle={t.dashboard.subtitle}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="!border-white/30 !bg-white/15 !text-white hover:!bg-white/25 hover:!border-white/50"
            icon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            {t.common.refresh}
          </Button>
        }
      >
        {data && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-3 py-1 text-xs font-semibold text-white">
              <Building2 className="h-3.5 w-3.5 text-[#6CD0DC]" />
              {t.dashboard.activeClubs}: <strong>{data.summary.activeClubs}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-3 py-1 text-xs font-semibold text-white">
              <CalendarClock className="h-3.5 w-3.5 text-[#6CD0DC]" />
              {t.dashboard.activeCampaigns}: <strong>{data.summary.activeCampaigns}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-3 py-1 text-xs font-semibold text-white">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              {t.dashboard.confirmedBookings}: <strong>{data.summary.confirmedBookings}</strong>
            </span>
          </div>
        )}
      </MedcallHeroBanner>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/90 p-4 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Clubs & Sports Metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{t.dashboard.totalClubs}</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3] shadow-2xs">
                  <Building2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalClubs}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{t.dashboard.activeClubs}</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shadow-2xs">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-emerald-700">
                {data.summary.activeClubs}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{t.dashboard.totalSports}</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3] shadow-2xs">
                  <Activity className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalSports}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">{t.dashboard.activeSports}</p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shadow-2xs">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-emerald-700">
                {data.summary.activeSports}
              </p>
            </Card>
          </div>

          {/* Campaign & Scheduling Metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalCampaigns}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <CalendarClock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalCampaigns}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.activeCampaigns}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-emerald-700">
                {data.summary.activeCampaigns}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.draftCampaigns}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <FileEdit className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-slate-800">
                {data.summary.draftCampaigns}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.upcomingCampaigns}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <Clock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#075B87]">
                {data.summary.upcomingCampaigns}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.completedCampaigns}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.completedCampaigns}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalSessions}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <Layers className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalSessions}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalSlots}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <Clock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalSlots}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalCapacity}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-emerald-700">
                {data.summary.totalCapacity}
              </p>
            </Card>
          </div>

          {/* Player & Booking Metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalPlayers}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalPlayers}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.totalBookings}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
                  <ClipboardList className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-[#172B3A]">
                {data.summary.totalBookings}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.confirmedBookings}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-emerald-700">
                {data.summary.confirmedBookings}
              </p>
            </Card>

            <Card variant="stat" className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {t.dashboard.cancelledBookings}
                </p>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <Clock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-red-700">
                {data.summary.cancelledBookings}
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader title={t.dashboard.quickActionsTitle} />
            <CardContent className="flex flex-wrap gap-3">
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" />}
                onClick={onQuickAddCampaign}
              >
                {t.dashboard.addCampaignAction}
              </Button>
              <Button
                variant="secondary"
                icon={<Plus className="h-4 w-4" />}
                onClick={onQuickAddClub}
              >
                {t.dashboard.addClubAction}
              </Button>
              <Button
                variant="secondary"
                icon={<Plus className="h-4 w-4" />}
                onClick={onQuickAddSport}
              >
                {t.dashboard.addSportAction}
              </Button>
              <Button
                variant="outline"
                icon={<DirectionalArrow className="h-4 w-4" />}
                onClick={() => onNavigate('bookings')}
              >
                {t.dashboard.viewBookingsAction}
              </Button>
              <Button
                variant="outline"
                icon={<DirectionalArrow className="h-4 w-4" />}
                onClick={() => onNavigate('players')}
              >
                {t.dashboard.viewPlayersAction}
              </Button>
              <Button
                variant="outline"
                icon={<DirectionalArrow className="h-4 w-4" />}
                onClick={() => onNavigate('campaigns')}
              >
                {t.dashboard.viewCampaignsAction}
              </Button>
              <Button
                variant="outline"
                icon={<DirectionalArrow className="h-4 w-4" />}
                onClick={() => onNavigate('clubs')}
              >
                {t.dashboard.viewClubsAction}
              </Button>
              <Button
                variant="outline"
                icon={<DirectionalArrow className="h-4 w-4" />}
                onClick={() => onNavigate('sports')}
              >
                {t.dashboard.viewSportsAction}
              </Button>
            </CardContent>
          </Card>

          {/* Upcoming Sessions & Bookings Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                title={t.dashboard.upcomingSessionsTitle}
                subtitle={t.dashboard.upcomingSessionsSubtitle}
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('campaigns')}>
                    {t.dashboard.viewCampaignsAction}
                  </Button>
                }
              />
              <CardContent>
                {data.upcomingSessions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {t.dashboard.noUpcomingSessions}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.upcomingSessions.map((sess) => (
                      <div
                        key={sess.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {sess.clubName} — {sess.campaignName}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <Badge variant="medical">
                              {lang === 'ar' ? sess.sportNameAr : sess.sportNameEn}
                            </Badge>
                            <span>{formatCairoDateOnly(sess.sessionDate, lang)}</span>
                            <span dir="ltr" className="font-mono">
                              {formatTimeDisplay(sess.startTime, lang)} -{' '}
                              {formatTimeDisplay(sess.endTime, lang)}
                            </span>
                          </div>
                        </div>
                        <Badge variant="success">
                          {sess.bookedCount} / {sess.totalCapacity}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader title={t.dashboard.bookingsByClubTitle} />
              <CardContent className="space-y-5">
                {data.bookingsByClub.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    {t.dashboard.noBookingDistributionYet}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.bookingsByClub.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-slate-800">
                          {lang === 'ar' ? item.labelAr : item.labelEn}
                        </span>
                        <Badge variant="medical">{item.count}</Badge>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-slate-100 pt-4">
                  <h3 className="mb-2.5 text-xs font-bold text-slate-700">
                    {t.dashboard.bookingsBySportTitle}
                  </h3>
                  {data.bookingsBySport.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      {t.dashboard.noBookingDistributionYet}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {data.bookingsBySport.map((item) => (
                        <Badge key={item.id} variant="neutral">
                          {lang === 'ar' ? item.labelAr : item.labelEn}: {item.count}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                title={t.dashboard.clubsOverviewTitle}
                subtitle={t.dashboard.clubsOverviewSubtitle}
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('clubs')}>
                    {t.dashboard.viewClubsAction}
                  </Button>
                }
              />
              <CardContent>
                {data.clubs.length === 0 ? (
                  <EmptyState
                    icon={<Building2 className="h-6 w-6" />}
                    title={t.clubs.emptyTitle}
                    description={t.clubs.emptyDescription}
                    action={
                      <Button variant="primary" size="sm" onClick={onQuickAddClub}>
                        {t.dashboard.addClubAction}
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.clubs.map((club) => (
                      <div
                        key={club.id}
                        className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900">{club.club_name}</p>
                            <span
                              dir="ltr"
                              className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                            >
                              {club.club_code}
                            </span>
                            <StatusBadge
                              status={club.status}
                              activeLabel={t.common.active}
                              inactiveLabel={t.common.inactive}
                            />
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {club.linkedSports.length === 0 ? (
                              <span className="text-xs text-slate-400">
                                {t.dashboard.noSportsLinked}
                              </span>
                            ) : (
                              club.linkedSports.map(({ sport }) => (
                                <Badge key={sport.id} variant="medical">
                                  {lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en}
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-xs font-semibold text-slate-500">
                          {club.linkedSports.length} {t.dashboard.sportsCountSuffix}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader
                title={t.dashboard.recentActivityTitle}
                subtitle={t.dashboard.recentActivitySubtitle}
              />
              <CardContent>
                {data.recentLogs.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardList className="h-6 w-6" />}
                    title={t.common.noData}
                    description={t.dashboard.noActivityYet}
                  />
                ) : (
                  <div className="space-y-3.5">
                    {data.recentLogs.map((log) => {
                      const actionLabel =
                        t.audit[log.action as keyof typeof t.audit] ?? log.action;
                      const actorLabel = log.admin?.full_name ?? t.common.systemActor;
                      return (
                        <div
                          key={log.id}
                          className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">{actionLabel}</p>
                            <span className="shrink-0 text-[11px] text-slate-400">
                              {formatDate(log.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {getAuditDetailsSummary(log, lang)}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-slate-400">
                            {actorLabel}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
