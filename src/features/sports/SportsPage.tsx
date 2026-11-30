import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Building2, Edit3, Plus, Power, Search } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { EntityStatus, SportWithClubs } from '@/types/domain';
import { SportClubsModal } from './SportClubsModal';
import { SportFormModal } from './SportFormModal';
import { fetchSportsWithClubs, setSportStatus } from './sportsService';

interface SportsPageProps {
  openAddOnMount?: boolean;
  onAddHandled?: () => void;
}

export function SportsPage({ openAddOnMount = false, onAddHandled }: SportsPageProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [sports, setSports] = useState<SportWithClubs[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EntityStatus>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingSport, setEditingSport] = useState<SportWithClubs | null>(null);
  const [clubsModalSport, setClubsModalSport] = useState<SportWithClubs | null>(null);
  const [statusTarget, setStatusTarget] = useState<SportWithClubs | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const loadSports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchSportsWithClubs();
      setSports(result);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadSports();
  }, [loadSports]);

  useEffect(() => {
    if (openAddOnMount) {
      setEditingSport(null);
      setFormOpen(true);
      onAddHandled?.();
    }
  }, [onAddHandled, openAddOnMount]);

  const filteredSports = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return sports.filter((sport) => {
      const matchesStatus = statusFilter === 'ALL' || sport.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        sport.sport_name_ar.toLowerCase().includes(query) ||
        sport.sport_name_en.toLowerCase().includes(query) ||
        sport.sport_code.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [searchTerm, sports, statusFilter]);

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    const nextStatus: EntityStatus = statusTarget.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setStatusLoading(true);
    try {
      await setSportStatus(statusTarget.id, nextStatus);
      showToast(
        'success',
        nextStatus === 'ACTIVE' ? t.sports.activateSuccess : t.sports.deactivateSuccess,
      );
      setStatusTarget(null);
      await loadSports();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL SPORTS DIRECTORY"
        title={t.sports.title}
        subtitle={t.sports.subtitle}
        showCubes={false}
        actions={
          <Button
            variant="outline"
            className="!border-white/30 !bg-white !text-[#075B87] hover:!bg-[#E8F6FC]"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setEditingSport(null);
              setFormOpen(true);
            }}
          >
            {t.sports.addSport}
          </Button>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t.sports.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-10 pe-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EntityStatus)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 focus:border-medical-500 focus:ring-2 focus:ring-medical-100 focus:outline-none sm:w-48"
            aria-label={t.common.status}
          >
            <option value="ALL">{t.common.allStatuses}</option>
            <option value="ACTIVE">{t.common.active}</option>
            <option value="INACTIVE">{t.common.inactive}</option>
          </select>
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

      {loading ? (
        <Card className="flex min-h-[260px] items-center justify-center p-8">
          <Spinner size="lg" />
        </Card>
      ) : filteredSports.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title={t.sports.emptyTitle}
          description={t.sports.emptyDescription}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingSport(null);
                setFormOpen(true);
              }}
            >
              {t.sports.addSport}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-500">
                  <th className="px-5 py-3.5 text-start">{t.sports.sportColumn}</th>
                  <th className="px-5 py-3.5 text-start">{t.sports.clubsCountColumn}</th>
                  <th className="px-5 py-3.5 text-start">{t.common.status}</th>
                  <th className="px-5 py-3.5 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSports.map((sport) => (
                  <tr key={sport.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4 align-top">
                      <div className="font-bold text-slate-900">
                        {lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-slate-500">
                          {lang === 'ar' ? sport.sport_name_en : sport.sport_name_ar}
                        </span>
                        <span
                          dir="ltr"
                          className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                        >
                          {sport.sport_code}
                        </span>
                      </div>
                      {sport.description && (
                        <p className="mt-1.5 max-w-md text-xs text-slate-400">
                          {sport.description}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 align-top">
                      <div className="flex max-w-xs flex-wrap gap-1.5">
                        {sport.linkedClubs.length === 0 ? (
                          <span className="text-xs text-slate-400">
                            {t.common.noData}
                          </span>
                        ) : (
                          sport.linkedClubs.map(({ club }) => (
                            <Badge
                              key={club.id}
                              variant={club.status === 'ACTIVE' ? 'medical' : 'neutral'}
                            >
                              {club.club_name}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 align-top">
                      <StatusBadge
                        status={sport.status}
                        activeLabel={t.common.active}
                        inactiveLabel={t.common.inactive}
                      />
                    </td>

                    <td className="px-5 py-4 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Building2 className="h-3.5 w-3.5" />}
                          onClick={() => setClubsModalSport(sport)}
                        >
                          {t.sports.manageClubs}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setEditingSport(sport);
                            setFormOpen(true);
                          }}
                        >
                          {t.common.edit}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Power className="h-3.5 w-3.5" />}
                          className={
                            sport.status === 'ACTIVE'
                              ? 'text-red-600 hover:bg-red-50 hover:text-red-700'
                              : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                          }
                          onClick={() => setStatusTarget(sport)}
                        >
                          {sport.status === 'ACTIVE' ? t.common.deactivate : t.common.activate}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <SportFormModal
        open={formOpen}
        sport={editingSport}
        onClose={() => setFormOpen(false)}
        onSaved={loadSports}
      />

      <SportClubsModal
        sport={clubsModalSport}
        onClose={() => setClubsModalSport(null)}
        onSaved={loadSports}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        title={
          statusTarget?.status === 'ACTIVE'
            ? t.sports.confirmDeactivateTitle
            : t.sports.confirmActivateTitle
        }
        message={(statusTarget?.status === 'ACTIVE'
          ? t.sports.confirmDeactivateMessage
          : t.sports.confirmActivateMessage
        ).replace(
          '{name}',
          statusTarget
            ? lang === 'ar'
              ? statusTarget.sport_name_ar
              : statusTarget.sport_name_en
            : '',
        )}
        confirmLabel={
          statusTarget?.status === 'ACTIVE' ? t.common.deactivate : t.common.activate
        }
        cancelLabel={t.common.cancel}
        variant={statusTarget?.status === 'ACTIVE' ? 'danger' : 'primary'}
        loading={statusLoading}
      />
    </div>
  );
}
