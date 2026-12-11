import {
  cleanCampaignDescription,
  encodeCampaignDescriptionWithLevel,
  extractCampaignMedicalLevel,
} from '@/lib/campaignMetadata';
import { supabase } from '@/lib/supabase';
import type {
  AppointmentSlot,
  CalendarSessionItem,
  Campaign,
  CampaignDetails,
  CampaignMedicalLevel,
  CampaignSession,
  CampaignStatus,
  CampaignWithStats,
  Club,
  SessionStatus,
  SessionWithDetails,
  SlotGenerationResult,
  SlotStatus,
  Sport,
} from '@/types/domain';

export interface CampaignPayload {
  club_id: string;
  campaign_name: string;
  campaign_code: string;
  medical_level: CampaignMedicalLevel;
  description?: string | null;
  location?: string | null;
  start_date: string;
  end_date: string;
  is_active?: boolean;
}

export interface CampaignSessionPayload {
  campaign_id: string;
  sport_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  max_capacity: number;
}

interface RawSessionWithSlots extends CampaignSession {
  sport: Sport | null;
  appointment_slots?: AppointmentSlot[];
}

interface RawCampaignListRow extends Campaign {
  club: Club | null;
  campaign_sessions?: Array<{
    id: string;
    session_date: string;
    start_time: string;
    end_time: string;
    slot_duration_minutes: number;
    max_capacity: number;
    status: string;
    appointment_slots?: Array<{
      id: string;
      start_time: string;
      end_time: string;
      capacity: number;
      booked_count: number;
      status: string;
    }>;
  }>;
}

interface RawClubSportRow {
  sport: Sport | null;
}

function sortSlotsByTime(slots: AppointmentSlot[]): AppointmentSlot[] {
  return [...slots].sort((a, b) => a.start_time.localeCompare(b.start_time));
}

function mapSessionDetails(raw: RawSessionWithSlots): SessionWithDetails | null {
  if (!raw.sport) return null;
  const slots = sortSlotsByTime(raw.appointment_slots ?? []);
  const nonClosedSlots = slots.filter((slot) => slot.status !== 'CLOSED');
  const availableSlots = slots.filter((slot) => slot.status === 'AVAILABLE');

  return {
    id: raw.id,
    campaign_id: raw.campaign_id,
    sport_id: raw.sport_id,
    session_date: raw.session_date,
    start_time: raw.start_time,
    end_time: raw.end_time,
    slot_duration_minutes: raw.slot_duration_minutes,
    max_capacity: raw.max_capacity,
    status: raw.status,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    sport: raw.sport,
    slots,
    slotsCount: slots.length,
    availableSlotsCount: availableSlots.length,
    totalCapacity: nonClosedSlots.reduce((sum, slot) => sum + slot.capacity, 0),
    bookedCount: slots.reduce((sum, slot) => sum + slot.booked_count, 0),
  };
}

