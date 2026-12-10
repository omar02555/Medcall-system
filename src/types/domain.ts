import type { Tables } from './database';

export type EntityStatus = 'ACTIVE' | 'INACTIVE';
export type CampaignStatus = 'DRAFT' | 'PUBLISHED' | 'COMPLETED' | 'CANCELLED';
export type CampaignMedicalLevel = 'LEVEL_2' | 'LEVEL_3';
export type SessionStatus = 'OPEN' | 'CLOSED' | 'CANCELLED';
export type SlotStatus = 'AVAILABLE' | 'FULL' | 'CLOSED';

export type PlayerGender = 'MALE' | 'FEMALE';
export type IdentityDocumentType = 'NATIONAL_ID' | 'BIRTH_CERTIFICATE' | 'PASSPORT' | 'OTHER';
export type SportsLevel = 'RECREATIONAL' | 'COMPETITIVE' | 'PROFESSIONAL';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';
export type BookingHistoryEventType =
  | 'BOOKING_CREATED'
  | 'BOOKING_RESCHEDULED'
  | 'BOOKING_CANCELLED'
  | 'REGISTRATION_UPDATED'
  | 'QUESTIONNAIRE_UPDATED';

export type PainLocationCode = 'KNEE' | 'ANKLE' | 'BACK' | 'SHOULDER' | 'OTHER';

export type AdminProfile = Tables<'admin_profiles'>;
export type Club = Tables<'clubs'>;
export type ClubContact = Tables<'club_contacts'>;
export type Sport = Tables<'sports'>;
export type ClubSport = Tables<'club_sports'>;
export type AuditLog = Tables<'audit_logs'>;
export type Campaign = Tables<'campaigns'>;
export type CampaignSession = Tables<'campaign_sessions'>;
export type AppointmentSlot = Tables<'appointment_slots'>;
export type Player = Tables<'players'>;
export type Booking = Tables<'bookings'>;
export type BookingHistory = Tables<'booking_history'>;
export type MedicalQuestionnaire = Tables<'medical_questionnaires'>;

export type NutritionQuality = 'YES' | 'NO' | 'SOMETIMES';

export interface QuestionnaireAnswersV1 {
  medical_history: {
    chronic_disease: boolean | null;
    chronic_disease_details: string;
    previous_surgery: boolean | null;
    previous_surgery_details: string;
    allergies: boolean | null;
    allergies_details: string;
    regular_medications: boolean | null;
    regular_medications_details: string;
  };
  cardiovascular: {
    chest_pain: boolean | null;
    exertional_dyspnea: boolean | null;
    fainting_dizziness: boolean | null;
    palpitations: boolean | null;
    heart_or_bp_diagnosis: boolean | null;
    heart_or_bp_details: string;
    family_sudden_death: boolean | null;
    family_sudden_death_details: string;
  };
  respiratory: {
    asthma_or_chest_allergy: boolean | null;
    wheezing_or_cough: boolean | null;
    respiratory_inhalers: boolean | null;
  };
  musculoskeletal: {
    fractures: boolean | null;
    sprains: boolean | null;
    muscle_injuries: boolean | null;
    pain_locations: PainLocationCode[];
    other_pain_location: string;
    previous_play_restriction: boolean | null;
  };
  nervous: {
    concussion_or_head_injury: boolean | null;
    seizures_or_loss_of_consciousness: boolean | null;
  };
  lifestyle: {
    fatigue_or_weight_loss: boolean | null;
    average_sleep_hours: number | null;
    nutrition_quality: NutritionQuality | null;
  };
}

export interface PublicCampaignInfo {
  id?: string;
  campaign_name: string;
  campaign_code?: string;
  description?: string | null;
  location: string | null;
  start_date: string;
  end_date: string;
  medical_level?: CampaignMedicalLevel;
  club_name: string;
  club_code?: string;
  logo_url?: string | null;
}

export interface PublicSportOption {
  id: string;
  sport_name_ar: string;
  sport_name_en: string;
  sport_code: string;
}

export interface PublicSlotOption {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number;
  remaining_capacity: number;
  status: 'AVAILABLE' | 'FULL' | 'CLOSED';
}

export interface PublicSessionOption {
  id: string;
  sport_id: string;
  sport_name_ar: string;
  sport_name_en: string;
  sport_code: string;
  session_date: string;
  start_time: string;
  end_time: string;
  slots: PublicSlotOption[];
}

export interface PublicCampaignResponse {
  available: boolean;
  reason?: 'INVALID_OR_NOT_FOUND' | 'INVALID_OR_UNAVAILABLE' | 'NO_AVAILABLE_SLOTS';
  campaign?: PublicCampaignInfo;
  sports?: PublicSportOption[];
  sessions?: PublicSessionOption[];
}

export interface PublicBookingConfirmation {
  booking_reference: string;
  player_name: string;
  club_name: string;
  campaign_name: string;
  sport_name_ar: string;
  sport_name_en: string;
  session_date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  age_at_examination: number;
  sports_level: SportsLevel;
  medical_level?: CampaignMedicalLevel;
}

