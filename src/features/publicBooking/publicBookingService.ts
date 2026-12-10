import {
  cleanCampaignDescription,
  extractCampaignMedicalLevel,
} from '@/lib/campaignMetadata';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type {
  IdentityDocumentType,
  PlayerGender,
  PublicBookingConfirmation,
  PublicCampaignResponse,
  QuestionnaireAnswersV1,
  SportsLevel,
} from '@/types/domain';

export interface SubmitPublicBookingInput {
  bookingToken: string;
  sessionId: string;
  slotId: string;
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
  questionnaireAnswers: QuestionnaireAnswersV1;
  accuracyDeclaration: boolean;
  medicalDataConsent: boolean;
  guardianConsent: boolean;
  questionnaireVersion?: string;
  honeypot?: string;
}

export async function fetchPublicCampaignByToken(
  bookingToken: string,
): Promise<PublicCampaignResponse> {
  const { data, error } = await supabase.rpc('get_public_campaign_by_token', {
    p_booking_token: bookingToken.trim(),
  });

  if (error) {
    throw error;
  }

  const parsed = data as unknown as PublicCampaignResponse;
  if (parsed?.campaign) {
    const resolvedLevel = extractCampaignMedicalLevel(parsed.campaign);
    return {
      ...parsed,
      campaign: {
        ...parsed.campaign,
        medical_level: resolvedLevel,
        description: cleanCampaignDescription(parsed.campaign.description),
      },
    };
  }
  return parsed;
}

export async function submitPublicBooking(
  input: SubmitPublicBookingInput,
): Promise<PublicBookingConfirmation> {
  const { data, error } = await supabase.rpc('submit_public_booking', {
    p_booking_token: input.bookingToken.trim(),
    p_session_id: input.sessionId,
    p_slot_id: input.slotId,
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
    p_questionnaire_answers: input.questionnaireAnswers as unknown as Json,
    p_accuracy_declaration: input.accuracyDeclaration,
    p_medical_data_consent: input.medicalDataConsent,
    p_guardian_consent: input.guardianConsent,
    p_questionnaire_version: input.questionnaireVersion ?? 'v1',
    p_honeypot: input.honeypot ?? '',
  });

  if (error) {
    throw error;
  }

  return data as unknown as PublicBookingConfirmation;
}