export async function fetchCampaignsWithStats(): Promise<CampaignWithStats[]> {
  const { data, error } = await supabase
    .from('campaigns')
    .select(
      `
      *,
      club:clubs (*),
      campaign_sessions (
        id,
        session_date,
        start_time,
        end_time,
        slot_duration_minutes,
        max_capacity,
        status,
        appointment_slots (
          id,
          start_time,
          end_time,
          capacity,
          booked_count,
          status
        )
      )
    `,
    )
    .order('start_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  return ((data ?? []) as unknown as RawCampaignListRow[])
    .filter((row): row is RawCampaignListRow & { club: Club } => Boolean(row.club))
    .map((row) => {
      const sessions = row.campaign_sessions ?? [];
      const activeWindows = new Set(
        sessions
          .filter((s) => s.status !== 'CANCELLED')
          .map((s) => `${s.session_date}|${s.start_time}|${s.end_time}`),
      );
      const visibleSessions = sessions.filter((s) => {
        const booked = (s.appointment_slots ?? []).reduce((acc, sl) => acc + sl.booked_count, 0);
        if (
          s.status === 'CANCELLED' &&
          booked === 0 &&
          activeWindows.has(`${s.session_date}|${s.start_time}|${s.end_time}`)
        ) {
          return false;
        }
        return true;
      });
      const groupedKeys = new Set(
        visibleSessions.map(
          (s) =>
            `${s.session_date}|${s.start_time}|${s.end_time}|${s.slot_duration_minutes}|${s.max_capacity}|${s.status}`,
        ),
      );
      const openGroupKeys = new Set(
        visibleSessions
          .filter((s) => s.status === 'OPEN')
          .map(
            (s) =>
              `${s.session_date}|${s.start_time}|${s.end_time}|${s.slot_duration_minutes}|${s.max_capacity}|${s.status}`,
          ),
      );
      const distinctTimeWindows = new Set(
        visibleSessions.flatMap((session) =>
          (session.appointment_slots ?? []).map(
            (sl) => `${session.session_date}|${sl.start_time}|${sl.end_time}`,
          ),
        ),
      );
      const allSlots = visibleSessions.flatMap((session) => session.appointment_slots ?? []);
      const nonClosedSlots = allSlots.filter((slot) => slot.status !== 'CLOSED');

      return {
        id: row.id,
        club_id: row.club_id,
        campaign_name: row.campaign_name,
        campaign_code: row.campaign_code,
        description: cleanCampaignDescription(row.description),
        location: row.location,
        start_date: row.start_date,
        end_date: row.end_date,
        medical_level: extractCampaignMedicalLevel(row),
        status: row.status,
        is_active: row.is_active,
        booking_token: row.booking_token,
        created_by: row.created_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
        club: row.club,
        sessionsCount: groupedKeys.size,
        openSessionsCount: openGroupKeys.size,
        slotsCount: distinctTimeWindows.size,
        totalCapacity: nonClosedSlots.reduce((sum, slot) => sum + slot.capacity, 0),
        bookedCount: allSlots.reduce((sum, slot) => sum + slot.booked_count, 0),
      };
    });
}

export async function fetchCampaignDetails(campaignId: string): Promise<CampaignDetails> {
  const { data: campaignRow, error: campaignErr } = await supabase
    .from('campaigns')
    .select(
      `
      *,
      club:clubs (*)
    `,
    )
    .eq('id', campaignId)
    .single();

  if (campaignErr) throw campaignErr;

  const typedCampaign = campaignRow as unknown as Campaign & { club: Club };

  const [clubSportsRes, sessionsRes, bookingsRes] = await Promise.all([
    supabase
      .from('club_sports')
      .select('sport:sports (*)')
      .eq('club_id', typedCampaign.club_id),
    supabase
      .from('campaign_sessions')
      .select(
        `
        *,
        sport:sports (*),
        appointment_slots (*)
      `,
      )
      .eq('campaign_id', campaignId)
      .order('session_date', { ascending: true })
      .order('start_time', { ascending: true }),
    supabase
      .from('bookings')
      .select(
        `
        id,
        player_id,
        status,
        sport_id,
        sport:sports!bookings_sport_id_fkey (sport_name_ar, sport_name_en),
        session:campaign_sessions!bookings_session_id_fkey (session_date)
      `,
      )
      .eq('campaign_id', campaignId),
  ]);

  if (clubSportsRes.error) throw clubSportsRes.error;
  if (sessionsRes.error) throw sessionsRes.error;
  if (bookingsRes.error) throw bookingsRes.error;

  const clubSports = ((clubSportsRes.data ?? []) as unknown as RawClubSportRow[])
    .map((item) => item.sport)
    .filter((sport): sport is Sport => Boolean(sport));

  const sessions = ((sessionsRes.data ?? []) as unknown as RawSessionWithSlots[])
    .map(mapSessionDetails)
    .filter((session): session is SessionWithDetails => Boolean(session));

  const bookings = (bookingsRes.data ?? []) as unknown as Array<{
    id: string;
    player_id: string;
    status: string;
    sport_id: string;
    sport: { sport_name_ar: string; sport_name_en: string } | null;
    session: { session_date: string } | null;
  }>;

  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');
  const uniquePlayers = new Set(confirmedBookings.map((b) => b.player_id));

  const sportMap = new Map<
    string,
    { sportId: string; sportNameAr: string; sportNameEn: string; confirmedCount: number }
  >();
  const dateMap = new Map<string, number>();

  for (const b of confirmedBookings) {
    const sp = sportMap.get(b.sport_id) ?? {
      sportId: b.sport_id,
      sportNameAr: b.sport?.sport_name_ar ?? '',
      sportNameEn: b.sport?.sport_name_en ?? '',
      confirmedCount: 0,
    };
    sp.confirmedCount += 1;
    sportMap.set(b.sport_id, sp);

    if (b.session?.session_date) {
      dateMap.set(b.session.session_date, (dateMap.get(b.session.session_date) ?? 0) + 1);
    }
  }

  const activeWindows = new Set(
    sessions
      .filter((s) => s.status !== 'CANCELLED')
      .map((s) => `${s.session_date}|${s.start_time}|${s.end_time}`),
  );
  const visibleSessions = sessions.filter((s) => {
    if (
      s.status === 'CANCELLED' &&
      s.bookedCount === 0 &&
      activeWindows.has(`${s.session_date}|${s.start_time}|${s.end_time}`)
    ) {
      return false;
    }
    return true;
  });
  const groupedKeys = new Set(
    visibleSessions.map(
      (s) =>
        `${s.session_date}|${s.start_time}|${s.end_time}|${s.slot_duration_minutes}|${s.max_capacity}|${s.status}`,
    ),
  );
  const openGroupKeys = new Set(
    visibleSessions
      .filter((s) => s.status === 'OPEN')
      .map(
        (s) =>
          `${s.session_date}|${s.start_time}|${s.end_time}|${s.slot_duration_minutes}|${s.max_capacity}|${s.status}`,
      ),
  );
  const distinctTimeWindows = new Set(
    visibleSessions.flatMap((s) =>
      s.slots.map((sl) => `${s.session_date}|${sl.start_time}|${sl.end_time}`),
    ),
  );

  const openSessionsCount = openGroupKeys.size;
  const slotsCount = distinctTimeWindows.size;
  const availableSlotsCount = visibleSessions.reduce((sum, s) => sum + s.availableSlotsCount, 0);
  const totalCapacity = visibleSessions.reduce((sum, s) => sum + s.totalCapacity, 0);
  const bookedCount = visibleSessions.reduce((sum, s) => sum + s.bookedCount, 0);

  return {
    id: typedCampaign.id,
    club_id: typedCampaign.club_id,
    campaign_name: typedCampaign.campaign_name,
    campaign_code: typedCampaign.campaign_code,
    description: cleanCampaignDescription(typedCampaign.description),
    location: typedCampaign.location,
    start_date: typedCampaign.start_date,
    end_date: typedCampaign.end_date,
    medical_level: extractCampaignMedicalLevel(typedCampaign),
    status: typedCampaign.status,
    is_active: typedCampaign.is_active,
    booking_token: typedCampaign.booking_token,
    created_by: typedCampaign.created_by,
    created_at: typedCampaign.created_at,
    updated_at: typedCampaign.updated_at,
    club: typedCampaign.club,
    clubSports,
    sessions,
    sessionsCount: groupedKeys.size,
    openSessionsCount,
    slotsCount,
    availableSlotsCount,
    totalCapacity,
    bookedCount,
    confirmedBookingsCount: confirmedBookings.length,
    cancelledBookingsCount: cancelledBookings.length,
    uniquePlayersCount: uniquePlayers.size,
    bookingsBySport: Array.from(sportMap.values()).sort(
      (a, b) => b.confirmedCount - a.confirmedCount,
    ),
    bookingsByDate: Array.from(dateMap.entries())
      .map(([date, confirmedCount]) => ({ date, confirmedCount }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

let medicalLevelColumnAvailable: boolean | null = null;

function isMissingMedicalLevelColumnError(err: { message?: string; code?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return msg.includes('medical_level') || err.code === 'PGRST204' || err.code === '42703';
}

export async function createCampaign(payload: CampaignPayload): Promise<Campaign> {
  const baseFields = {
    club_id: payload.club_id,
    campaign_name: payload.campaign_name.trim(),
    campaign_code: payload.campaign_code.trim().toUpperCase(),
    location: payload.location?.trim() || null,
    start_date: payload.start_date,
    end_date: payload.end_date,
    status: 'DRAFT',
    is_active: payload.is_active ?? true,
  };

  const encodedDescription = encodeCampaignDescriptionWithLevel(
    payload.description,
    payload.medical_level,
  );

  if (medicalLevelColumnAvailable === false) {
    const { data: fallbackData, error: fallbackErr } = await supabase
      .from('campaigns')
      .insert({
        ...baseFields,
        description: encodedDescription,
      })
      .select('*')
      .single();
    if (fallbackErr) throw fallbackErr;
    return {
      ...fallbackData,
      description: cleanCampaignDescription(fallbackData.description),
      medical_level: extractCampaignMedicalLevel(fallbackData),
    } as Campaign;
  }

  const { data, error } = await supabase
    .from('campaigns')
    .insert({
      ...baseFields,
      medical_level: payload.medical_level,
      description: encodedDescription,
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingMedicalLevelColumnError(error)) {
      medicalLevelColumnAvailable = false;
      const { data: fallbackData, error: fallbackErr } = await supabase
        .from('campaigns')
        .insert({
          ...baseFields,
          description: encodedDescription,
        })
        .select('*')
        .single();
      if (fallbackErr) throw fallbackErr;
      return {
        ...fallbackData,
        description: cleanCampaignDescription(fallbackData.description),
        medical_level: extractCampaignMedicalLevel(fallbackData),
      } as Campaign;
    }
    throw error;
  }
  medicalLevelColumnAvailable = true;
  return {
    ...data,
    description: cleanCampaignDescription(data.description),
    medical_level: extractCampaignMedicalLevel(data),
  } as Campaign;
}

export async function updateCampaign(id: string, payload: CampaignPayload): Promise<Campaign> {
  const baseFields = {
    club_id: payload.club_id,
    campaign_name: payload.campaign_name.trim(),
    campaign_code: payload.campaign_code.trim().toUpperCase(),
    location: payload.location?.trim() || null,
    start_date: payload.start_date,
    end_date: payload.end_date,
    is_active: payload.is_active ?? true,
  };

  const encodedDescription = encodeCampaignDescriptionWithLevel(
    payload.description,
    payload.medical_level,
  );

  if (medicalLevelColumnAvailable === false) {
    const { data: fallbackData, error: fallbackErr } = await supabase
      .from('campaigns')
      .update({
        ...baseFields,
        description: encodedDescription,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (fallbackErr) throw fallbackErr;
    return {
      ...fallbackData,
      description: cleanCampaignDescription(fallbackData.description),
      medical_level: extractCampaignMedicalLevel(fallbackData),
    } as Campaign;
  }

  const { data, error } = await supabase
    .from('campaigns')
    .update({
      ...baseFields,
      medical_level: payload.medical_level,
      description: encodedDescription,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    if (isMissingMedicalLevelColumnError(error)) {
      medicalLevelColumnAvailable = false;
      const { data: fallbackData, error: fallbackErr } = await supabase
        .from('campaigns')
        .update({
          ...baseFields,
          description: encodedDescription,
        })
        .eq('id', id)
        .select('*')
        .single();
      if (fallbackErr) throw fallbackErr;
      return {
        ...fallbackData,
        description: cleanCampaignDescription(fallbackData.description),
        medical_level: extractCampaignMedicalLevel(fallbackData),
      } as Campaign;
    }
    throw error;
  }
  medicalLevelColumnAvailable = true;
  return {
    ...data,
    description: cleanCampaignDescription(data.description),
    medical_level: extractCampaignMedicalLevel(data),
  } as Campaign;
}

export async function updateCampaignStatus(id: string, status: CampaignStatus): Promise<Campaign> {
  const { data, error } = await supabase
    .from('campaigns')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function setCampaignAvailability(id: string, isActive: boolean): Promise<Campaign> {
  const { data, error } = await supabase
    .from('campaigns')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function createCampaignSession(
  payload: CampaignSessionPayload,
): Promise<CampaignSession> {
  const { data, error } = await supabase
    .from('campaign_sessions')
    .insert({
      campaign_id: payload.campaign_id,
      sport_id: payload.sport_id,
      session_date: payload.session_date,
      start_time: payload.start_time,
      end_time: payload.end_time,
      slot_duration_minutes: payload.slot_duration_minutes,
      max_capacity: payload.max_capacity,
      status: 'OPEN',
    })
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateCampaignSession(
  id: string,
  payload: Omit<CampaignSessionPayload, 'campaign_id'>,
): Promise<CampaignSession> {
  const { data, error } = await supabase
    .from('campaign_sessions')
    .update({
      sport_id: payload.sport_id,
      session_date: payload.session_date,
      start_time: payload.start_time,
      end_time: payload.end_time,
      slot_duration_minutes: payload.slot_duration_minutes,
      max_capacity: payload.max_capacity,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function setCampaignSessionStatus(
  id: string,
  status: SessionStatus,
): Promise<CampaignSession> {
  const { data, error } = await supabase
    .from('campaign_sessions')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function generateSessionSlots(
  sessionId: string,
  slotDurationMinutes?: number,
  capacity?: number,
): Promise<SlotGenerationResult> {
  const { data, error } = await supabase.rpc('generate_session_slots', {
    p_session_id: sessionId,
    p_slot_duration_minutes: slotDurationMinutes,
    p_capacity: capacity,
  });

  if (error) throw error;
  return data as unknown as SlotGenerationResult;
}

export async function updateAppointmentSlot(
  slotId: string,
  updates: { capacity?: number; status?: SlotStatus },
): Promise<AppointmentSlot> {
  const { data, error } = await supabase
    .from('appointment_slots')
    .update(updates)
    .eq('id', slotId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

interface RawCalendarSessionRow extends RawSessionWithSlots {
  campaign: (Campaign & { club: Club | null }) | null;
}

export async function fetchCalendarSessions(): Promise<CalendarSessionItem[]> {
  const { data, error } = await supabase
    .from('campaign_sessions')
    .select(
      `
      *,
      sport:sports (*),
      appointment_slots (*),
      campaign:campaigns (
        *,
        club:clubs (*)
      )
    `,
    )
    .order('session_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) throw error;

  const items: CalendarSessionItem[] = [];
  for (const raw of (data ?? []) as unknown as RawCalendarSessionRow[]) {
    if (!raw.campaign || !raw.campaign.club) continue;
    const mapped = mapSessionDetails(raw);
    if (!mapped) continue;

    items.push({
      ...mapped,
      campaign: raw.campaign,
      club: raw.campaign.club,
    });
  }
  return items;
}