export interface BookingHistoryWithAdmin extends BookingHistory {
  admin: Pick<AdminProfile, 'id' | 'full_name' | 'email'> | null;
  old_session: Pick<CampaignSession, 'id' | 'session_date' | 'start_time' | 'end_time'> | null;
  old_slot: Pick<AppointmentSlot, 'id' | 'start_time' | 'end_time'> | null;
  new_session: Pick<CampaignSession, 'id' | 'session_date' | 'start_time' | 'end_time'> | null;
  new_slot: Pick<AppointmentSlot, 'id' | 'start_time' | 'end_time'> | null;
}

export interface BookingWithDetails extends Booking {
  player: Player;
  club: Pick<Club, 'id' | 'club_name' | 'club_code'> & {
    address?: string | null;
    description?: string | null;
    governorate?: string;
  };
  campaign: Pick<
    Campaign,
    'id' | 'campaign_name' | 'campaign_code' | 'location' | 'status' | 'medical_level'
  >;
  sport: Pick<Sport, 'id' | 'sport_name_ar' | 'sport_name_en' | 'sport_code'>;
  session: Pick<CampaignSession, 'id' | 'session_date' | 'start_time' | 'end_time' | 'status'>;
  slot: Pick<AppointmentSlot, 'id' | 'start_time' | 'end_time' | 'capacity' | 'booked_count' | 'status'>;
  questionnaire: MedicalQuestionnaire | null;
}

export interface PlayerBookingSummary extends Booking {
  club: Pick<Club, 'id' | 'club_name' | 'club_code'>;
  campaign: Pick<Campaign, 'id' | 'campaign_name' | 'campaign_code' | 'location' | 'status' | 'medical_level'>;
  sport: Pick<Sport, 'id' | 'sport_name_ar' | 'sport_name_en' | 'sport_code'>;
  session: Pick<CampaignSession, 'id' | 'session_date' | 'start_time' | 'end_time'>;
  slot: Pick<AppointmentSlot, 'id' | 'start_time' | 'end_time'>;
  questionnaire: MedicalQuestionnaire | null;
}

export interface PlayerWithStats extends Player {
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  clubs: Pick<Club, 'id' | 'club_name' | 'club_code'>[];
  sports: Pick<Sport, 'id' | 'sport_name_ar' | 'sport_name_en'>[];
  latestExamDate: string | null;
  registrationYears: string[];
}

export interface LinkedSportSummary {
  linkId: string;
  sport: Sport;
}

export interface LinkedClubSummary {
  linkId: string;
  club: Club;
}

export interface ClubWithSports extends Club {
  governorate?: string;
  linkedSports: LinkedSportSummary[];
  contacts: ClubContact[];
}

export interface SportWithClubs extends Sport {
  linkedClubs: LinkedClubSummary[];
}

export interface AuditLogWithAdmin extends AuditLog {
  admin: Pick<AdminProfile, 'id' | 'full_name' | 'email'> | null;
}

export interface CampaignWithStats extends Campaign {
  club: Club;
  sessionsCount: number;
  openSessionsCount: number;
  slotsCount: number;
  totalCapacity: number;
  bookedCount: number;
}

export interface SessionWithDetails extends CampaignSession {
  sport: Sport;
  slots: AppointmentSlot[];
  slotsCount: number;
  availableSlotsCount: number;
  totalCapacity: number;
  bookedCount: number;
}

export interface CalendarSessionItem extends SessionWithDetails {
  campaign: Campaign;
  club: Club;
}

export interface CampaignDetails extends Campaign {
  club: Club;
  clubSports: Sport[];
  sessions: SessionWithDetails[];
  sessionsCount: number;
  openSessionsCount: number;
  slotsCount: number;
  availableSlotsCount: number;
  totalCapacity: number;
  bookedCount: number;
  confirmedBookingsCount: number;
  cancelledBookingsCount: number;
  uniquePlayersCount: number;
  bookingsBySport: Array<{
    sportId: string;
    sportNameAr: string;
    sportNameEn: string;
    confirmedCount: number;
  }>;
  bookingsByDate: Array<{
    date: string;
    confirmedCount: number;
  }>;
}

export interface SlotGenerationResult {
  session_id: string;
  created_count: number;
  skipped_count: number;
  remaining_minutes: number;
  slot_duration_minutes: number;
  capacity: number;
}

export interface DashboardSummary {
  totalClubs: number;
  activeClubs: number;
  totalSports: number;
  activeSports: number;
  totalCampaigns: number;
  activeCampaigns: number;
  draftCampaigns: number;
  upcomingCampaigns: number;
  completedCampaigns: number;
  totalSessions: number;
  totalSlots: number;
  totalCapacity: number;
  totalPlayers: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
}

export type AppSectionId =
  | 'dashboard'
  | 'clubs'
  | 'sports'
  | 'campaigns'
  | 'bookings'
  | 'players'
  | 'forms'
  | 'reports'
  | 'settings';

export type DocumentType =
  | 'INDIVIDUAL_PDF'
  | 'INDIVIDUAL_DOCX'
  | 'BULK_ZIP'
  | 'PRINT_BATCH'
  | 'DAILY_EXCEL'
  | 'HISTORICAL_EXCEL';

export type GeneratedDocument = Tables<'generated_documents'>;

export interface GeneratedDocumentWithDetails extends GeneratedDocument {
  booking: { booking_reference: string } | null;
  player: { full_name: string; player_code: string } | null;
  campaign: { campaign_name: string; campaign_code: string } | null;
  club: { club_name: string } | null;
  admin: Pick<AdminProfile, 'id' | 'full_name' | 'email'> | null;
}
