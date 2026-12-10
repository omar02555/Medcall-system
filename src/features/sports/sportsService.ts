import { supabase } from '@/lib/supabase';
import type { Club, EntityStatus, Sport, SportWithClubs } from '@/types/domain';

export interface SportPayload {
  sport_name_ar: string;
  sport_name_en: string;
  sport_code: string;
  description?: string | null;
  status: EntityStatus;
}

interface RawSportQueryRow extends Sport {
  club_sports?: Array<{
    id: string;
    club: Club | null;
  }>;
}

export async function fetchSportsWithClubs(): Promise<SportWithClubs[]> {
  const { data, error } = await supabase
    .from('sports')
    .select(
      `
      *,
      club_sports (
        id,
        club:clubs (*)
      )
    `,
    )
    .order('created_at', { ascending: false });

  if (error) throw error;

  return ((data ?? []) as unknown as RawSportQueryRow[]).map((row) => {
    const linkedClubs = (row.club_sports ?? [])
      .filter((link): link is { id: string; club: Club } => Boolean(link.club))
      .map((link) => ({
        linkId: link.id,
        club: link.club,
      }));

    return {
      id: row.id,
      sport_name_en: row.sport_name_en,
      sport_name_ar: row.sport_name_ar,
      sport_code: row.sport_code,
      description: row.description,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      linkedClubs,
    };
  });
}

export async function createSport(payload: SportPayload): Promise<Sport> {
  const { data, error } = await supabase
    .from('sports')
    .insert({
      sport_name_ar: payload.sport_name_ar.trim(),
      sport_name_en: payload.sport_name_en.trim(),
      sport_code: payload.sport_code.trim().toUpperCase(),
      description: payload.description?.trim() || null,
      status: payload.status,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateSport(id: string, payload: SportPayload): Promise<Sport> {
  const { data, error } = await supabase
    .from('sports')
    .update({
      sport_name_ar: payload.sport_name_ar.trim(),
      sport_name_en: payload.sport_name_en.trim(),
      sport_code: payload.sport_code.trim().toUpperCase(),
      description: payload.description?.trim() || null,
      status: payload.status,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function setSportStatus(id: string, status: EntityStatus): Promise<Sport> {
  const { data, error } = await supabase
    .from('sports')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function syncSportClubs(
  sportId: string,
  targetClubIds: string[],
  currentClubIds: string[],
): Promise<void> {
  const targetSet = new Set(targetClubIds);
  const currentSet = new Set(currentClubIds);

  const toAdd = targetClubIds.filter((clubId) => !currentSet.has(clubId));
  const toRemove = currentClubIds.filter((clubId) => !targetSet.has(clubId));

  if (toAdd.length > 0) {
    const { error } = await supabase.from('club_sports').insert(
      toAdd.map((clubId) => ({
        club_id: clubId,
        sport_id: sportId,
      })),
    );
    if (error) throw error;
  }

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('club_sports')
      .delete()
      .eq('sport_id', sportId)
      .in('club_id', toRemove);
    if (error) throw error;
  }
}
