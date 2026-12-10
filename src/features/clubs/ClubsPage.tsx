import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Edit3,
  Eye,
  Plus,
  Power,
  Search,
} from 'lucide-react';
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
import type { ClubWithSports, EntityStatus } from '@/types/domain';
import { ClubDetailModal } from './ClubDetailModal';
import { ClubFormModal } from './ClubFormModal';
import { ClubSportsModal } from './ClubSportsModal';
import { fetchClubsWithSports, setClubStatus } from './clubsService';

interface ClubsPageProps {
  openAddOnMount?: boolean;
  onAddHandled?: () => void;
}

export function ClubsPage({ openAddOnMount = false, onAddHandled }: ClubsPageProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [clubs, setClubs] = useState<ClubWithSports[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EntityStatus>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingClub, setEditingClub] = useState<ClubWithSports | null>(null);
  const [detailClub, setDetailClub] = useState<ClubWithSports | null>(null);
  const [sportsClub, setSportsClub] = useState<ClubWithSports | null>(null);
  const [statusTarget, setStatusTarget] = useState<ClubWithSports | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const loadClubs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchClubsWithSports();
      setClubs(result);
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadClubs();
  }, [loadClubs]);

  useEffect(() => {
    if (openAddOnMount) {
      setEditingClub(null);
      setFormOpen(true);
      onAddHandled?.();
    }
  }, [onAddHandled, openAddOnMount]);

  const filteredClubs = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return clubs.filter((club) => {
      const matchesStatus = statusFilter === 'ALL' || club.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        club.club_name.toLowerCase().includes(query) ||
        club.club_code.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [clubs, searchTerm, statusFilter]);

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    const nextStatus: EntityStatus = statusTarget.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setStatusLoading(true);
    try {
      await setClubStatus(statusTarget.id, nextStatus);
      showToast(
        'success',
        nextStatus === 'ACTIVE' ? t.clubs.activateSuccess : t.clubs.deactivateSuccess,
      );
      setStatusTarget(null);
      await loadClubs();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL CLUBS REGISTRY"
        title={t.clubs.title}
        subtitle={t.clubs.subtitle}
        showCubes={false}
        actions={
          <Button
            variant="outline"
            className="!border-white/30 !bg-white !text-[#075B87] hover:!bg-[#E8F6FC]"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setEditingClub(null);
              setFormOpen(true);
            }}
          >
            {t.clubs.addClub}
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
              placeholder={t.clubs.searchPlaceholder}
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
      ) : filteredClubs.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title={t.clubs.emptyTitle}
          description={t.clubs.emptyDescription}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingClub(null);
                setFormOpen(true);
              }}
            >
              {t.clubs.addClub}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-500">
                  <th className="px-5 py-3.5 text-start">{t.clubs.clubColumn}</th>
                  <th className="px-5 py-3.5 text-start">{t.clubs.contactColumn}</th>
                  <th className="px-5 py-3.5 text-start">{t.clubs.linkedSportsCount}</th>
                  <th className="px-5 py-3.5 text-start">{t.common.status}</th>
                  <th className="px-5 py-3.5 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClubs.map((club) => (
                  <tr key={club.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4 align-top">
                      <div className="font-bold text-slate-900">{club.club_name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          dir="ltr"
                          className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                        >
                          {club.club_code}
                        </span>
                        {club.address && (
                          <span className="text-xs text-slate-400">{club.address}</span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 align-top text-xs text-slate-600">
                      {club.contacts && club.contacts.length > 0 ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-800">
                              {club.contacts[0].contact_name}
                            </p>
                            {club.contacts.length > 1 && (
                              <Badge variant="medical">+{club.contacts.length - 1}</Badge>
                            )}
                          </div>
                          <p dir="ltr" className="text-start text-slate-500">
                            {club.contacts[0].contact_phone}
                          </p>
                        </div>
                      ) : (
                        <>
                          <p className="font-medium text-slate-800">{club.contact_person || '—'}</p>
                          {club.contact_phone && (
                            <p dir="ltr" className="mt-0.5 text-start text-slate-500">
                              {club.contact_phone}
                            </p>
                          )}
                        </>
                      )}
                    </td>

                    <td className="px-5 py-4 align-top">
                      <div className="flex max-w-xs flex-wrap gap-1.5">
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
                    </td>

                    <td className="px-5 py-4 align-top">
                      <StatusBadge
                        status={club.status}
                        activeLabel={t.common.active}
                        inactiveLabel={t.common.inactive}
                      />
                    </td>

                    <td className="px-5 py-4 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => setDetailClub(club)}
                        >
                          {t.common.viewDetails}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Activity className="h-3.5 w-3.5" />}
                          onClick={() => setSportsClub(club)}
                        >
                          {t.clubs.manageSports}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setEditingClub(club);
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
                            club.status === 'ACTIVE'
                              ? 'text-red-600 hover:bg-red-50 hover:text-red-700'
                              : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                          }
                          onClick={() => setStatusTarget(club)}
                        >
                          {club.status === 'ACTIVE' ? t.common.deactivate : t.common.activate}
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

      <ClubFormModal
        open={formOpen}
        club={editingClub}
        onClose={() => setFormOpen(false)}
        onSaved={loadClubs}
      />

      <ClubDetailModal
        club={detailClub}
        onClose={() => setDetailClub(null)}
        onEdit={(club) => {
          setEditingClub(club);
          setFormOpen(true);
        }}
        onManageSports={(club) => setSportsClub(club)}
      />

      <ClubSportsModal
        club={sportsClub}
        onClose={() => setSportsClub(null)}
        onSaved={loadClubs}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        title={
          statusTarget?.status === 'ACTIVE'
            ? t.clubs.confirmDeactivateTitle
            : t.clubs.confirmActivateTitle
        }
        message={(statusTarget?.status === 'ACTIVE'
          ? t.clubs.confirmDeactivateMessage
          : t.clubs.confirmActivateMessage
        ).replace('{name}', statusTarget?.club_name ?? '')}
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
