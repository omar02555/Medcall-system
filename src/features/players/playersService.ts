import { supabase } from '@/lib/supabase';
import type {
  Club,
  MedicalQuestionnaire,
  Player,
  PlayerBookingSummary,
  PlayerWithStats,
  Sport,
} from '@/types/domain';

function unwrapQuestionnaire(
  raw: MedicalQuestionnaire | MedicalQuestionnaire[] | null | undefined,
): MedicalQuestionnaire | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw;
}

export async function fetchPlayersWithStats(): Promise<PlayerWithStats[]> {
  const [playersRes, bookingsRes] = await Promise.all([
    supabase.from('players').select('*').order('created_at', { ascending: false }),
    supabase.from('bookings').select(
      `
      id,
      player_id,
      status,
      created_at,
      club:clubs!bookings_club_id_fkey (id, club_name, club_code),
      sport:sports!bookings_sport_id_fkey (id, sport_name_ar, sport_name_en),
      session:campaign_sessions!bookings_session_id_fkey (session_date)
    `,
    ),
  ]);

  if (playersRes.error) throw playersRes.error;
  if (bookingsRes.error) throw bookingsRes.error;

  const players = (playersRes.data ?? []) as Player[];
  const bookingRows = (bookingsRes.data ?? []) as unknown as Array<{
    id: string;
    player_id: string;
    status: string;
    created_at: string;
    club: Pick<Club, 'id' | 'club_name' | 'club_code'> | null;
    sport: Pick<Sport, 'id' | 'sport_name_ar' | 'sport_name_en'> | null;
    session: { session_date: string } | null;
  }>;

  const byPlayer = new Map<string, typeof bookingRows>();
  for (const row of bookingRows) {
    const existing = byPlayer.get(row.player_id);
    if (existing) {
      existing.push(row);
    } else {
      byPlayer.set(row.player_id, [row]);
    }
  }

  return players.map((player) => {
    const pBookings = byPlayer.get(player.id) ?? [];
    const clubMap = new Map<string, Pick<Club, 'id' | 'club_name' | 'club_code'>>();
    const sportMap = new Map<string, Pick<Sport, 'id' | 'sport_name_ar' | 'sport_name_en'>>();
    const yearSet = new Set<string>();

    const createdYear = player.created_at.slice(0, 4);
    if (createdYear) yearSet.add(createdYear);

    let confirmedBookings = 0;
    let cancelledBookings = 0;
    let latestExamDate: string | null = null;

    for (const b of pBookings) {
      if (b.status === 'CONFIRMED') confirmedBookings += 1;
      else if (b.status === 'CANCELLED') cancelledBookings += 1;

      if (b.club) clubMap.set(b.club.id, b.club);
      if (b.sport) sportMap.set(b.sport.id, b.sport);
      if (b.created_at) yearSet.add(b.created_at.slice(0, 4));
      if (b.session?.session_date) {
        yearSet.add(b.session.session_date.slice(0, 4));
        if (!latestExamDate || b.session.session_date > latestExamDate) {
          latestExamDate = b.session.session_date;
        }
      }
    }

    return {
      ...player,
      totalBookings: pBookings.length,
      confirmedBookings,
      cancelledBookings,
      clubs: Array.from(clubMap.values()),
      sports: Array.from(sportMap.values()),
      latestExamDate,
      registrationYears: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
    };
  });
}

export async function fetchPlayerProfile(playerId: string): Promise<{
  player: Player;
  bookings: PlayerBookingSummary[];
}> {
  const [playerRes, bookingsRes] = await Promise.all([
    supabase.from('players').select('*').eq('id', playerId).single(),
    supabase
      .from('bookings')
      .select(
        `
        *,
        club:clubs!bookings_club_id_fkey (id, club_name, club_code),
        campaign:campaigns!bookings_campaign_id_fkey (id, campaign_name, campaign_code, location, status),
        sport:sports!bookings_sport_id_fkey (id, sport_name_ar, sport_name_en, sport_code),
        session:campaign_sessions!bookings_session_id_fkey (id, session_date, start_time, end_time),
        slot:appointment_slots!bookings_slot_id_fkey (id, start_time, end_time),
        questionnaire:medical_questionnaires (*)
      `,
      )
      .eq('player_id', playerId)
      .order('created_at', { ascending: false }),
  ]);

  if (playerRes.error) throw playerRes.error;
  if (bookingsRes.error) throw bookingsRes.error;

  const rawBookings = (bookingsRes.data ?? []) as unknown as Array<
    Omit<PlayerBookingSummary, 'questionnaire'> & {
      questionnaire?: MedicalQuestionnaire | MedicalQuestionnaire[] | null;
    }
  >;

  return {
    player: playerRes.data as Player,
    bookings: rawBookings.map((b) => ({
      ...b,
      questionnaire: unwrapQuestionnaire(b.questionnaire),
    })),
  };
}

export async function clearPlayerDuplicateFlag(playerId: string): Promise<void> {
  const { error } = await supabase
    .from('players')
    .update({
      potential_duplicate_flag: false,
      potential_duplicate_notes: null,
    })
    .eq('id', playerId);

  if (error) throw error;
}
