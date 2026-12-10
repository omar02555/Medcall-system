import {
  cleanClubDescription,
  encodeClubDescriptionWithGovernorate,
  extractClubGovernorate,
  extractEncodedClubContacts,
} from '@/lib/campaignMetadata';
import { supabase } from '@/lib/supabase';
import type { Club, ClubContact, ClubWithSports, EntityStatus, Sport } from '@/types/domain';

let clubContactsTableAvailable: boolean | null = null;

export interface ClubContactInput {
  contact_name: string;
  contact_phone: string;
  role_title?: string | null;
  is_primary?: boolean;
}

export interface ClubPayload {
  club_name: string;
  club_code: string;
  governorate?: string | null;
  logo_url?: string | null;
  address?: string | null;
  contact_person?: string | null;
  contact_phone?: string | null;
  contacts?: ClubContactInput[];
  description?: string | null;
  status: EntityStatus;
}

interface RawClubQueryRow extends Club {
  club_sports?: Array<{
    id: string;
    sport: Sport | null;
  }>;
  club_contacts?: ClubContact[];
}

function buildFallbackContacts(row: Club): ClubContact[] {
  const encoded = extractEncodedClubContacts(row.description);
  if (encoded.length > 0) {
    return encoded.map((c, idx) => ({
      id: `${row.id}-enc-${idx}`,
      club_id: row.id,
      contact_name: c.contact_name || '—',
      contact_phone: c.contact_phone || '—',
      role_title: c.role_title,
      is_primary: c.is_primary,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }
  if (!row.contact_person && !row.contact_phone) return [];
  return [
    {
      id: `${row.id}-primary`,
      club_id: row.id,
      contact_name: row.contact_person || '—',
      contact_phone: row.contact_phone || '—',
      role_title: null,
      is_primary: true,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
  ];
}

export async function fetchClubsWithSports(): Promise<ClubWithSports[]> {
  let rawRows: RawClubQueryRow[] = [];

  if (clubContactsTableAvailable === false) {
    const { data: legacyData, error: legacyErr } = await supabase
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
    if (legacyErr) throw legacyErr;
    rawRows = (legacyData ?? []) as unknown as RawClubQueryRow[];
  } else {
    const { data, error } = await supabase
      .from('clubs')
      .select(
        `
        *,
        club_sports (
          id,
          sport:sports (*)
        ),
        club_contacts (*)
      `,
      )
      .order('created_at', { ascending: false });

    if (error) {
      // Graceful fallback if club_contacts migration hasn't been applied yet
      const msg = error.message?.toLowerCase() ?? '';
      if (msg.includes('club_contacts') || error.code === 'PGRST200' || error.code === '42P01') {
        clubContactsTableAvailable = false;
        const { data: legacyData, error: legacyErr } = await supabase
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
        if (legacyErr) throw legacyErr;
        rawRows = (legacyData ?? []) as unknown as RawClubQueryRow[];
      } else {
        throw error;
      }
    } else {
      clubContactsTableAvailable = true;
      rawRows = (data ?? []) as unknown as RawClubQueryRow[];
    }
  }

  return rawRows.map((row) => {
    const linkedSports = (row.club_sports ?? [])
      .filter((link): link is { id: string; sport: Sport } => Boolean(link.sport))
      .map((link) => ({
        linkId: link.id,
        sport: link.sport,
      }));

    const dbContacts = (row.club_contacts ?? []).slice().sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.created_at.localeCompare(b.created_at);
    });

    return {
      id: row.id,
      club_name: row.club_name,
      club_code: row.club_code,
      logo_url: row.logo_url,
      address: row.address,
      governorate: extractClubGovernorate(row),
      contact_person: row.contact_person,
      contact_phone: row.contact_phone,
      description: cleanClubDescription(row.description),
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      linkedSports,
      contacts: dbContacts.length > 0 ? dbContacts : buildFallbackContacts(row),
    };
  });
}

async function syncClubContacts(clubId: string, contacts: ClubContactInput[]): Promise<void> {
  const cleaned = contacts
    .map((c) => ({
      contact_name: c.contact_name.trim(),
      contact_phone: c.contact_phone.trim(),
      role_title: c.role_title?.trim() || null,
      is_primary: Boolean(c.is_primary),
    }))
    .filter((c) => c.contact_name.length > 0 || c.contact_phone.length > 0);

  if (cleaned.length > 0 && !cleaned.some((c) => c.is_primary)) {
    cleaned[0].is_primary = true;
  }

  if (clubContactsTableAvailable === false) {
    return;
  }

  const { error: delErr } = await supabase.from('club_contacts').delete().eq('club_id', clubId);
  if (delErr) {
    const msg = delErr.message?.toLowerCase() ?? '';
    if (msg.includes('club_contacts') || delErr.code === '42P01' || delErr.code === 'PGRST205') {
      clubContactsTableAvailable = false;
      return;
    }
    throw delErr;
  }

  if (cleaned.length > 0) {
    const { error: insErr } = await supabase.from('club_contacts').insert(
      cleaned.map((c) => ({
        club_id: clubId,
        contact_name: c.contact_name,
        contact_phone: c.contact_phone,
        role_title: c.role_title,
        is_primary: c.is_primary,
      })),
    );
    if (insErr) throw insErr;
  }
}

export async function createClub(payload: ClubPayload): Promise<Club> {
  const primary =
    payload.contacts?.find((c) => c.is_primary) ?? payload.contacts?.[0] ?? null;

  const { data, error } = await supabase
    .from('clubs')
    .insert({
      club_name: payload.club_name.trim(),
      club_code: payload.club_code.trim().toUpperCase(),
      logo_url: payload.logo_url?.trim() || null,
      address: payload.address?.trim() || null,
      contact_person: primary?.contact_name.trim() || payload.contact_person?.trim() || null,
      contact_phone: primary?.contact_phone.trim() || payload.contact_phone?.trim() || null,
      description: encodeClubDescriptionWithGovernorate(
        payload.description,
        payload.governorate,
        (payload.contacts ?? []).map((c) => ({
          contact_name: c.contact_name.trim(),
          contact_phone: c.contact_phone.trim(),
          role_title: c.role_title?.trim() || null,
          is_primary: Boolean(c.is_primary),
        })),
      ),
      status: payload.status,
    })
    .select('*')
    .single();

  if (error) throw error;

  if (payload.contacts) {
    await syncClubContacts(data.id, payload.contacts);
  }
  return data;
}

export async function updateClub(id: string, payload: ClubPayload): Promise<Club> {
  const primary =
    payload.contacts?.find((c) => c.is_primary) ?? payload.contacts?.[0] ?? null;

  const { data, error } = await supabase
    .from('clubs')
    .update({
      club_name: payload.club_name.trim(),
      club_code: payload.club_code.trim().toUpperCase(),
      logo_url: payload.logo_url?.trim() || null,
      address: payload.address?.trim() || null,
      contact_person: primary?.contact_name.trim() || payload.contact_person?.trim() || null,
      contact_phone: primary?.contact_phone.trim() || payload.contact_phone?.trim() || null,
      description: encodeClubDescriptionWithGovernorate(
        payload.description,
        payload.governorate,
        (payload.contacts ?? []).map((c) => ({
          contact_name: c.contact_name.trim(),
          contact_phone: c.contact_phone.trim(),
          role_title: c.role_title?.trim() || null,
          is_primary: Boolean(c.is_primary),
        })),
      ),
      status: payload.status,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;

  if (payload.contacts) {
    await syncClubContacts(data.id, payload.contacts);
  }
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
