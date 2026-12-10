import { useEffect, useMemo, useState } from 'react';
import { RelationAssignModal } from '@/components/ui/RelationAssignModal';
import { useToast } from '@/components/ui/Toast';
import { fetchSportsWithClubs } from '@/features/sports/sportsService';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { ClubWithSports, Sport } from '@/types/domain';
import { syncClubSports } from './clubsService';

interface ClubSportsModalProps {
  club: ClubWithSports | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function ClubSportsModal({ club, onClose, onSaved }: ClubSportsModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [allSports, setAllSports] = useState<Sport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!club) return;

    setError(null);
    setLoading(true);
    fetchSportsWithClubs()
      .then((sports) => setAllSports(sports))
      .catch((err) => setError(mapSupabaseError(err, lang)))
      .finally(() => setLoading(false));
  }, [club, lang]);

  const initialSelectedIds = useMemo(
    () => (club ? club.linkedSports.map((item) => item.sport.id) : []),
    [club],
  );

  const items = useMemo(
    () =>
      allSports.map((sport) => ({
        id: sport.id,
        primaryLabel: lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en,
        secondaryLabel: lang === 'ar' ? sport.sport_name_en : sport.sport_name_ar,
        code: sport.sport_code,
        status: sport.status,
      })),
    [allSports, lang],
  );

  const handleSave = async (selectedIds: string[]) => {
    if (!club) return;
    try {
      await syncClubSports(club.id, selectedIds, initialSelectedIds);
      showToast('success', t.clubs.sportsAssignSuccess);
      await onSaved();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      showToast('error', msg);
      throw new Error(msg);
    }
  };

  return (
    <RelationAssignModal
      open={Boolean(club)}
      onClose={onClose}
      title={t.clubs.sportsAssignTitle.replace('{name}', club?.club_name ?? '')}
      subtitle={t.clubs.sportsAssignSubtitle}
      saveLabel={t.clubs.sportsAssignSave}
      cancelLabel={t.common.cancel}
      emptyCatalogLabel={t.clubs.noSportsCatalog}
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
