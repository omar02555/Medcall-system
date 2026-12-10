import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardList, Layers, Search, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FullPageLoader } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { PlayerProfilePage } from '@/features/players/PlayerProfilePage';
import { fetchPlayersWithStats } from '@/features/players/playersService';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { IdentityDocumentType, PlayerWithStats } from '@/types/domain';

export function PlayersPage({
  selectedPlayerId,
  onSelectPlayerId,
}: {
  selectedPlayerId: string | null;
  onSelectPlayerId: (id: string | null) => void;
}) {
  const { lang, t } = useI18n();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);

  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [sportFilter, setSportFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [duplicateFilter, setDuplicateFilter] = useState<'ALL' | 'FLAGGED'>('ALL');

  const loadPlayers = useCallback(async () => {
    try {
      const rows = await fetchPlayersWithStats();
      setPlayers(rows);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, showToast]);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  const filterOptions = useMemo(() => {
    const clubs = new Map<string, string>();
    const sports = new Map<string, string>();
    const years = new Set<string>();

    for (const p of players) {
      for (const c of p.clubs) clubs.set(c.id, c.club_name);
      for (const s of p.sports) {
        sports.set(s.id, lang === 'ar' ? s.sport_name_ar : s.sport_name_en);
      }
      for (const y of p.registrationYears) years.add(y);
    }

    return {
      clubs: Array.from(clubs.entries()),
      sports: Array.from(sports.entries()),
      years: Array.from(years).sort((a, b) => b.localeCompare(a)),
    };
  }, [players, lang]);

  const filteredPlayers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return players.filter((p) => {
      if (clubFilter !== 'ALL' && !p.clubs.some((c) => c.id === clubFilter)) return false;
      if (sportFilter !== 'ALL' && !p.sports.some((s) => s.id === sportFilter)) return false;
      if (yearFilter !== 'ALL' && !p.registrationYears.includes(yearFilter)) return false;
      if (duplicateFilter === 'FLAGGED' && !p.potential_duplicate_flag) return false;

      if (!needle) return true;
      return (
        p.full_name.toLowerCase().includes(needle) ||
        p.player_code.toLowerCase().includes(needle) ||
        p.identity_document_number.toLowerCase().includes(needle) ||
        p.phone.toLowerCase().includes(needle)
      );
    });
  }, [players, search, clubFilter, sportFilter, yearFilter, duplicateFilter]);

  const stats = useMemo(() => {
    let flagged = 0;
    let repeatPlayers = 0;
    let totalBookings = 0;
    for (const p of filteredPlayers) {
      if (p.potential_duplicate_flag) flagged += 1;
      if (p.totalBookings > 1) repeatPlayers += 1;
      totalBookings += p.totalBookings;
    }
    return {
      total: filteredPlayers.length,
      flagged,
      repeatPlayers,
      totalBookings,
    };
  }, [filteredPlayers]);

  if (selectedPlayerId) {
    return (
      <PlayerProfilePage
        playerId={selectedPlayerId}
        onBack={() => {
          onSelectPlayerId(null);
          void loadPlayers();
        }}
      />
    );
  }

  if (loading) {
    return <FullPageLoader label={t.common.loading} />;
  }

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL HISTORICAL PLAYERS REGISTRY"
        title={t.players.title}
        subtitle={t.players.subtitle}
        showCubes={false}
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.players.stats.totalPlayers}</p>
              <p className="mt-1 text-2xl font-extrabold text-[#172B3A]">{stats.total}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t.players.stats.flaggedDuplicates}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-amber-700">{stats.flagged}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t.players.stats.multiBookingPlayers}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.repeatPlayers}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card variant="stat">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {t.players.stats.withBookingsCount}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#172B3A]">{stats.totalBookings}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#E8F6FC] to-[#d1eef9] text-[#217FB3]">
              <ClipboardList className="h-5 w-5" />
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
              placeholder={t.players.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pe-4 ps-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-medical-500 focus:outline-none focus:ring-2 focus:ring-medical-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label={t.players.allClubs}
              value={clubFilter}
              onChange={(e) => setClubFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.players.allClubs}</option>
              {filterOptions.clubs.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label={t.players.allSports}
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.players.allSports}</option>
              {filterOptions.sports.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label={t.players.allYears}
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.players.allYears}</option>
              {filterOptions.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              aria-label={t.players.allDuplicateStates}
              value={duplicateFilter}
              onChange={(e) => setDuplicateFilter(e.target.value as 'ALL' | 'FLAGGED')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">{t.players.allDuplicateStates}</option>
              <option value="FLAGGED">{t.players.onlyFlaggedDuplicates}</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {filteredPlayers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={t.players.noPlayersTitle}
          description={t.players.noPlayersDesc}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-600">
                  <th className="px-4 py-3 text-start">{t.players.columns.playerCode}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.fullName}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.identity}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.phone}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.clubsSports}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.bookingsCount}</th>
                  <th className="px-4 py-3 text-start">{t.players.columns.flags}</th>
                  <th className="px-4 py-3 text-end">{t.players.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPlayers.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <span
                        dir="ltr"
                        className="inline-block rounded-md bg-medical-50 px-2 py-0.5 font-mono text-xs font-bold text-medical-700"
                      >
                        {p.player_code}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-bold text-slate-900">{p.full_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatCairoDateOnly(p.date_of_birth, lang)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs">
                      <p className="text-slate-600">
                        {
                          t.publicBooking.docTypes[
                            p.identity_document_type as IdentityDocumentType
                          ]
                        }
                      </p>
                      <p dir="ltr" className="mt-0.5 font-mono font-semibold text-slate-800">
                        {p.identity_document_number}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span dir="ltr" className="font-mono text-xs font-semibold text-slate-800">
                        {p.phone}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {p.clubs.map((c) => (
                          <Badge key={c.id} variant="medical">
                            {c.club_name}
                          </Badge>
                        ))}
                        {p.sports.map((s) => (
                          <Badge key={s.id} variant="neutral">
                            {lang === 'ar' ? s.sport_name_ar : s.sport_name_en}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs font-bold text-slate-900">
                      {p.confirmedBookings} / {p.totalBookings}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {p.potential_duplicate_flag ? (
                        <Badge variant="danger">{t.players.duplicateFlagBadge}</Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-end align-top">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onSelectPlayerId(p.id)}
                      >
                        {t.players.openProfileBtn}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
