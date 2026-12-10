import type { Translations } from '@/i18n/en';
import type { NutritionQuality, PainLocationCode, QuestionnaireAnswersV1 } from '@/types/domain';

export const QUESTIONNAIRE_VERSION_V1 = 'v1';

export const PAIN_LOCATION_CODES: readonly PainLocationCode[] = [
  'KNEE',
  'ANKLE',
  'BACK',
  'SHOULDER',
  'OTHER',
] as const;

export function createDefaultQuestionnaireAnswers(): QuestionnaireAnswersV1 {
  return {
    medical_history: {
      chronic_disease: null,
      chronic_disease_details: '',
      previous_surgery: null,
      previous_surgery_details: '',
      allergies: null,
      allergies_details: '',
      regular_medications: null,
      regular_medications_details: '',
    },
    cardiovascular: {
      chest_pain: null,
      exertional_dyspnea: null,
      fainting_dizziness: null,
      palpitations: null,
      heart_or_bp_diagnosis: null,
      heart_or_bp_details: '',
      family_sudden_death: null,
      family_sudden_death_details: '',
    },
    respiratory: {
      asthma_or_chest_allergy: null,
      wheezing_or_cough: null,
      respiratory_inhalers: null,
    },
    musculoskeletal: {
      fractures: null,
      sprains: null,
      muscle_injuries: null,
      pain_locations: [],
      other_pain_location: '',
      previous_play_restriction: null,
    },
    nervous: {
      concussion_or_head_injury: null,
      seizures_or_loss_of_consciousness: null,
    },
    lifestyle: {
      fatigue_or_weight_loss: null,
      average_sleep_hours: 8,
      nutrition_quality: null,
    },
  };
}

function asBoolOrNull(val: unknown): boolean | null {
  if (val === true) return true;
  if (val === false) return false;
  return null;
}

function asCleanString(val: unknown): string {
  return typeof val === 'string' ? val : '';
}

function asSleepHours(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return null;
}

function asNutritionQuality(
  val: unknown,
  legacyBalancedNutrition: unknown,
): NutritionQuality | null {
  if (val === 'YES' || val === 'NO' || val === 'SOMETIMES') {
    return val;
  }
  if (legacyBalancedNutrition === true) return 'YES';
  if (legacyBalancedNutrition === false) return 'NO';
  return null;
}

export function normalizeQuestionnaireAnswers(raw: unknown): QuestionnaireAnswersV1 {
  const defaults = createDefaultQuestionnaireAnswers();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const mh = (obj.medical_history as Record<string, unknown>) ?? {};
  const cv = (obj.cardiovascular as Record<string, unknown>) ?? {};
  const rp = (obj.respiratory as Record<string, unknown>) ?? {};
  const ms = (obj.musculoskeletal as Record<string, unknown>) ?? {};
  const nv = (obj.nervous as Record<string, unknown>) ?? {};
  const ls = (obj.lifestyle as Record<string, unknown>) ?? {};

  const painRaw = Array.isArray(ms.pain_locations) ? ms.pain_locations : [];
  const validPainSet = new Set<string>(PAIN_LOCATION_CODES);
  const painLocations = painRaw.filter(
    (item): item is PainLocationCode => typeof item === 'string' && validPainSet.has(item),
  );

  const legacyFractureOrTear = asBoolOrNull(ms.previous_fracture_or_tear);

  return {
    medical_history: {
      chronic_disease: asBoolOrNull(mh.chronic_disease),
      chronic_disease_details: asCleanString(mh.chronic_disease_details),
      previous_surgery: asBoolOrNull(mh.previous_surgery),
      previous_surgery_details: asCleanString(mh.previous_surgery_details),
      allergies: asBoolOrNull(mh.allergies),
      allergies_details: asCleanString(mh.allergies_details),
      regular_medications: asBoolOrNull(mh.regular_medications),
      regular_medications_details: asCleanString(mh.regular_medications_details),
    },
    cardiovascular: {
      chest_pain: asBoolOrNull(cv.chest_pain),
      exertional_dyspnea:
        asBoolOrNull(cv.exertional_dyspnea) ?? asBoolOrNull(rp.shortness_of_breath),
      fainting_dizziness: asBoolOrNull(cv.fainting_dizziness),
      palpitations: asBoolOrNull(cv.palpitations),
      heart_or_bp_diagnosis: asBoolOrNull(cv.heart_or_bp_diagnosis) ?? false,
      heart_or_bp_details: asCleanString(cv.heart_or_bp_details),
      family_sudden_death: asBoolOrNull(cv.family_sudden_death),
      family_sudden_death_details:
        asCleanString(cv.family_sudden_death_details) || asCleanString(cv.details),
    },
    respiratory: {
      asthma_or_chest_allergy:
        asBoolOrNull(rp.asthma_or_chest_allergy) ?? asBoolOrNull(rp.asthma_or_inhaler),
      wheezing_or_cough:
        asBoolOrNull(rp.wheezing_or_cough) ?? asBoolOrNull(rp.shortness_of_breath),
      respiratory_inhalers:
        asBoolOrNull(rp.respiratory_inhalers) ?? asBoolOrNull(rp.asthma_or_inhaler),
    },
    musculoskeletal: {
      fractures: asBoolOrNull(ms.fractures) ?? legacyFractureOrTear,
      sprains: asBoolOrNull(ms.sprains) ?? legacyFractureOrTear,
      muscle_injuries: asBoolOrNull(ms.muscle_injuries) ?? legacyFractureOrTear,
      pain_locations: painLocations,
      other_pain_location: asCleanString(ms.other_pain_location),
      previous_play_restriction:
        asBoolOrNull(ms.previous_play_restriction) ?? asBoolOrNull(ms.restricted_movement),
    },
    nervous: {
      concussion_or_head_injury: asBoolOrNull(nv.concussion_or_head_injury),
      seizures_or_loss_of_consciousness:
        asBoolOrNull(nv.seizures_or_loss_of_consciousness) ??
        asBoolOrNull(nv.seizures_or_numbness),
    },
    lifestyle: {
      fatigue_or_weight_loss:
        asBoolOrNull(ls.fatigue_or_weight_loss) ?? asBoolOrNull(nv.severe_migraines),
      average_sleep_hours: asSleepHours(ls.average_sleep_hours),
      nutrition_quality: asNutritionQuality(ls.nutrition_quality, ls.balanced_nutrition),
    },
  };
}

