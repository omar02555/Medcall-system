import {
  cleanCampaignDescription,
  cleanClubDescription,
  extractCampaignMedicalLevel,
  extractClubGovernorate,
} from '@/lib/campaignMetadata';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type {
  BookingHistoryWithAdmin,
  BookingWithDetails,
  IdentityDocumentType,
  MedicalQuestionnaire,
  PlayerGender,
  QuestionnaireAnswersV1,
  SportsLevel,
} from '@/types/domain';

export interface RescheduleSlotOption {
  slotId: string;
  sessionId: string;
  sessionDate: string;
  sportNameAr: string;
  sportNameEn: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
}

export interface AdminUpdateRegistrationInput {
  bookingId: string;
  fullName: string;
  dateOfBirth: string;
  gender: PlayerGender;
  identityDocumentType: IdentityDocumentType;
  identityDocumentNumber: string;
  phone: string;
  sportsLevel: SportsLevel;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelationship?: string;
  notes?: string;
}

function unwrapQuestionnaire(
  raw: MedicalQuestionnaire | MedicalQuestionnaire[] | null | undefined,
): MedicalQuestionnaire | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw;
}

export async function fetchAllBookings(): Promise<BookingWithDetails[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `
      *,
      player:players!bookings_player_id_fkey (*),
      club:clubs!bookings_club_id_fkey (*),
      campaign:campaigns!bookings_campaign_id_fkey (*),
      sport:sports!bookings_sport_id_fkey (id, sport_name_ar, sport_name_en, sport_code),
      session:campaign_sessions!bookings_session_id_fkey (id, session_date, start_time, end_time, status),
      slot:appointment_slots!bookings_slot_id_fkey (id, start_time, end_time, capacity, booked_count, status),
      questionnaire:medical_questionnaires (*)
    `,
    )
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as unknown as Array<
    Omit<BookingWithDetails, 'questionnaire' | 'campaign' | 'club'> & {
      club: BookingWithDetails['club'] & { description?: string | null; address?: string | null };
      campaign: BookingWithDetails['campaign'] & {
        description?: string | null;
        medical_level?: string | null;
      };
      questionnaire?: MedicalQuestionnaire | MedicalQuestionnaire[] | null;
    }
  >;

  // Compute sequential booking number (1, 2, 3...) per campaign in registration order
  const byCampaign = new Map<string, typeof rows>();
  for (const r of rows) {
    const bucket = byCampaign.get(r.campaign_id);
    if (bucket) bucket.push(r);
    else byCampaign.set(r.campaign_id, [r]);
  }

  const serialByBookingId = new Map<string, string>();
  for (const bucket of byCampaign.values()) {
    const ordered = [...bucket].sort((a, b) => {
      const t = a.created_at.localeCompare(b.created_at);
      if (t !== 0) return t;
      return a.id.localeCompare(b.id);
    });
    ordered.forEach((b, idx) => {
      serialByBookingId.set(b.id, String(idx + 1));
    });
  }

  return rows.map((row) => {
    const seqRef = /^\d+$/.test(row.booking_reference)
      ? row.booking_reference
      : (serialByBookingId.get(row.id) ?? row.booking_reference);

    return {
      ...row,
      booking_reference: seqRef,
      club: {
        ...row.club,
        description: cleanClubDescription(row.club?.description),
        governorate: extractClubGovernorate(row.club),
      },
      campaign: {
        ...row.campaign,
        description: cleanCampaignDescription(row.campaign?.description),
        medical_level: extractCampaignMedicalLevel(row.campaign),
      } as BookingWithDetails['campaign'],
      questionnaire: unwrapQuestionnaire(row.questionnaire),
    };
  });
}

