import { useEffect, useMemo, useState } from 'react';
import { RelationAssignModal } from '@/components/ui/RelationAssignModal';
import { useToast } from '@/components/ui/Toast';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { Club, SportWithClubs } from '@/types/domain';
import { syncSportClubs } from './sportsService';

interface SportClubsModalProps {
  sport: SportWithClubs | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function SportClubsModal({ sport, onClose, onSaved }: SportClubsModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [allClubs, setAllClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sport) return;

    setError(null);
    setLoading(true);
    fetchClubsWithSports()
      .then((clubs) => setAllClubs(clubs))
      .catch((err) => setError(mapSupabaseError(err, lang)))
      .finally(() => setLoading(false));
  }, [sport, lang]);

  const initialSelectedIds = useMemo(
    () => (sport ? sport.linkedClubs.map((item) => item.club.id) : []),
    [sport],
  );

  const items = useMemo(
    () =>
      allClubs.map((club) => ({
        id: club.id,
        primaryLabel: club.club_name,
        secondaryLabel: club.address ?? '',
        code: club.club_code,
        status: club.status,
      })),
    [allClubs],
  );

  const sportTitle = sport
    ? lang === 'ar'
      ? sport.sport_name_ar
      : sport.sport_name_en
    : '';

  const handleSave = async (selectedIds: string[]) => {
    if (!sport) return;
    try {
      await syncSportClubs(sport.id, selectedIds, initialSelectedIds);
      showToast('success', t.sports.clubsAssignSuccess);
      await onSaved();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      showToast('error', msg);
      throw new Error(msg);
    }
  };

  return (
    <RelationAssignModal
      open={Boolean(sport)}
      onClose={onClose}
      title={t.sports.clubsAssignTitle.replace('{name}', sportTitle)}
      subtitle={t.sports.clubsAssignSubtitle}
      saveLabel={t.sports.clubsAssignSave}
      cancelLabel={t.common.cancel}
      emptyCatalogLabel={t.sports.noClubsCatalog}
      activeLabel={t.common.active}
      inactiveLabel={t.common.inactive}
      items={items}
      initialSelectedIds={initialSelectedIds}
      loading={loading}
      loadError={error}
      onSave={handleSave}
    />
  );
}
