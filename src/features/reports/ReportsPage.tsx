import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { fetchAllBookings } from '@/features/bookings/bookingsService';
import { fetchCampaignsWithStats } from '@/features/campaigns/campaignsService';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import {
  generateDailyBookingsWorkbook,
  generateHistoricalClubWorkbook,
} from '@/features/reports/excelReportService';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { BookingWithDetails, CampaignWithStats, ClubWithSports } from '@/types/domain';

type ReportsTab = 'daily' | 'historical';

export function ReportsPage() {
  const { lang, t } = useI18n();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ReportsTab>('daily');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [clubs, setClubs] = useState<ClubWithSports[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignWithStats[]>([]);
  const [bookings, setBookings] = useState<BookingWithDetails[]>([]);

  // Daily filters
  const [dailyClubId, setDailyClubId] = useState('');
  const [dailyCampaignId, setDailyCampaignId] = useState('');
  const [dailyDate, setDailyDate] = useState('');

  // Historical filters
  const [histClubId, setHistClubId] = useState('');
  const [histYear, setHistYear] = useState('ALL');
  const [histCampaignId, setHistCampaignId] = useState('ALL');
  const [histSportId, setHistSportId] = useState('ALL');
  const [histDate, setHistDate] = useState('ALL');

  const loadData = useCallback(async () => {
    try {
      const [clubList, campaignList, bookingList] = await Promise.all([
        fetchClubsWithSports(),
        fetchCampaignsWithStats(),
        fetchAllBookings(),
      ]);
      setClubs(clubList);
      setCampaigns(campaignList);
      setBookings(bookingList);

      if (clubList.length > 0) {
        setDailyClubId((prev) => prev || clubList[0].id);
        setHistClubId((prev) => prev || clubList[0].id);
      }
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Scoped campaigns for Daily tab
  const dailyCampaigns = useMemo(
    () => campaigns.filter((c) => !dailyClubId || c.club_id === dailyClubId),
    [campaigns, dailyClubId],
  );

  useEffect(() => {
    if (dailyCampaigns.length > 0 && !dailyCampaigns.some((c) => c.id === dailyCampaignId)) {
      setDailyCampaignId(dailyCampaigns[0].id);
    } else if (dailyCampaigns.length === 0) {
      setDailyCampaignId('');
    }
  }, [dailyCampaigns, dailyCampaignId]);

  const availableDailyDates = useMemo(() => {
    const dates = new Set<string>();
    for (const b of bookings) {
      if (b.campaign_id === dailyCampaignId && b.status === 'CONFIRMED') {
        dates.add(b.session.session_date);
      }
    }
    const sorted = Array.from(dates).sort((a, b) => a.localeCompare(b));
    if (sorted.length === 0) {
      const camp = campaigns.find((c) => c.id === dailyCampaignId);
      if (camp) return [camp.start_date];
    }
    return sorted;
  }, [bookings, campaigns, dailyCampaignId]);

  useEffect(() => {
    if (availableDailyDates.length > 0 && !availableDailyDates.includes(dailyDate)) {
      setDailyDate(availableDailyDates[0]);
    } else if (availableDailyDates.length === 0) {
      setDailyDate('');
    }
  }, [availableDailyDates, dailyDate]);

  const dailyPreviewStats = useMemo(() => {
    const confirmed = bookings.filter(
      (b) =>
        b.campaign_id === dailyCampaignId &&
        b.session.session_date === dailyDate &&
        b.status === 'CONFIRMED',
    );
    const sports = new Set(confirmed.map((b) => b.sport_id));
    const slots = new Set(confirmed.map((b) => b.slot_id));
    return {
      confirmedCount: confirmed.length,
      sportsCount: sports.size,
      slotsCount: slots.size,
    };
  }, [bookings, dailyCampaignId, dailyDate]);

  // Historical scope & filters
  const historicalClubBookings = useMemo(
    () =>
      bookings.filter((b) => histClubId === 'ALL' || b.club_id === histClubId),
    [bookings, histClubId],
  );

  const histFilterOptions = useMemo(() => {
    const years = new Set<string>();
    const camps = new Map<string, string>();
    const sports = new Map<string, string>();
    const dates = new Set<string>();

    for (const b of historicalClubBookings) {
      years.add(b.session.session_date.slice(0, 4));
      camps.set(b.campaign_id, b.campaign.campaign_name);
      sports.set(b.sport_id, lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en);
      dates.add(b.session.session_date);
    }

    return {
      years: Array.from(years).sort((a, b) => b.localeCompare(a)),
      campaigns: Array.from(camps.entries()),
      sports: Array.from(sports.entries()),
      dates: Array.from(dates).sort((a, b) => b.localeCompare(a)),
    };
  }, [historicalClubBookings, lang]);

  const filteredHistoricalBookings = useMemo(() => {
    return historicalClubBookings.filter((b) => {
      if (histYear !== 'ALL' && b.session.session_date.slice(0, 4) !== histYear) return false;
      if (histCampaignId !== 'ALL' && b.campaign_id !== histCampaignId) return false;
      if (histSportId !== 'ALL' && b.sport_id !== histSportId) return false;
      if (histDate !== 'ALL' && b.session.session_date !== histDate) return false;
      return true;
    });
  }, [historicalClubBookings, histYear, histCampaignId, histSportId, histDate]);

  const historicalStats = useMemo(() => {
    const uniquePlayers = new Set(filteredHistoricalBookings.map((b) => b.player_id));
    const cancelledCount = filteredHistoricalBookings.filter(
      (b) => b.status === 'CANCELLED',
    ).length;
    return {
      uniquePlayersCount: uniquePlayers.size,
      totalBookingsCount: filteredHistoricalBookings.length,
      cancelledCount,
    };
  }, [filteredHistoricalBookings]);

  const handleExportDaily = async () => {
    const club = clubs.find((c) => c.id === dailyClubId);
    const campaign = campaigns.find((c) => c.id === dailyCampaignId);
    if (!club || !campaign || !dailyDate) return;

    setExporting(true);
    try {
      const res = await generateDailyBookingsWorkbook({
        clubId: club.id,
        clubName: club.club_name,
        campaignId: campaign.id,
        campaignName: campaign.campaign_name,
        sessionDate: dailyDate,
        bookings,
        slotsCount: dailyPreviewStats.slotsCount,
        download: true,
      });
      showToast('success', t.reports.exportSuccessMsg.replace('{fileName}', res.fileName));
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setExporting(false);
    }
  };

  const handleExportHistorical = async (
    mode: 'FULL' | 'UNIQUE_PLAYERS_ONLY' | 'BOOKING_HISTORY_ONLY',
  ) => {
    const clubName =
      histClubId === 'ALL'
        ? 'All_Clubs'
        : clubs.find((c) => c.id === histClubId)?.club_name ?? 'Club';

    setExporting(true);
    try {
      const res = await generateHistoricalClubWorkbook({
        clubId: histClubId || 'ALL',
        clubName,
        bookings: filteredHistoricalBookings,
        mode,
        yearFilter: histYear,
        download: true,
      });
      showToast('success', t.reports.exportSuccessMsg.replace('{fileName}', res.fileName));
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL ANALYTICS & EXCEL REPORTS"
        title={t.reports.title}
        subtitle={t.reports.subtitle}
        showCubes
      />

      {/* Strict Operational Privacy Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/90 bg-emerald-50/75 px-4 py-3 text-xs font-medium text-emerald-950 shadow-2xs">
        <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-700" />
        <span>{t.reports.privacyBanner}</span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#217FB3]/12 pb-3">
        {(
          [
            ['daily', FileSpreadsheet],
            ['historical', Users],
          ] as const
        ).map(([key, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all duration-200 ${
              tab === key
                ? 'medcall-btn-primary text-white shadow-sm'
                : 'bg-white/90 text-slate-600 ring-1 ring-[#217FB3]/18 hover:bg-[#E8F6FC]/60 hover:text-[#075B87]'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{t.reports.tabs[key]}</span>
          </button>
        ))}
      </div>

      {tab === 'daily' && (
        <Card>
          <CardHeader title={t.reports.tabs.daily} />
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {t.reports.selectClubLabel}
                </label>
                <select
                  value={dailyClubId}
                  onChange={(e) => setDailyClubId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"
                >
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.club_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {t.reports.selectCampaignLabel}
                </label>
                <select
                  value={dailyCampaignId}
                  onChange={(e) => setDailyCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"
                >
                  {dailyCampaigns.length === 0 ? (
                    <option value="">—</option>
                  ) : (
                    dailyCampaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.campaign_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {t.reports.selectDateLabel}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={dailyDate}
                  onChange={(e) => setDailyDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"
                />
              </div>
            </div>

            {availableDailyDates.length > 0 && dailyCampaignId && (
              <div className="flex flex-wrap gap-2">
                {availableDailyDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDailyDate(d)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      dailyDate === d
                        ? 'border-medical-500 bg-medical-50 text-medical-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {formatCairoDateOnly(d, lang)}
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-[#217FB3]/15 bg-[#E8F6FC]/40 p-4">
              <h3 className="mb-3 text-xs font-bold text-[#075B87]">
                {t.reports.dailySummaryTitle}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.dailyPlayersCount}</p>
                  <p className="mt-1 text-xl font-extrabold text-[#217FB3]">
                    {dailyPreviewStats.confirmedCount}
                  </p>
                </div>
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.dailySportsCount}</p>
                  <p className="mt-1 text-xl font-extrabold text-[#172B3A]">
                    {dailyPreviewStats.sportsCount}
                  </p>
                </div>
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.dailySlotsCount}</p>
                  <p className="mt-1 text-xl font-extrabold text-[#172B3A]">
                    {dailyPreviewStats.slotsCount}
                  </p>
                </div>
              </div>
              {dailyPreviewStats.confirmedCount === 0 && (
                <p className="mt-3 text-xs font-medium text-amber-800">
                  {t.reports.noDailyBookingsWarning}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                icon={<FileSpreadsheet className="h-4 w-4" />}
                loading={exporting}
                disabled={!dailyClubId || !dailyCampaignId || !dailyDate || exporting}
                onClick={() => void handleExportDaily()}
              >
                {t.reports.generateDailyExcelBtn}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'historical' && (
        <Card>
          <CardHeader title={t.reports.tabs.historical} />
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.reports.selectClubLabel}
                </label>
                <select
                  value={histClubId}
                  onChange={(e) => {
                    setHistClubId(e.target.value);
                    setHistCampaignId('ALL');
                    setHistSportId('ALL');
                    setHistDate('ALL');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">{t.bookings.allClubs}</option>
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.club_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.reports.selectYearLabel}
                </label>
                <select
                  value={histYear}
                  onChange={(e) => setHistYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">{t.reports.allYearsOption}</option>
                  {histFilterOptions.years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.reports.selectCampaignLabel}
                </label>
                <select
                  value={histCampaignId}
                  onChange={(e) => setHistCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">{t.reports.allCampaignsOption}</option>
                  {histFilterOptions.campaigns.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.reports.selectSportLabel}
                </label>
                <select
                  value={histSportId}
                  onChange={(e) => setHistSportId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">{t.reports.allSportsOption}</option>
                  {histFilterOptions.sports.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.reports.selectDateLabel}
                </label>
                <select
                  value={histDate}
                  onChange={(e) => setHistDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">{t.reports.allDatesOption}</option>
                  {histFilterOptions.dates.map((d) => (
                    <option key={d} value={d}>
                      {formatCairoDateOnly(d, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-[#217FB3]/15 bg-[#E8F6FC]/40 p-4">
              <h3 className="mb-3 text-xs font-bold text-[#075B87]">
                {t.reports.historicalSummaryTitle}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.uniquePlayersCountLabel}</p>
                  <p className="mt-1 text-xl font-extrabold text-[#217FB3]">
                    {historicalStats.uniquePlayersCount}
                  </p>
                </div>
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.totalHistoryBookingsLabel}</p>
                  <p className="mt-1 text-xl font-extrabold text-[#172B3A]">
                    {historicalStats.totalBookingsCount}
                  </p>
                </div>
                <div className="medcall-stat-card rounded-xl p-3.5">
                  <p className="text-xs text-slate-500">{t.reports.cancelledInHistoryLabel}</p>
                  <p className="mt-1 text-xl font-extrabold text-red-700">
                    {historicalStats.cancelledCount}
                  </p>
                </div>
              </div>
              {historicalStats.totalBookingsCount === 0 && (
                <p className="mt-3 text-xs font-medium text-amber-800">
                  {t.reports.noHistoricalRecordsWarning}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                variant="outline"
                loading={exporting}
                disabled={exporting || historicalStats.totalBookingsCount === 0}
                onClick={() => void handleExportHistorical('UNIQUE_PLAYERS_ONLY')}
              >
                {t.reports.generateUniquePlayersOnlyBtn}
              </Button>
              <Button
                variant="outline"
                loading={exporting}
                disabled={exporting || historicalStats.totalBookingsCount === 0}
                onClick={() => void handleExportHistorical('BOOKING_HISTORY_ONLY')}
              >
                {t.reports.generateBookingHistoryOnlyBtn}
              </Button>
              <Button
                variant="primary"
                icon={<FileSpreadsheet className="h-4 w-4" />}
                loading={exporting}
                disabled={exporting || historicalStats.totalBookingsCount === 0}
                onClick={() => void handleExportHistorical('FULL')}
              >
                {t.reports.generateHistoricalExcelBtn}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
