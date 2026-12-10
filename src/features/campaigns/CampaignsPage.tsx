import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  List,
  Plus,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { CampaignStatus, CampaignWithStats, Club } from '@/types/domain';
import { CampaignStatusBadge } from './campaignBadges';
import { CampaignCalendarView } from './CampaignCalendarView';
import { CampaignDetailsPage } from './CampaignDetailsPage';
import { CampaignFormModal } from './CampaignFormModal';
import { fetchCampaignsWithStats, updateCampaignStatus } from './campaignsService';

interface CampaignsPageProps {
  openAddOnMount?: boolean;
  onAddHandled?: () => void;
}

type SortKey = 'start_desc' | 'start_asc' | 'created_desc' | 'name_asc';

type RowConfirmAction =
  | { type: 'publish'; campaign: CampaignWithStats }
  | { type: 'complete'; campaign: CampaignWithStats }
  | { type: 'cancel'; campaign: CampaignWithStats }
  | null;

const PAGE_SIZE = 10;

export function CampaignsPage({
  openAddOnMount = false,
  onAddHandled,
}: CampaignsPageProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'list' | 'calendar'>('list');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);

  const [campaigns, setCampaigns] = useState<CampaignWithStats[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CampaignStatus>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('start_desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<CampaignWithStats | null>(null);
  const [confirmState, setConfirmState] = useState<RowConfirmAction>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campaignRows, clubRows] = await Promise.all([
        fetchCampaignsWithStats(),
        fetchClubsWithSports(),
      ]);
      setCampaigns(campaignRows);
      setClubs(clubRows);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (openAddOnMount) {
      setSelectedCampaignId(null);
      setActiveTab('list');
      setEditingCampaign(null);
      setFormOpen(true);
      onAddHandled?.();
    }
  }, [onAddHandled, openAddOnMount]);

  const filteredAndSorted = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const filtered = campaigns.filter((camp) => {
      if (clubFilter !== 'ALL' && camp.club_id !== clubFilter) return false;
      if (statusFilter !== 'ALL' && camp.status !== statusFilter) return false;
      if (fromDate && camp.end_date < fromDate) return false;
      if (toDate && camp.start_date > toDate) return false;
      if (query) {
        const hay = `${camp.campaign_name} ${camp.campaign_code} ${camp.location ?? ''} ${camp.club.club_name}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'start_asc') return a.start_date.localeCompare(b.start_date);
      if (sortBy === 'created_desc') return b.created_at.localeCompare(a.created_at);
      if (sortBy === 'name_asc') return a.campaign_name.localeCompare(b.campaign_name);
      return b.start_date.localeCompare(a.start_date);
    });
  }, [campaigns, clubFilter, fromDate, searchTerm, sortBy, statusFilter, toDate]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedCampaigns = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredAndSorted]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, clubFilter, statusFilter, fromDate, toDate, sortBy]);

  const handleConfirmRowAction = async () => {
    if (!confirmState) return;
    setActionLoading(true);
    try {
      if (confirmState.type === 'publish') {
        await updateCampaignStatus(confirmState.campaign.id, 'PUBLISHED');
        showToast('success', t.campaigns.messages.publishSuccess);
      } else if (confirmState.type === 'complete') {
        await updateCampaignStatus(confirmState.campaign.id, 'COMPLETED');
        showToast('success', t.campaigns.messages.completeSuccess);
      } else if (confirmState.type === 'cancel') {
        await updateCampaignStatus(confirmState.campaign.id, 'CANCELLED');
        showToast('success', t.campaigns.messages.cancelSuccess);
      }
      setConfirmState(null);
      await loadData();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setActionLoading(false);
    }
  };

  if (selectedCampaignId) {
    return (
      <CampaignDetailsPage
        campaignId={selectedCampaignId}
        onBack={() => {
          setSelectedCampaignId(null);
          void loadData();
        }}
        onDataChanged={loadData}
      />
    );
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL SCHEDULING ENGINE"
        title={t.campaigns.title}
        subtitle={t.campaigns.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-white/25 bg-white/15 p-1 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  activeTab === 'list'
                    ? 'bg-white text-[#075B87] shadow-xs'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                {t.campaigns.listTab}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  activeTab === 'calendar'
                    ? 'bg-white text-[#075B87] shadow-xs'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                {t.campaigns.calendarTab}
              </button>
            </div>

            <Button
              variant="outline"
              className="!border-white/30 !bg-white !text-[#075B87] hover:!bg-[#E8F6FC]"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingCampaign(null);
                setFormOpen(true);
              }}
            >
              {t.campaigns.createCampaign}
            </Button>
          </div>
        }
      />

      {activeTab === 'calendar' ? (
        <CampaignCalendarView
          onOpenCampaign={(campaignId) => setSelectedCampaignId(campaignId)}
        />
      ) : (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t.campaigns.searchPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-10 pe-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
                />
              </div>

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
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CampaignStatus)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
                aria-label={t.common.status}
              >
                <option value="ALL">{t.common.allStatuses}</option>
                <option value="DRAFT">{t.campaigns.statuses.DRAFT}</option>
                <option value="PUBLISHED">{t.campaigns.statuses.PUBLISHED}</option>
                <option value="COMPLETED">{t.campaigns.statuses.COMPLETED}</option>
                <option value="CANCELLED">{t.campaigns.statuses.CANCELLED}</option>
              </select>

              <input
                type="date"
                dir="ltr"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                title={t.campaigns.fromDate}
                aria-label={t.campaigns.fromDate}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
              />

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
                aria-label={t.campaigns.sortBy}
              >
                <option value="start_desc">{t.campaigns.sortStartDesc}</option>
                <option value="start_asc">{t.campaigns.sortStartAsc}</option>
                <option value="created_desc">{t.campaigns.sortCreatedDesc}</option>
                <option value="name_asc">{t.campaigns.sortNameAsc}</option>
              </select>
            </div>

            {toDate || fromDate ? (
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2 text-slate-500">
                  <span>{t.campaigns.toDate}:</span>
                  <input
                    type="date"
                    dir="ltr"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                  className="font-semibold text-medical-700 hover:underline"
                >
                  {t.common.close}
                </button>
              </div>
            ) : null}
          </Card>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {loading ? (
            <Card className="flex min-h-[260px] items-center justify-center p-8">
              <Spinner size="lg" />
            </Card>
          ) : filteredAndSorted.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-6 w-6" />}
              title={t.campaigns.emptyTitle}
              description={t.campaigns.emptyDescription}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingCampaign(null);
                    setFormOpen(true);
                  }}
                >
                  {t.campaigns.createCampaign}
                </Button>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-500">
                      <th className="px-5 py-3.5 text-start">{t.campaigns.columns.campaign}</th>
                      <th className="px-5 py-3.5 text-start">{t.campaigns.columns.club}</th>
                      <th className="px-5 py-3.5 text-start">{t.campaigns.columns.dates}</th>
                      <th className="px-4 py-3.5 text-end">{t.campaigns.columns.sessions}</th>
                      <th className="px-4 py-3.5 text-end">{t.campaigns.columns.slots}</th>
                      <th className="px-4 py-3.5 text-end">{t.campaigns.columns.capacity}</th>
                      <th className="px-5 py-3.5 text-start">{t.campaigns.columns.status}</th>
                      <th className="px-5 py-3.5 text-end">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedCampaigns.map((camp) => {
                      const locked = camp.status === 'CANCELLED' || camp.status === 'COMPLETED';
                      const canPublish =
                        camp.status === 'DRAFT' &&
                        camp.is_active &&
                        camp.openSessionsCount > 0 &&
                        camp.slotsCount > 0;

                      return (
                        <tr key={camp.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4 align-top">
                            <button
                              type="button"
                              onClick={() => setSelectedCampaignId(camp.id)}
                              className="text-start font-bold text-slate-900 hover:text-medical-700"
                            >
                              {camp.campaign_name}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span
                                dir="ltr"
                                className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                              >
                                {camp.campaign_code}
                              </span>
                              <Badge variant="medical">
                                {camp.medical_level === 'LEVEL_3'
                                  ? t.campaigns.medicalLevels.LEVEL_3
                                  : t.campaigns.medicalLevels.LEVEL_2}
                              </Badge>
                              {camp.location && (
                                <span className="text-xs text-slate-400">{camp.location}</span>
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 align-top text-xs font-semibold text-slate-700">
                            {camp.club.club_name}
                          </td>

                          <td className="px-5 py-4 align-top text-xs text-slate-600">
                            <div>{formatDateOnly(camp.start_date)}</div>
                            {camp.end_date !== camp.start_date && (
                              <div className="text-slate-400">{formatDateOnly(camp.end_date)}</div>
                            )}
                          </td>

                          <td className="px-4 py-4 align-top text-end font-semibold text-slate-800">
                            {camp.sessionsCount}
                          </td>

                          <td className="px-4 py-4 align-top text-end font-semibold text-slate-800">
                            {camp.slotsCount}
                          </td>

                          <td className="px-4 py-4 align-top text-end font-bold text-medical-700">
                            {camp.totalCapacity}
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="flex flex-col items-start gap-1">
                              <CampaignStatusBadge status={camp.status} />
                              {!camp.is_active && camp.status !== 'CANCELLED' && (
                                <Badge variant="neutral">{t.campaigns.pausedState}</Badge>
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 align-top">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<Eye className="h-3.5 w-3.5" />}
                                onClick={() => setSelectedCampaignId(camp.id)}
                              >
                                {t.common.viewDetails}
                              </Button>

                              {!locked && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  icon={<Edit3 className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    setEditingCampaign(camp);
                                    setFormOpen(true);
                                  }}
                                >
                                  {t.common.edit}
                                </Button>
                              )}

                              {camp.status === 'DRAFT' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  icon={<Send className="h-3.5 w-3.5" />}
                                  disabled={!canPublish}
                                  title={
                                    !canPublish
                                      ? t.campaigns.details.publishRequirementHint
                                      : undefined
                                  }
                                  onClick={() =>
                                    setConfirmState({ type: 'publish', campaign: camp })
                                  }
                                >
                                  {t.campaigns.publishAction}
                                </Button>
                              )}

                              {camp.status === 'PUBLISHED' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                                  onClick={() =>
                                    setConfirmState({ type: 'complete', campaign: camp })
                                  }
                                >
                                  {t.campaigns.completeAction}
                                </Button>
                              )}

                              {!locked && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  icon={<XCircle className="h-3.5 w-3.5" />}
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={() =>
                                    setConfirmState({ type: 'cancel', campaign: camp })
                                  }
                                >
                                  {t.campaigns.cancelAction}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                  <span>
                    {currentPage} / {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {t.campaigns.calendar.prevMonth}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      {t.campaigns.calendar.nextMonth}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <CampaignFormModal
        open={formOpen}
        campaign={editingCampaign}
        onClose={() => setFormOpen(false)}
        onSaved={async (savedId) => {
          await loadData();
          if (!editingCampaign) {
            setSelectedCampaignId(savedId);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmRowAction}
        title={
          confirmState?.type === 'publish'
            ? t.campaigns.confirmations.publishTitle
            : confirmState?.type === 'complete'
              ? t.campaigns.confirmations.completeTitle
              : t.campaigns.confirmations.cancelTitle
        }
        message={(confirmState?.type === 'publish'
          ? t.campaigns.confirmations.publishMessage
          : confirmState?.type === 'complete'
            ? t.campaigns.confirmations.completeMessage
            : t.campaigns.confirmations.cancelMessage
        ).replace('{name}', confirmState?.campaign.campaign_name ?? '')}
        confirmLabel={
          confirmState?.type === 'publish'
            ? t.campaigns.publishAction
            : confirmState?.type === 'complete'
              ? t.campaigns.completeAction
              : t.campaigns.cancelAction
        }
        cancelLabel={t.common.cancel}
        variant={confirmState?.type === 'cancel' ? 'danger' : 'primary'}
        loading={actionLoading}
      />
    </div>
  );
}
