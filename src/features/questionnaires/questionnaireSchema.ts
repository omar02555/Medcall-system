import type { Translations } from '@/i18n/en';
import type { PainLocationCode, QuestionnaireAnswersV1 } from '@/types/domain';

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
      regular_medications: null,
      regular_medications_details: '',
      allergies: null,
      allergies_details: '',
    },
    cardiovascular: {
      chest_pain: null,
      fainting_dizziness: null,
      palpitations: null,
      family_sudden_death: null,
      details: '',
    },
    respiratory: {
      shortness_of_breath: null,
      asthma_or_inhaler: null,
      details: '',
    },
    musculoskeletal: {
      pain_locations: [],
      other_pain_location: '',
      previous_fracture_or_tear: null,
      previous_fracture_or_tear_details: '',
      restricted_movement: null,
      details: '',
    },
    nervous: {
      concussion_or_head_injury: null,
      seizures_or_numbness: null,
      severe_migraines: null,
      details: '',
    },
    lifestyle: {
      average_sleep_hours: 8,
      balanced_nutrition: null,
      supplements_used: null,
      supplements_details: '',
      smoking: null,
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

  return {
    medical_history: {
      chronic_disease: asBoolOrNull(mh.chronic_disease),
      chronic_disease_details: asCleanString(mh.chronic_disease_details),
      previous_surgery: asBoolOrNull(mh.previous_surgery),
      previous_surgery_details: asCleanString(mh.previous_surgery_details),
      regular_medications: asBoolOrNull(mh.regular_medications),
      regular_medications_details: asCleanString(mh.regular_medications_details),
      allergies: asBoolOrNull(mh.allergies),
      allergies_details: asCleanString(mh.allergies_details),
    },
    cardiovascular: {
      chest_pain: asBoolOrNull(cv.chest_pain),
      fainting_dizziness: asBoolOrNull(cv.fainting_dizziness),
      palpitations: asBoolOrNull(cv.palpitations),
      family_sudden_death: asBoolOrNull(cv.family_sudden_death),
      details: asCleanString(cv.details),
    },
    respiratory: {
      shortness_of_breath: asBoolOrNull(rp.shortness_of_breath),
      asthma_or_inhaler: asBoolOrNull(rp.asthma_or_inhaler),
      details: asCleanString(rp.details),
    },
    musculoskeletal: {
      pain_locations: painLocations,
      other_pain_location: asCleanString(ms.other_pain_location),
      previous_fracture_or_tear: asBoolOrNull(ms.previous_fracture_or_tear),
      previous_fracture_or_tear_details: asCleanString(ms.previous_fracture_or_tear_details),
      restricted_movement: asBoolOrNull(ms.restricted_movement),
      details: asCleanString(ms.details),
    },
    nervous: {
      concussion_or_head_injury: asBoolOrNull(nv.concussion_or_head_injury),
      seizures_or_numbness: asBoolOrNull(nv.seizures_or_numbness),
      severe_migraines: asBoolOrNull(nv.severe_migraines),
      details: asCleanString(nv.details),
    },
    lifestyle: {
      average_sleep_hours: asSleepHours(ls.average_sleep_hours),
      balanced_nutrition: asBoolOrNull(ls.balanced_nutrition),
      supplements_used: asBoolOrNull(ls.supplements_used),
      supplements_details: asCleanString(ls.supplements_details),
      smoking: asBoolOrNull(ls.smoking),
    },
  };
}

export function countPositiveQuestionnaireFindings(answers: QuestionnaireAnswersV1): number {
  let count = 0;
  const mh = answers.medical_history;
  if (mh.chronic_disease) count += 1;
  if (mh.previous_surgery) count += 1;
  if (mh.regular_medications) count += 1;
  if (mh.allergies) count += 1;

  const cv = answers.cardiovascular;
  if (cv.chest_pain) count += 1;
  if (cv.fainting_dizziness) count += 1;
  if (cv.palpitations) count += 1;
  if (cv.family_sudden_death) count += 1;

  const rp = answers.respiratory;
  if (rp.shortness_of_breath) count += 1;
  if (rp.asthma_or_inhaler) count += 1;

  const ms = answers.musculoskeletal;
  if (ms.pain_locations.length > 0) count += 1;
  if (ms.previous_fracture_or_tear) count += 1;
  if (ms.restricted_movement) count += 1;

  const nv = answers.nervous;
  if (nv.concussion_or_head_injury) count += 1;
  if (nv.seizures_or_numbness) count += 1;
  if (nv.severe_migraines) count += 1;

  if (answers.lifestyle.smoking) count += 1;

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
    medical_history.regular_medications,
    medical_history.allergies,
    cardiovascular.chest_pain,
    cardiovascular.fainting_dizziness,
    cardiovascular.palpitations,
    cardiovascular.family_sudden_death,
    respiratory.shortness_of_breath,
    respiratory.asthma_or_inhaler,
    musculoskeletal.previous_fracture_or_tear,
    musculoskeletal.restricted_movement,
    nervous.concussion_or_head_injury,
    nervous.seizures_or_numbness,
    nervous.severe_migraines,
    lifestyle.balanced_nutrition,
    lifestyle.supplements_used,
    lifestyle.smoking,
  ];

  if (yesNoValues.some((v) => v === null)) {
    return t.questionnaire.validation.answerAllYesNo;
  }

  if (
    (medical_history.chronic_disease && !medical_history.chronic_disease_details.trim()) ||
    (medical_history.previous_surgery && !medical_history.previous_surgery_details.trim()) ||
    (medical_history.regular_medications && !medical_history.regular_medications_details.trim()) ||
    (medical_history.allergies && !medical_history.allergies_details.trim())
  ) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  const anyCardioYes =
    Boolean(cardiovascular.chest_pain) ||
    Boolean(cardiovascular.fainting_dizziness) ||
    Boolean(cardiovascular.palpitations) ||
    Boolean(cardiovascular.family_sudden_death);
  if (anyCardioYes && !cardiovascular.details.trim()) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  const anyRespYes =
    Boolean(respiratory.shortness_of_breath) || Boolean(respiratory.asthma_or_inhaler);
  if (anyRespYes && !respiratory.details.trim()) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  if (
    musculoskeletal.pain_locations.includes('OTHER') &&
    !musculoskeletal.other_pain_location.trim()
  ) {
    return t.questionnaire.validation.otherPainRequired;
  }

  if (
    (musculoskeletal.previous_fracture_or_tear &&
      !musculoskeletal.previous_fracture_or_tear_details.trim()) ||
    (musculoskeletal.restricted_movement && !musculoskeletal.details.trim())
  ) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  const anyNervousYes =
    Boolean(nervous.concussion_or_head_injury) ||
    Boolean(nervous.seizures_or_numbness) ||
    Boolean(nervous.severe_migraines);
  if (anyNervousYes && !nervous.details.trim()) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
  }

  if (
    lifestyle.average_sleep_hours === null ||
    !Number.isFinite(lifestyle.average_sleep_hours) ||
    lifestyle.average_sleep_hours < 1 ||
    lifestyle.average_sleep_hours > 24
  ) {
    return t.questionnaire.validation.sleepHoursRequired;
  }

  if (lifestyle.supplements_used && !lifestyle.supplements_details.trim()) {
    return t.questionnaire.validation.detailsRequiredWhenYes;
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
