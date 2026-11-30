import { supabase } from '@/lib/supabase';
import type { Club, ClubWithSports, EntityStatus, Sport } from '@/types/domain';

export interface ClubPayload {
  club_name: string;
  club_code: string;
  logo_url?: string | null;
  address?: string | null;
  contact_person?: string | null;
  contact_phone?: string | null;
  description?: string | null;
  status: EntityStatus;
}

interface RawClubQueryRow extends Club {
  club_sports?: Array<{
    id: string;
    sport: Sport | null;
  }>;
}

export async function fetchClubsWithSports(): Promise<ClubWithSports[]> {
  const { data, error } = await supabase
    .from('clubs')
    .select(
      `
      *,
      club_sports (
        id,
        sport:sports (*)
      )
    `,
    )
    .order('created_at', { ascending: false });

  if (error) throw error;

  return ((data ?? []) as unknown as RawClubQueryRow[]).map((row) => {
    const linkedSports = (row.club_sports ?? [])
      .filter((link): link is { id: string; sport: Sport } => Boolean(link.sport))
      .map((link) => ({
        linkId: link.id,
        sport: link.sport,
      }));

    return {
      id: row.id,
      club_name: row.club_name,
      club_code: row.club_code,
      logo_url: row.logo_url,
      address: row.address,
      contact_person: row.contact_person,
      contact_phone: row.contact_phone,
      description: row.description,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      linkedSports,
    };
  });
}

export async function createClub(payload: ClubPayload): Promise<Club> {
  const { data, error } = await supabase
    .from('clubs')
    .insert({
      club_name: payload.club_name.trim(),
      club_code: payload.club_code.trim().toUpperCase(),
      logo_url: payload.logo_url?.trim() || null,
      address: payload.address?.trim() || null,
      contact_person: payload.contact_person?.trim() || null,
      contact_phone: payload.contact_phone?.trim() || null,
      description: payload.description?.trim() || null,
      status: payload.status,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateClub(id: string, payload: ClubPayload): Promise<Club> {
  const { data, error } = await supabase
    .from('clubs')
    .update({
      club_name: payload.club_name.trim(),
      club_code: payload.club_code.trim().toUpperCase(),
      logo_url: payload.logo_url?.trim() || null,
      address: payload.address?.trim() || null,
      contact_person: payload.contact_person?.trim() || null,
      contact_phone: payload.contact_phone?.trim() || null,
      description: payload.description?.trim() || null,
      status: payload.status,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function setClubStatus(id: string, status: EntityStatus): Promise<Club> {
  const { data, error } = await supabase
    .from('clubs')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function syncClubSports(
  clubId: string,
  targetSportIds: string[],
  currentSportIds: string[],
): Promise<void> {
  const targetSet = new Set(targetSportIds);
  const currentSet = new Set(currentSportIds);

  const toAdd = targetSportIds.filter((sportId) => !currentSet.has(sportId));
  const toRemove = currentSportIds.filter((sportId) => !targetSet.has(sportId));

  if (toAdd.length > 0) {
    const { error } = await supabase.from('club_sports').insert(
      toAdd.map((sportId) => ({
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
      .eq('club_id', clubId)
      .in('sport_id', toRemove);
    if (error) throw error;
  }
}