export function countPositiveQuestionnaireFindings(answers: QuestionnaireAnswersV1): number {
  let count = 0;
  const mh = answers.medical_history;
  if (mh.chronic_disease) count += 1;
  if (mh.previous_surgery) count += 1;
  if (mh.allergies) count += 1;
  if (mh.regular_medications) count += 1;

  const cv = answers.cardiovascular;
  if (cv.chest_pain) count += 1;
  if (cv.exertional_dyspnea) count += 1;
  if (cv.fainting_dizziness) count += 1;
  if (cv.palpitations) count += 1;
  if (cv.heart_or_bp_diagnosis) count += 1;
  if (cv.family_sudden_death) count += 1;

  const rp = answers.respiratory;
  if (rp.asthma_or_chest_allergy) count += 1;
  if (rp.wheezing_or_cough) count += 1;
  if (rp.respiratory_inhalers) count += 1;

  const ms = answers.musculoskeletal;
  if (ms.fractures) count += 1;
  if (ms.sprains) count += 1;
  if (ms.muscle_injuries) count += 1;
  if (ms.pain_locations.length > 0) count += 1;
  if (ms.previous_play_restriction) count += 1;

  const nv = answers.nervous;
  if (nv.concussion_or_head_injury) count += 1;
  if (nv.seizures_or_loss_of_consciousness) count += 1;

  const ls = answers.lifestyle;
  if (ls.fatigue_or_weight_loss) count += 1;
  if (ls.nutrition_quality === 'NO') count += 1;

  return count;
}

export function validateQuestionnaireAnswers(
  answers: QuestionnaireAnswersV1,
  options: {
    requireConsents: boolean;
    isUnder18: boolean;
    accuracyDeclaration: boolean;
    medicalDataConsent: boolean;
    guardianConsent: boolean;
  },
  t: Pick<Translations, 'questionnaire'>,
): string | null {
  const { medical_history, cardiovascular, respiratory, musculoskeletal, nervous, lifestyle } =
    answers;

  const yesNoValues = [
    medical_history.chronic_disease,
    medical_history.previous_surgery,
    medical_history.allergies,
    medical_history.regular_medications,
    cardiovascular.chest_pain,
    cardiovascular.exertional_dyspnea,
    cardiovascular.fainting_dizziness,
    cardiovascular.palpitations,
    cardiovascular.heart_or_bp_diagnosis,
    cardiovascular.family_sudden_death,
    respiratory.asthma_or_chest_allergy,
    respiratory.wheezing_or_cough,
    respiratory.respiratory_inhalers,
    musculoskeletal.fractures,
    musculoskeletal.sprains,
    musculoskeletal.muscle_injuries,
    musculoskeletal.previous_play_restriction,
    nervous.concussion_or_head_injury,
    nervous.seizures_or_loss_of_consciousness,
    lifestyle.fatigue_or_weight_loss,
  ];

  if (yesNoValues.some((v) => v === null) || lifestyle.nutrition_quality === null) {
    return t.questionnaire.validation.answerAllYesNo;
  }

  if (
    (medical_history.chronic_disease && !medical_history.chronic_disease_details.trim()) ||
    (medical_history.previous_surgery && !medical_history.previous_surgery_details.trim()) ||
    (medical_history.allergies && !medical_history.allergies_details.trim()) ||
    (medical_history.regular_medications && !medical_history.regular_medications_details.trim()) ||
    (cardiovascular.heart_or_bp_diagnosis && !cardiovascular.heart_or_bp_details.trim()) ||
    (cardiovascular.family_sudden_death && !cardiovascular.family_sudden_death_details.trim())
  ) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  if (
    musculoskeletal.pain_locations.includes('OTHER') &&
    !musculoskeletal.other_pain_location.trim()
  ) {
    return t.questionnaire.validation.otherPainRequired;
  }

  if (
    lifestyle.average_sleep_hours === null ||
    !Number.isFinite(lifestyle.average_sleep_hours) ||
    lifestyle.average_sleep_hours < 1 ||
    lifestyle.average_sleep_hours > 24
  ) {
    return t.questionnaire.validation.sleepHoursRequired;
  }

  if (options.requireConsents) {
    if (!options.accuracyDeclaration) {
      return t.questionnaire.validation.accuracyRequired;
    }
    if (!options.medicalDataConsent) {
      return t.questionnaire.validation.medicalConsentRequired;
    }
    if (options.isUnder18 && !options.guardianConsent) {
      return t.questionnaire.validation.guardianConsentRequired;
    }
  }

  return null;
}
