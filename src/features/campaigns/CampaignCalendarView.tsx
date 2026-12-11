import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Clock, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import { fetchSportsWithClubs } from '@/features/sports/sportsService';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay, getCairoTodayIso } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  CalendarSessionItem,
  CampaignWithStats,
  Club,
  Sport,
} from '@/types/domain';
import {
  CampaignStatusBadge,
  getCampaignCalendarChipClasses,
  SessionStatusBadge,
} from './campaignBadges';
import { fetchCalendarSessions, fetchCampaignsWithStats } from './campaignsService';
import { MonthCalendarGrid, type CalendarDayBadge } from './MonthCalendarGrid';
import { groupSessions } from './sessionGroups';

interface CampaignCalendarViewProps {
  onOpenCampaign: (campaignId: string) => void;
}

export function CampaignCalendarView({ onOpenCampaign }: CampaignCalendarViewProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const today = getCairoTodayIso();
  const [initYear, initMonth] = today.split('-').map(Number);

  const [year, setYear] = useState(initYear || 2026);
  const [monthIndex, setMonthIndex] = useState((initMonth || 1) - 1);
  const [selectedDate, setSelectedDate] = useState(today);

  const [campaigns, setCampaigns] = useState<CampaignWithStats[]>([]);
  const [sessions, setSessions] = useState<CalendarSessionItem[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [sports, setSports] = useState<Sport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [clubFilter, setClubFilter] = useState('ALL');
  const [sportFilter, setSportFilter] = useState('ALL');
  const [campaignFilter, setCampaignFilter] = useState('ALL');

  const loadCalendarData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campaignRows, sessionRows, clubRows, sportRows] = await Promise.all([
        fetchCampaignsWithStats(),
        fetchCalendarSessions(),
        fetchClubsWithSports(),
        fetchSportsWithClubs(),
      ]);
      setCampaigns(campaignRows);
      setSessions(sessionRows);
      setClubs(clubRows);
      setSports(sportRows);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadCalendarData();
  }, [loadCalendarData]);

  const filteredCampaigns = useMemo(
    () =>
      campaigns.filter((item) => {
        if (clubFilter !== 'ALL' && item.club_id !== clubFilter) return false;
        if (campaignFilter !== 'ALL' && item.id !== campaignFilter) return false;
        return true;
      }),
    [campaignFilter, campaigns, clubFilter],
  );

  const filteredSessions = useMemo(
    () =>
      sessions.filter((item) => {
        if (clubFilter !== 'ALL' && item.club.id !== clubFilter) return false;
        if (sportFilter !== 'ALL' && item.sport_id !== sportFilter) return false;
        if (campaignFilter !== 'ALL' && item.campaign_id !== campaignFilter) return false;
        return true;
      }),
    [campaignFilter, clubFilter, sessions, sportFilter],
  );

  const groupedFilteredSessions = useMemo(
    () => groupSessions(filteredSessions),
    [filteredSessions],
  );

  const daySessionGroups = useMemo(
    () => groupedFilteredSessions.filter((item) => item.session_date === selectedDate),
    [groupedFilteredSessions, selectedDate],
  );

  const dayCampaigns = useMemo(
    () =>
      filteredCampaigns.filter(
        (camp) => selectedDate >= camp.start_date && selectedDate <= camp.end_date,
      ),
    [filteredCampaigns, selectedDate],
  );

  const getDayMeta = useCallback(
    (dateStr: string) => {
      const matchingGroups = groupedFilteredSessions.filter((g) => g.session_date === dateStr);
      const matchingCampaigns = filteredCampaigns.filter(
        (c) => dateStr >= c.start_date && dateStr <= c.end_date,
      );

      const badges: CalendarDayBadge[] = matchingCampaigns.map((camp) => ({
        key: camp.id,
        label: camp.campaign_name,
        className: getCampaignCalendarChipClasses(camp.status),
      }));

      return {
        sessionsCount: matchingGroups.length,
        badges,
        isInCampaignSpan: matchingCampaigns.length > 0,
      };
    },
    [filteredCampaigns, groupedFilteredSessions],
  );

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t.campaigns.calendar.title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{t.campaigns.calendar.subtitle}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadCalendarData()}
            disabled={loading}
          >
            {t.common.refresh}
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
            aria-label={t.campaigns.clubLabel}
          >
            <option value="ALL">{t.campaigns.allClubs}</option>
            {clubs.map((club) => (
              <option key={club.id} value={club.id}>
                {club.club_name}
              </option>
            ))}
          </select>

          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
            aria-label={t.campaigns.sessions.sportLabel}
          >
            <option value="ALL">{t.campaigns.allSports}</option>
            {sports.map((sport) => (
              <option key={sport.id} value={sport.id}>
                {lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en}
              </option>
            ))}
          </select>

          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
            aria-label={t.campaigns.nameLabel}
          >
            <option value="ALL">{t.campaigns.allCampaigns}</option>
            {campaigns.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.campaign_name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
          {(['DRAFT', 'PUBLISHED', 'COMPLETED', 'CANCELLED'] as const).map((status) => (
            <span
              key={status}
              className={`rounded-md border px-2 py-0.5 ${getCampaignCalendarChipClasses(status)}`}
            >
              {t.campaigns.statuses[status]}
            </span>
          ))}
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {loading && campaigns.length === 0 ? (
        <Card className="flex min-h-[300px] items-center justify-center">
          <Spinner size="lg" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Card className="p-5 xl:col-span-8">
            <MonthCalendarGrid
              year={year}
              monthIndex={monthIndex}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onChangeMonth={(nextY, nextM) => {
                setYear(nextY);
                setMonthIndex(nextM);
              }}
              getDayMeta={getDayMeta}
            />
          </Card>

          <Card className="xl:col-span-4">
            <CardHeader
              title={t.campaigns.calendar.selectedDayTitle.replace(
                '{date}',
                formatDateOnly(selectedDate),
              )}
            />
            <CardContent className="space-y-4">
              {dayCampaigns.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500">
                    {t.campaigns.calendar.campaignsOnDay}
                  </p>
                  <div className="space-y-2">
                    {dayCampaigns.map((camp) => (
                      <div
                        key={camp.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {camp.campaign_name}
                            </p>
                            <CampaignStatusBadge status={camp.status} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {camp.club.club_name}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenCampaign(camp.id)}
                        >
                          {t.campaigns.calendar.openCampaignDetails}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {daySessionGroups.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon className="h-6 w-6" />}
                  title={t.common.noData}
                  description={t.campaigns.calendar.noDaySessions}
                />
              ) : (
                <div className="space-y-2.5">
                  {daySessionGroups.map((group) => (
                    <div
                      key={group.groupKey}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {group.sports.map((sp) => (
                            <span
                              key={sp.id}
                              className="rounded-md bg-[#E8F6FC] px-2 py-0.5 text-xs font-bold text-[#075B87]"
                            >
                              {lang === 'ar' ? sp.sport_name_ar : sp.sport_name_en}
                            </span>
                          ))}
                        </div>
                        <SessionStatusBadge status={group.status} />
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-medical-700">
                        {group.primarySession.campaign.campaign_name} ·{' '}
                        {group.primarySession.club.club_name}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatTimeDisplay(group.start_time, lang)} –{' '}
                          {formatTimeDisplay(group.end_time, lang)}
                        </span>
                        <span>
                          {group.timeIntervalsCount} {t.campaigns.sessions.slotsCountLabel} ·{' '}
                          {group.max_capacity} {t.campaigns.columns.capacity}
                        </span>
                      </div>
                      <div className="mt-2.5 flex justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenCampaign(group.primarySession.campaign_id)}
                        >
                          {t.campaigns.calendar.openCampaignDetails}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
