import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { fetchAllBookings } from '@/features/bookings/bookingsService';
import {
  downloadPrivateDocument,
  fetchGeneratedDocuments,
  generateAndPrintBatchForms,
  generateBulkWordZipPackage,
  generateBulkZipPackage,
  generateIndividualBookingPdfDocument,
  triggerBlobDownload,
  type BulkPdfProgress,
  type BulkZipResult,
} from '@/features/documents/documentsService';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  BookingWithDetails,
  DocumentType,
  GeneratedDocumentWithDetails,
} from '@/types/domain';

type FormsTab = 'bulkPdf' | 'bulkPrint' | 'history';

export function FormsCenterPage() {
  const { lang, t, formatDate } = useI18n();
  const { showToast } = useToast();

  const [tab, setTab] = useState<FormsTab>('bulkPdf');
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<BookingWithDetails[]>([]);
  const [historyRows, setHistoryRows] = useState<GeneratedDocumentWithDetails[]>([]);

  // Filters
  const [clubFilter, setClubFilter] = useState('ALL');
  const [campaignFilter, setCampaignFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [sportFilter, setSportFilter] = useState('ALL');
  const [slotFilter, setSlotFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'CANCELLED'>('ALL');
  const [excludeCancelled, setExcludeCancelled] = useState(true);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [generatingSingleId, setGeneratingSingleId] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  // Bulk ZIP state
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkWordRunning, setBulkWordRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkPdfProgress | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkZipResult | null>(null);

  // Bulk Print state
  const [printingBatch, setPrintingBatch] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [bookingList, docHistory] = await Promise.all([
        fetchAllBookings(),
        fetchGeneratedDocuments(200),
      ]);
      setBookings(bookingList);
      setHistoryRows(docHistory);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filterOptions = useMemo(() => {
    const clubs = new Map<string, string>();
    const campaigns = new Map<string, { name: string; clubId: string }>();
    const dates = new Set<string>();
    const sports = new Map<string, string>();
    const slots = new Map<string, string>();

    for (const b of bookings) {
      clubs.set(b.club_id, b.club.club_name);
      campaigns.set(b.campaign_id, { name: b.campaign.campaign_name, clubId: b.club_id });
      if (campaignFilter === 'ALL' || b.campaign_id === campaignFilter) {
        dates.add(b.session.session_date);
        sports.set(b.sport_id, lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en);
        slots.set(
          b.slot_id,
          `${formatCairoDateOnly(b.session.session_date, lang)} | ${formatTimeDisplay(b.slot.start_time, lang)}`,
        );
      }
    }

    return {
      clubs: Array.from(clubs.entries()),
      campaigns: Array.from(campaigns.entries()).filter(
        ([, val]) => clubFilter === 'ALL' || val.clubId === clubFilter,
      ),
      dates: Array.from(dates).sort((a, b) => a.localeCompare(b)),
      sports: Array.from(sports.entries()),
      slots: Array.from(slots.entries()),
    };
  }, [bookings, clubFilter, campaignFilter, lang]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (excludeCancelled && b.status === 'CANCELLED') return false;
      if (clubFilter !== 'ALL' && b.club_id !== clubFilter) return false;
      if (campaignFilter !== 'ALL' && b.campaign_id !== campaignFilter) return false;
      if (dateFilter !== 'ALL' && b.session.session_date !== dateFilter) return false;
      if (sportFilter !== 'ALL' && b.sport_id !== sportFilter) return false;
      if (slotFilter !== 'ALL' && b.slot_id !== slotFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      return true;
    });
  }, [
    bookings,
    excludeCancelled,
    clubFilter,
    campaignFilter,
    dateFilter,
    sportFilter,
    slotFilter,
    statusFilter,
  ]);

  const selectedBookings = useMemo(
    () => filteredBookings.filter((b) => selectedIds.has(b.id)),
    [filteredBookings, selectedIds],
  );

  const bookingsById = useMemo(() => {
    const map = new Map<string, BookingWithDetails>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filteredBookings.map((b) => b.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const resolveBatchBaseName = (): string => {
    const first = selectedBookings[0];
    if (!first) return 'MEDCALL_Forms';
    const clubPart = first.club.club_name;
    const campPart = campaignFilter !== 'ALL' ? first.campaign.campaign_name : '';
    const datePart = dateFilter !== 'ALL' ? dateFilter : '';
    return [clubPart, campPart, datePart, 'Forms'].filter(Boolean).join('_');
  };

  const handleGenerateSingle = async (booking: BookingWithDetails) => {
    setGeneratingSingleId(booking.id);
    try {
      await generateIndividualBookingPdfDocument(booking, { triggerDownload: true });
      showToast('success', t.bookings.pdfGeneratedSuccess);
      const updatedHistory = await fetchGeneratedDocuments(200);
      setHistoryRows(updatedHistory);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setGeneratingSingleId(null);
    }
  };

  const runBulkGeneration = async (targetBookings: BookingWithDetails[]) => {
    if (targetBookings.length === 0) return;
    setBulkRunning(true);
    setBulkResult(null);
    setBulkProgress({
      total: targetBookings.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
      currentPlayerName: targetBookings[0].player.full_name,
    });

    try {
      const res = await generateBulkZipPackage(
        targetBookings,
        resolveBatchBaseName(),
        (prog) => setBulkProgress(prog),
      );
      setBulkResult(res);
      triggerBlobDownload(res.zipBlob, res.zipFileName);
      showToast(
        'success',
        t.forms.zipReadyMessage
          .replace('{fileName}', res.zipFileName)
          .replace('{count}', String(res.pdfEntriesCount)),
      );
      const updatedHistory = await fetchGeneratedDocuments(200);
      setHistoryRows(updatedHistory);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setBulkRunning(false);
    }
  };

  const runBulkWordGeneration = async (targetBookings: BookingWithDetails[]) => {
    if (targetBookings.length === 0) return;
    setBulkWordRunning(true);
    try {
      const res = await generateBulkWordZipPackage(
        targetBookings,
        `${resolveBatchBaseName()}_Word`,
      );
      showToast(
        'success',
        t.forms.zipReadyMessage
          .replace('{fileName}', res.zipFileName)
          .replace('{count}', String(res.entriesCount)),
      );
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setBulkWordRunning(false);
    }
  };

  const handlePrintSelectedBatch = async () => {
    if (selectedBookings.length === 0) return;
    setPrintingBatch(true);
    try {
      const res = await generateAndPrintBatchForms(selectedBookings, resolveBatchBaseName());
      showToast(
        'success',
        t.forms.printBatchReadyMessage
          .replace('{pages}', String(res.pageCount))
          .replace('{count}', String(selectedBookings.length)),
      );
      setPrintPreviewOpen(false);
      const updatedHistory = await fetchGeneratedDocuments(200);
      setHistoryRows(updatedHistory);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setPrintingBatch(false);
    }
  };

  const handleRedownloadHistoryDoc = async (doc: GeneratedDocumentWithDetails) => {
    setDownloadingDocId(doc.id);
    try {
      const fallback = doc.booking_id ? bookingsById.get(doc.booking_id) : undefined;
      await downloadPrivateDocument(doc, fallback);
      const updatedHistory = await fetchGeneratedDocuments(200);
      setHistoryRows(updatedHistory);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setDownloadingDocId(null);
    }
  };

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL MEDICAL FORMS & PDF ENGINE"
        title={t.forms.title}
        subtitle={t.forms.subtitle}
        showCubes
        actions={
          <Button
            variant="outline"
            size="sm"
            className="!border-white/30 !bg-white/15 !text-white hover:!bg-white/25 hover:!border-white/50"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void loadData()}
          >
            {t.common.refresh}
          </Button>
        }
      />

      {/* Draft Template Notice (Section 2 transparency) */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/85 px-4 py-3 text-xs font-medium text-amber-950 shadow-2xs">
        <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700" />
        <span>{t.forms.draftTemplateNotice}</span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#217FB3]/12 pb-3">
        {(
          [
            ['bulkPdf', FileArchive],
            ['bulkPrint', Printer],
            ['history', History],
          ] as const
        ).map(([tabKey, Icon]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setTab(tabKey)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all duration-200 ${
              tab === tabKey
                ? 'medcall-btn-primary text-white shadow-sm'
                : 'bg-white/90 text-slate-600 ring-1 ring-[#217FB3]/18 hover:bg-[#E8F6FC]/60 hover:text-[#075B87]'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{t.forms.tabs[tabKey]}</span>
          </button>
        ))}
      </div>

      {tab !== 'history' && (
        <>
          {/* Filters & Selection Controls */}
          <Card>
            <CardHeader
              title={t.forms.filtersTitle}
              action={
                <Badge variant="medical">
                  {t.forms.selectedCountLabel.replace('{count}', String(selectedBookings.length))}
                </Badge>
              }
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <select
                  aria-label={t.bookings.allClubs}
                  value={clubFilter}
                  onChange={(e) => {
                    setClubFilter(e.target.value);
                    setCampaignFilter('ALL');
                    setDateFilter('ALL');
                    setSportFilter('ALL');
                    setSlotFilter('ALL');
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
                  onChange={(e) => {
                    setCampaignFilter(e.target.value);
                    setDateFilter('ALL');
                    setSlotFilter('ALL');
                  }}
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
                  disabled={excludeCancelled}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 disabled:bg-slate-100"
                >
                  <option value="ALL">{t.bookings.allStatuses}</option>
                  <option value="CONFIRMED">{t.bookings.statuses.CONFIRMED}</option>
                  <option value="CANCELLED">{t.bookings.statuses.CANCELLED}</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={excludeCancelled}
                    onChange={(e) => {
                      setExcludeCancelled(e.target.checked);
                      if (e.target.checked && statusFilter === 'CANCELLED') {
                        setStatusFilter('ALL');
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-medical-600 focus:ring-medical-500"
                  />
                  <span>{t.forms.excludeCancelledLabel}</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={filteredBookings.length === 0}
                    onClick={handleSelectAllFiltered}
                  >
                    {t.forms.selectAllFiltered} ({filteredBookings.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={selectedIds.size === 0}
                    onClick={handleClearSelection}
                  >
                    {t.forms.clearSelection}
                  </Button>

                  {tab === 'bulkPdf' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<FileArchive className="h-4 w-4" />}
                        loading={bulkRunning}
                        disabled={selectedBookings.length === 0 || bulkRunning || bulkWordRunning}
                        onClick={() => void runBulkGeneration(selectedBookings)}
                      >
                        {t.forms.generateIndividualsBtn}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<FileArchive className="h-4 w-4" />}
                        loading={bulkWordRunning}
                        disabled={selectedBookings.length === 0 || bulkRunning || bulkWordRunning}
                        onClick={() => void runBulkWordGeneration(selectedBookings)}
                      >
                        {lang === 'ar' ? 'تحميل ملفات Word (ZIP)' : 'Download Word ZIP'}
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={selectedBookings.length === 0 || printingBatch}
                        onClick={() => setPrintPreviewOpen(true)}
                      >
                        {t.forms.previewPrintBatchBtn}
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Printer className="h-4 w-4" />}
                        loading={printingBatch}
                        disabled={selectedBookings.length === 0 || printingBatch}
                        onClick={() => void handlePrintSelectedBatch()}
                      >
                        {t.forms.printSelectedBtn}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bulk ZIP Progress & Results Panel */}
          {tab === 'bulkPdf' && (bulkProgress || bulkResult) && (
            <Card className="border-medical-200 bg-medical-50/40">
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {t.forms.bulkProgressTitle}
                  </h3>
                  {bulkProgress && (
                    <span className="text-xs font-semibold text-medical-800">
                      {t.forms.progressStats
                        .replace('{total}', String(bulkProgress.total))
                        .replace('{succeeded}', String(bulkProgress.succeeded))
                        .replace('{failed}', String(bulkProgress.failed))}
                    </span>
                  )}
                </div>

                {bulkProgress && (
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-medical-600 transition-all duration-200"
                      style={{
                        width: `${Math.round((bulkProgress.processed / Math.max(1, bulkProgress.total)) * 100)}%`,
                      }}
                    />
                  </div>
                )}

                {bulkResult && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>
                        {t.forms.zipReadyMessage
                          .replace('{fileName}', bulkResult.zipFileName)
                          .replace('{count}', String(bulkResult.pdfEntriesCount))}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {bulkResult.failedItems.length > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() =>
                            void runBulkGeneration(
                              bulkResult.failedItems.map((item) => item.booking),
                            )
                          }
                        >
                          {t.forms.retryFailedBtn} ({bulkResult.failedItems.length})
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Download className="h-3.5 w-3.5" />}
                        onClick={() => triggerBlobDownload(bulkResult.zipBlob, bulkResult.zipFileName)}
                      >
                        {t.forms.downloadZipBtn}
                      </Button>
                    </div>
                  </div>
                )}

                {bulkResult && bulkResult.failedItems.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-white p-3 text-xs text-red-800">
                    <p className="mb-1 font-bold">{t.forms.failedItemsTitle}:</p>
                    <ul className="space-y-1">
                      {bulkResult.failedItems.map((f) => (
                        <li key={f.booking.id}>
                          {f.booking.player.full_name} ({f.booking.booking_reference}): {f.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Bookings Table */}
          {filteredBookings.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title={t.forms.noMatchingBookings}
              description={t.bookings.noBookingsDesc}
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600">
                      <th className="w-10 px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={t.forms.selectAllFiltered}
                          checked={
                            filteredBookings.length > 0 &&
                            filteredBookings.every((b) => selectedIds.has(b.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) handleSelectAllFiltered();
                            else handleClearSelection();
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-medical-600"
                        />
                      </th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.reference}</th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.player}</th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.clubCampaign}</th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.sportDate}</th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.slotTime}</th>
                      <th className="px-4 py-3 text-start">{t.bookings.columns.status}</th>
                      <th className="px-4 py-3 text-end">{t.bookings.columns.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBookings.map((b) => {
                      const checked = selectedIds.has(b.id);
                      return (
                        <tr
                          key={b.id}
                          className={checked ? 'bg-medical-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="px-4 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelect(b.id)}
                              className="h-4 w-4 rounded border-slate-300 text-medical-600"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <span
                              dir="ltr"
                              className="inline-block rounded bg-medical-50 px-2 py-0.5 font-mono text-xs font-bold text-medical-700"
                            >
                              {b.booking_reference}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">{b.player.full_name}</p>
                            <p dir="ltr" className="text-xs text-slate-500 font-mono">
                              {b.player.player_code}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-semibold text-slate-800">{b.club.club_name}</p>
                            <p className="text-slate-500">{b.campaign.campaign_name}</p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-semibold text-slate-800">
                              {lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en}
                            </p>
                            <p className="text-slate-500">
                              {formatCairoDateOnly(b.session.session_date, lang)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span dir="ltr" className="font-mono text-slate-700">
                              {formatTimeDisplay(b.slot.start_time, lang)} -{' '}
                              {formatTimeDisplay(b.slot.end_time, lang)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={b.status === 'CONFIRMED' ? 'success' : 'danger'}>
                              {t.bookings.statuses[b.status as 'CONFIRMED' | 'CANCELLED']}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-end">
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<Download className="h-3.5 w-3.5" />}
                              loading={generatingSingleId === b.id}
                              onClick={() => void handleGenerateSingle(b)}
                            >
                              {t.bookings.generatePdfBtn}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* History Tab */}
      {tab === 'history' && (
        <>
          {historyRows.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" />}
              title={t.forms.noHistoryTitle}
              description={t.forms.noHistoryDesc}
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600">
                      <th className="px-4 py-3 text-start">{t.forms.historyColumns.fileName}</th>
                      <th className="px-4 py-3 text-start">{t.forms.historyColumns.docType}</th>
                      <th className="px-4 py-3 text-start">
                        {t.forms.historyColumns.templateVersion}
                      </th>
                      <th className="px-4 py-3 text-start">
                        {t.forms.historyColumns.recordCount}
                      </th>
                      <th className="px-4 py-3 text-start">{t.forms.historyColumns.status}</th>
                      <th className="px-4 py-3 text-start">{t.forms.historyColumns.generatedBy}</th>
                      <th className="px-4 py-3 text-start">{t.forms.historyColumns.generatedAt}</th>
                      <th className="px-4 py-3 text-end">{t.forms.historyColumns.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyRows.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{doc.file_name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {doc.player?.full_name ?? doc.club?.club_name ?? '—'}
                            {doc.campaign ? ` • ${doc.campaign.campaign_name}` : ''}
                          </p>
                          {doc.error_message && (
                            <p className="mt-0.5 text-xs text-red-600">{doc.error_message}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <Badge variant="medical">
                            {t.forms.docTypes[doc.document_type as DocumentType] ??
                              doc.document_type}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {doc.template_version}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-800">
                          {doc.record_count}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={doc.generation_status === 'GENERATED' ? 'success' : 'danger'}
                          >
                            {t.forms.statuses[doc.generation_status as 'GENERATED' | 'FAILED'] ??
                              doc.generation_status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {doc.admin?.full_name ?? t.common.systemActor}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDate(doc.generated_at)}
                        </td>
                        <td className="px-4 py-3 text-end">
                          {doc.document_type === 'INDIVIDUAL_PDF' &&
                          doc.generation_status === 'GENERATED' &&
                          (doc.storage_path || doc.booking_id) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<Download className="h-3.5 w-3.5" />}
                              loading={downloadingDocId === doc.id}
                              onClick={() => void handleRedownloadHistoryDoc(doc)}
                            >
                              {t.forms.redownloadPdfBtn}
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Batch Print Preview Modal */}
      <Modal
        open={printPreviewOpen}
        onClose={() => setPrintPreviewOpen(false)}
        title={t.forms.printPreviewModalTitle}
        subtitle={t.forms.printPreviewSubtitle}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setPrintPreviewOpen(false)}>
              {t.common.close}
            </Button>
            <Button
              variant="primary"
              icon={<Printer className="h-4 w-4" />}
              loading={printingBatch}
              onClick={() => void handlePrintSelectedBatch()}
            >
              {t.forms.openPdfPrintDialogBtn} ({selectedBookings.length * 2})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-medical-100 bg-medical-50/70 px-4 py-2.5 text-xs font-medium text-medical-900">
            {t.forms.printIsolationHint}
          </div>

          <div className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {selectedBookings.map((b, idx) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <span className="font-bold text-slate-900">
                    {idx + 1}. {b.player.full_name}
                  </span>
                  <span className="ms-2 font-mono text-slate-500">({b.booking_reference})</span>
                  <p className="mt-0.5 text-slate-500">
                    {lang === 'ar' ? b.sport.sport_name_ar : b.sport.sport_name_en} •{' '}
                    {formatCairoDateOnly(b.session.session_date, lang)} •{' '}
                    <span dir="ltr">{formatTimeDisplay(b.slot.start_time, lang)}</span>
                  </p>
                </div>
                <Badge variant="medical">
                  p.{idx * 2 + 1}–{idx * 2 + 2} (2 A4)
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
