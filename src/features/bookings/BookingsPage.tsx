import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  Search,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { BookingDetailModal } from '@/features/bookings/BookingDetailModal';
import { fetchAllBookings } from '@/features/bookings/bookingsService';
import {
  generateAndDownloadBookingWordDoc,
  generateIndividualBookingPdfDocument,
} from '@/features/documents/documentsService';
import {
  countPositiveQuestionnaireFindings,
  normalizeQuestionnaireAnswers,
} from '@/features/questionnaires/questionnaireSchema';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { BookingWithDetails, SportsLevel } from '@/types/domain';

export function BookingsPage({
  onOpenPlayerProfile,
}: {
  onOpenPlayerProfile: (playerId: string) => void;
}) {
  const { lang, t } = useI18n();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<BookingWithDetails[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [generatingWordId, setGeneratingWordId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [campaignFilter, setCampaignFilter] = useState('ALL');
  const [sportFilter, setSportFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [slotFilter, setSlotFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'CANCELLED'>('ALL');

  const loadBookings = useCallback(async () => {
    try {
      const rows = await fetchAllBookings();
      setBookings(rows);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const filterOptions = useMemo(() => {
    const clubs = new Map<string, string>();
    const campaigns = new Map<string, { name: string; clubId: string }>();
    const sports = new Map<string, string>();
    const dates = new Set<string>();
    const slots = new Map<string, string>();

    for (const b of bookings) {
      clubs.set(b.club_id, b.club.club_name);
      campaigns.set(b.campaign_id, { name: b.campaign.campaign_name, clubId: b.club_id });
      sports.set(b.sport_id, lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en);
      dates.add(b.session.session_date);
      slots.set(
        b.slot_id,
        `${formatCairoDateOnly(b.session.session_date, lang)} (${formatTimeDisplay(b.slot.start_time, lang)})`,
      );
    }

    return {
      clubs: Array.from(clubs.entries()),
      campaigns: Array.from(campaigns.entries()).filter(
        ([, val]) => clubFilter === 'ALL' || val.clubId === clubFilter,
      ),
      sports: Array.from(sports.entries()),
      dates: Array.from(dates).sort((a, b) => a.localeCompare(b)),
      slots: Array.from(slots.entries()),
    };
  }, [bookings, clubFilter, lang]);

  const filteredBookings = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (clubFilter !== 'ALL' && b.club_id !== clubFilter) return false;
      if (campaignFilter !== 'ALL' && b.campaign_id !== campaignFilter) return false;
      if (sportFilter !== 'ALL' && b.sport_id !== sportFilter) return false;
      if (dateFilter !== 'ALL' && b.session.session_date !== dateFilter) return false;
      if (slotFilter !== 'ALL' && b.slot_id !== slotFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;

      if (!needle) return true;
      return (
        b.booking_reference.toLowerCase().includes(needle) ||
        b.player.full_name.toLowerCase().includes(needle) ||
        b.player.player_code.toLowerCase().includes(needle) ||
        b.player.identity_document_number.toLowerCase().includes(needle) ||
        b.player.phone.toLowerCase().includes(needle)
      );
    });
  }, [
    bookings,
    search,
    clubFilter,
    campaignFilter,
    sportFilter,
    dateFilter,
    slotFilter,
    statusFilter,
  ]);

  const stats = useMemo(() => {
    let confirmed = 0;
    let cancelled = 0;
    let withPositive = 0;
    for (const b of filteredBookings) {
      if (b.status === 'CONFIRMED') confirmed += 1;
      else if (b.status === 'CANCELLED') cancelled += 1;
      if (
        b.questionnaire &&
        countPositiveQuestionnaireFindings(
          normalizeQuestionnaireAnswers(b.questionnaire.answers),
        ) > 0
      ) {
        withPositive += 1;
      }
    }
    return {
      total: filteredBookings.length,
      confirmed,
      cancelled,
      withPositive,
    };
  }, [filteredBookings]);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId],
  );

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL BOOKINGS OPERATIONS"
        title={t.bookings.title}
        subtitle={t.bookings.subtitle}
        showCubes={false}
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.bookings.stats.total}</p>
              <p className="mt-1 text-2xl font-extrabold text-[#172B3A]">{stats.total}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
              <ClipboardList className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.bookings.stats.confirmed}</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.confirmed}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.bookings.stats.cancelled}</p>
              <p className="mt-1 text-2xl font-extrabold text-red-700">{stats.cancelled}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <XCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t.bookings.stats.withPositiveFindings}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-700">{stats.withPositive}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.bookings.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pe-4 ps-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-medical-500 focus:outline-none focus:ring-2 focus:ring-medical-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <select
              aria-label={t.bookings.allClubs}
              value={clubFilter}
              onChange={(e) => {
                setClubFilter(e.target.value);
                setCampaignFilter('ALL');
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allClubs}</option>
              {filterOptions.clubs.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label={t.bookings.allCampaigns}
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allCampaigns}</option>
              {filterOptions.campaigns.map(([id, info]) => (
                <option key={id} value={id}>
                  {info.name}
                </option>
              ))}
            </select>

            <select
              aria-label={t.bookings.allSports}
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allSports}</option>
              {filterOptions.sports.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label={t.bookings.allDates}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allDates}</option>
              {filterOptions.dates.map((d) => (
                <option key={d} value={d}>
                  {formatCairoDateOnly(d, lang)}
                </option>
              ))}
            </select>

            <select
              aria-label={t.bookings.allSlots}
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allSlots}</option>
              {filterOptions.slots.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label={t.bookings.allStatuses}
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'CONFIRMED' | 'CANCELLED')
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.bookings.allStatuses}</option>
              <option value="CONFIRMED">{t.bookings.statuses.CONFIRMED}</option>
              <option value="CANCELLED">{t.bookings.statuses.CANCELLED}</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Bookings Table */}
      {filteredBookings.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title={t.bookings.noBookingsTitle}
          description={t.bookings.noBookingsDesc}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600">
                  <th className="px-4 py-3 text-start">{t.bookings.columns.reference}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.player}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.clubCampaign}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.sportDate}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.slotTime}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.ageLevel}</th>
                  <th className="px-4 py-3 text-start">{t.bookings.columns.status}</th>
                  <th className="px-4 py-3 text-end">{t.bookings.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((b) => {
                  const findingsCount = b.questionnaire
                    ? countPositiveQuestionnaireFindings(
                        normalizeQuestionnaireAnswers(b.questionnaire.answers),
                      )
                    : 0;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 align-top">
                        <span
                          dir="ltr"
                          className="inline-block rounded-md bg-medical-50 px-2 py-0.5 font-mono text-xs font-bold text-medical-700"
                        >
                          {b.booking_reference}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-bold text-slate-900">{b.player.full_name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          <span dir="ltr" className="font-mono">
                            {b.player.player_code}
                          </span>{' '}
                          •{' '}
                          <span dir="ltr" className="font-mono">
                            {b.player.phone}
                          </span>
                        </p>
                        {findingsCount > 0 && (
                          <Badge variant="danger" className="mt-1">
                            {t.questionnaire.positiveFindings}: {findingsCount}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <p className="font-semibold text-slate-900">{b.club.club_name}</p>
                        <p className="mt-0.5 text-slate-500">{b.campaign.campaign_name}</p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <p className="font-semibold text-slate-900">
                          {lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en}
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {formatCairoDateOnly(b.session.session_date, lang)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <span dir="ltr" className="font-mono font-semibold text-slate-800">
                          {formatTimeDisplay(b.slot.start_time, lang)} -{' '}
                          {formatTimeDisplay(b.slot.end_time, lang)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-slate-700">
                        <p className="font-semibold">{b.age_at_examination}</p>
                        <p className="mt-0.5 text-slate-500">
                          {t.publicBooking.sportsLevels[b.sports_level as SportsLevel]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <Badge variant={b.status === 'CONFIRMED' ? 'success' : 'danger'}>
                          {t.bookings.statuses[b.status as 'CONFIRMED' | 'CANCELLED']}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-end align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Download className="h-3.5 w-3.5" />}
                            loading={generatingPdfId === b.id}
                            onClick={async () => {
                              setGeneratingPdfId(b.id);
                              try {
                                await generateIndividualBookingPdfDocument(b, {
                                  triggerDownload: true,
                                });
                                showToast('success', t.bookings.pdfGeneratedSuccess);
                              } catch (err) {
                                showToast('error', mapSupabaseError(err, lang));
                              } finally {
                                setGeneratingPdfId(null);
                              }
                            }}
                          >
                            {t.bookings.generatePdfBtn}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Download className="h-3.5 w-3.5" />}
                            loading={generatingWordId === b.id}
                            onClick={async () => {
                              setGeneratingWordId(b.id);
                              try {
                                await generateAndDownloadBookingWordDoc(b);
                                showToast('success', t.bookings.wordGeneratedSuccess);
                              } catch (err) {
                                showToast('error', mapSupabaseError(err, lang));
                              } finally {
                                setGeneratingWordId(null);
                              }
                            }}
                          >
                            {t.bookings.downloadWordBtn}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedBookingId(b.id)}
                          >
                            {t.bookings.viewDetailsBtn}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <BookingDetailModal
        open={Boolean(selectedBooking)}
        booking={selectedBooking}
        onClose={() => setSelectedBookingId(null)}
        onRefresh={loadBookings}
        onOpenPlayerProfile={onOpenPlayerProfile}
      />
    </div>
  );
}
