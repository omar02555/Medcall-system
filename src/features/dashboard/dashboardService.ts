import { fetchCampaignsWithStats } from '@/features/campaigns/campaignsService';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import { getCairoTodayIso } from '@/lib/cairoDateTime';
import { supabase } from '@/lib/supabase';
import type {
  AuditLogWithAdmin,
  ClubWithSports,
  DashboardSummary,
} from '@/types/domain';

export interface DashboardUpcomingSession {
  id: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  campaignName: string;
  clubName: string;
  sportNameAr: string;
  sportNameEn: string;
  bookedCount: number;
  totalCapacity: number;
}

export interface DashboardCountBucket {
  id: string;
  labelAr: string;
  labelEn: string;
  count: number;
}

export interface DashboardData {
  summary: DashboardSummary;
  clubs: ClubWithSports[];
  recentLogs: AuditLogWithAdmin[];
  upcomingSessions: DashboardUpcomingSession[];
  bookingsByClub: DashboardCountBucket[];
  bookingsBySport: DashboardCountBucket[];
}

export async function fetchDashboardData(): Promise<DashboardData> {
  const todayCairo = getCairoTodayIso();

  const [
    clubs,
    campaigns,
    sportsRes,
    logsRes,
    playersCountRes,
    bookingsRes,
    upcomingSessionsRes,
  ] = await Promise.all([
    fetchClubsWithSports(),
    fetchCampaignsWithStats(),
    supabase.from('sports').select('id, status'),
    supabase
      .from('audit_logs')
      .select(
        `
        *,
        admin:admin_profiles (
          id,
          full_name,
          email
        )
      `,
      )
      .order('created_at', { ascending: false })
      .limit(12),
    supabase.from('players').select('id', { count: 'exact', head: true }),
    supabase.from('bookings').select(
      `
      id,
      status,
      club_id,
      sport_id,
      club:clubs!bookings_club_id_fkey (club_name),
      sport:sports!bookings_sport_id_fkey (sport_name_ar, sport_name_en)
    `,
    ),
    supabase
      .from('campaign_sessions')
      .select(
        `
        id,
        session_date,
        start_time,
        end_time,
        campaign:campaigns!campaign_sessions_campaign_id_fkey (
          campaign_name,
          status,
          club:clubs!campaigns_club_id_fkey (club_name)
        ),
        sport:sports!campaign_sessions_sport_id_fkey (sport_name_ar, sport_name_en),
        appointment_slots (capacity, booked_count, status)
      `,
      )
      .eq('status', 'OPEN')
      .gte('session_date', todayCairo)
      .order('session_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(8),
  ]);

  if (sportsRes.error) throw sportsRes.error;
  if (logsRes.error) throw logsRes.error;
  if (playersCountRes.error) throw playersCountRes.error;
  if (bookingsRes.error) throw bookingsRes.error;
  if (upcomingSessionsRes.error) throw upcomingSessionsRes.error;

  const sports = sportsRes.data ?? [];
  const bookings = (bookingsRes.data ?? []) as unknown as Array<{
    id: string;
    status: string;
    club_id: string;
    sport_id: string;
    club: { club_name: string } | null;
    sport: { sport_name_ar: string; sport_name_en: string } | null;
  }>;

  const confirmedBookingsList = bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookingsCount = bookings.filter((b) => b.status === 'CANCELLED').length;

  const clubBuckets = new Map<string, DashboardCountBucket>();
  const sportBuckets = new Map<string, DashboardCountBucket>();

  for (const b of confirmedBookingsList) {
    const clubName = b.club?.club_name ?? b.club_id;
    const prevClub = clubBuckets.get(b.club_id) ?? {
      id: b.club_id,
      labelAr: clubName,
      labelEn: clubName,
      count: 0,
    };
    prevClub.count += 1;
    clubBuckets.set(b.club_id, prevClub);

    const prevSport = sportBuckets.get(b.sport_id) ?? {
      id: b.sport_id,
      labelAr: b.sport?.sport_name_ar ?? b.sport_id,
      labelEn: b.sport?.sport_name_en ?? b.sport_id,
      count: 0,
    };
    prevSport.count += 1;
    sportBuckets.set(b.sport_id, prevSport);
  }

  const upcomingSessions: DashboardUpcomingSession[] = (
    (upcomingSessionsRes.data ?? []) as unknown as Array<{
      id: string;
      session_date: string;
      start_time: string;
      end_time: string;
      campaign: {
        campaign_name: string;
        status: string;
        club: { club_name: string } | null;
      } | null;
      sport: { sport_name_ar: string; sport_name_en: string } | null;
      appointment_slots: Array<{
        capacity: number;
        booked_count: number;
        status: string;
      }>;
    }>
  )
    .filter((s) => s.campaign && s.campaign.status !== 'CANCELLED')
    .slice(0, 6)
    .map((s) => {
      const activeSlots = (s.appointment_slots ?? []).filter((sl) => sl.status !== 'CLOSED');
      return {
        id: s.id,
        sessionDate: s.session_date,
        startTime: s.start_time,
        endTime: s.end_time,
        campaignName: s.campaign?.campaign_name ?? '',
        clubName: s.campaign?.club?.club_name ?? '',
        sportNameAr: s.sport?.sport_name_ar ?? '',
        sportNameEn: s.sport?.sport_name_en ?? '',
        bookedCount: activeSlots.reduce((sum, sl) => sum + sl.booked_count, 0),
        totalCapacity: activeSlots.reduce((sum, sl) => sum + sl.capacity, 0),
      };
    });

  const nonCancelledCampaigns = campaigns.filter((c) => c.status !== 'CANCELLED');

  const summary: DashboardSummary = {
    totalClubs: clubs.length,
    activeClubs: clubs.filter((club) => club.status === 'ACTIVE').length,
    totalSports: sports.length,
    activeSports: sports.filter((sport) => sport.status === 'ACTIVE').length,
    totalCampaigns: campaigns.length,
    activeCampaigns: campaigns.filter(
      (c) => c.status === 'PUBLISHED' && c.is_active && c.end_date >= todayCairo,
    ).length,
    draftCampaigns: campaigns.filter((c) => c.status === 'DRAFT').length,
    upcomingCampaigns: campaigns.filter(
      (c) =>
        (c.status === 'PUBLISHED' || c.status === 'DRAFT') && c.start_date > todayCairo,
    ).length,
    completedCampaigns: campaigns.filter((c) => c.status === 'COMPLETED').length,
    totalSessions: nonCancelledCampaigns.reduce((sum, c) => sum + c.openSessionsCount, 0),
    totalSlots: nonCancelledCampaigns.reduce((sum, c) => sum + c.slotsCount, 0),
    totalCapacity: nonCancelledCampaigns.reduce((sum, c) => sum + c.totalCapacity, 0),
    totalPlayers: playersCountRes.count ?? 0,
    totalBookings: bookings.length,
    confirmedBookings: confirmedBookingsList.length,
    cancelledBookings: cancelledBookingsCount,
  };

  const recentLogs = (logsRes.data ?? []) as unknown as AuditLogWithAdmin[];

  return {
    summary,
    clubs,
    recentLogs,
    upcomingSessions,
    bookingsByClub: Array.from(clubBuckets.values()).sort((a, b) => b.count - a.count),
    bookingsBySport: Array.from(sportBuckets.values()).sort((a, b) => b.count - a.count),
  };
}