export async function fetchBookingHistory(bookingId: string): Promise<BookingHistoryWithAdmin[]> {
  const { data, error } = await supabase
    .from('booking_history')
    .select(
      `
      *,
      admin:admin_profiles!booking_history_changed_by_fkey (id, full_name, email),
      old_session:campaign_sessions!booking_history_old_session_id_fkey (id, session_date, start_time, end_time),
      old_slot:appointment_slots!booking_history_old_slot_id_fkey (id, start_time, end_time),
      new_session:campaign_sessions!booking_history_new_session_id_fkey (id, session_date, start_time, end_time),
      new_slot:appointment_slots!booking_history_new_slot_id_fkey (id, start_time, end_time)
    `,
    )
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as BookingHistoryWithAdmin[];
}

export async function fetchAvailableSlotsForReschedule(
  campaignId: string,
  currentSlotId: string,
): Promise<RescheduleSlotOption[]> {
  const { data, error } = await supabase
    .from('campaign_sessions')
    .select(
      `
      id,
      session_date,
      status,
      sport:sports!campaign_sessions_sport_id_fkey (sport_name_ar, sport_name_en),
      slots:appointment_slots (id, start_time, end_time, capacity, booked_count, status)
    `,
    )
    .eq('campaign_id', campaignId)
    .eq('status', 'OPEN')
    .order('session_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) throw error;

  const options: RescheduleSlotOption[] = [];
  for (const session of (data ?? []) as unknown as Array<{
    id: string;
    session_date: string;
    sport: { sport_name_ar: string; sport_name_en: string } | null;
    slots: Array<{
      id: string;
      start_time: string;
      end_time: string;
      capacity: number;
      booked_count: number;
      status: string;
    }>;
  }>) {
    for (const slot of session.slots ?? []) {
      if (
        slot.id !== currentSlotId &&
        slot.status === 'AVAILABLE' &&
        slot.booked_count < slot.capacity
      ) {
        options.push({
          slotId: slot.id,
          sessionId: session.id,
          sessionDate: session.session_date,
          sportNameAr: session.sport?.sport_name_ar ?? '',
          sportNameEn: session.sport?.sport_name_en ?? '',
          startTime: slot.start_time,
          endTime: slot.end_time,
          capacity: slot.capacity,
          bookedCount: slot.booked_count,
          remaining: Math.max(0, slot.capacity - slot.booked_count),
        });
      }
    }
  }

  options.sort((a, b) => {
    const d = a.sessionDate.localeCompare(b.sessionDate);
    if (d !== 0) return d;
    return a.startTime.localeCompare(b.startTime);
  });

  return options;
}

export async function adminCancelBooking(bookingId: string, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('admin_cancel_booking', {
    p_booking_id: bookingId,
    p_reason: reason?.trim() || undefined,
  });
  if (error) throw error;
}

export async function adminRescheduleBooking(
  bookingId: string,
  newSlotId: string,
  notes?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_reschedule_booking', {
    p_booking_id: bookingId,
    p_new_slot_id: newSlotId,
    p_notes: notes?.trim() || undefined,
  });
  if (error) throw error;
}

export async function adminUpdateBookingRegistration(
  input: AdminUpdateRegistrationInput,
): Promise<void> {
  const { error } = await supabase.rpc('admin_update_booking_registration', {
    p_booking_id: input.bookingId,
    p_full_name: input.fullName.trim(),
    p_date_of_birth: input.dateOfBirth,
    p_gender: input.gender,
    p_identity_document_type: input.identityDocumentType,
    p_identity_document_number: input.identityDocumentNumber.trim(),
    p_phone: input.phone.trim(),
    p_sports_level: input.sportsLevel,
    p_guardian_name: input.guardianName?.trim() || undefined,
    p_guardian_phone: input.guardianPhone?.trim() || undefined,
    p_guardian_relationship: input.guardianRelationship?.trim() || undefined,
    p_notes: input.notes?.trim() || undefined,
  });
  if (error) throw error;
}

export async function adminUpdateBookingQuestionnaire(
  questionnaireId: string,
  answers: QuestionnaireAnswersV1,
): Promise<void> {
  const { error } = await supabase
    .from('medical_questionnaires')
    .update({
      answers: answers as unknown as Json,
    })
    .eq('id', questionnaireId);

  if (error) throw error;
}
