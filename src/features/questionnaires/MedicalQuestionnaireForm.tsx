import { Activity, Bone, Brain, HeartPulse, ShieldCheck, Stethoscope, Wind } from 'lucide-react';
import { InputField, TextareaField } from '@/components/ui/Input';
import { PAIN_LOCATION_CODES } from '@/features/questionnaires/questionnaireSchema';
import { useI18n } from '@/i18n/I18nContext';
import type { PainLocationCode, QuestionnaireAnswersV1 } from '@/types/domain';

interface MedicalQuestionnaireFormProps {
  answers: QuestionnaireAnswersV1;
  onChange: (next: QuestionnaireAnswersV1) => void;
  showConsents?: boolean;
  isUnder18?: boolean;
  accuracyDeclaration?: boolean;
  medicalDataConsent?: boolean;
  guardianConsent?: boolean;
  onAccuracyChange?: (checked: boolean) => void;
  onMedicalConsentChange?: (checked: boolean) => void;
  onGuardianConsentChange?: (checked: boolean) => void;
  disabled?: boolean;
}

interface YesNoRowProps {
  id: string;
  label: string;
  value: boolean | null;
  onSelect: (val: boolean) => void;
  yesLabel: string;
  noLabel: string;
  disabled?: boolean;
}

function YesNoQuestionRow({
  id,
  label,
  value,
  onSelect,
  yesLabel,
  noLabel,
  disabled,
}: YesNoRowProps) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center">
      <label htmlFor={`${id}-yes`} className="text-sm font-medium leading-relaxed text-slate-800">
        {label}
      </label>
      <div className="flex shrink-0 items-center gap-2" role="group" aria-label={label}>
        <button
          id={`${id}-yes`}
          type="button"
          disabled={disabled}
          aria-pressed={value === true}
          onClick={() => onSelect(true)}
          className={`min-w-[68px] rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
            value === true
              ? 'border-amber-500 bg-amber-50 text-amber-800 ring-1 ring-amber-400'
              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {yesLabel}
        </button>
        <button
          id={`${id}-no`}
          type="button"
          disabled={disabled}
          aria-pressed={value === false}
          onClick={() => onSelect(false)}
          className={`min-w-[68px] rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
            value === false
              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-400'
              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {noLabel}
        </button>
      </div>
    </div>
  );
}

export function MedicalQuestionnaireForm({
  answers,
  onChange,
  showConsents = true,
  isUnder18 = false,
  accuracyDeclaration = false,
  medicalDataConsent = false,
  guardianConsent = false,
  onAccuracyChange,
  onMedicalConsentChange,
  onGuardianConsentChange,
  disabled = false,
}: MedicalQuestionnaireFormProps) {
  const { t } = useI18n();
  const q = t.questionnaire;

  const { medical_history, cardiovascular, respiratory, musculoskeletal, nervous, lifestyle } =
    answers;

  const anyCardioYes =
    Boolean(cardiovascular.chest_pain) ||
    Boolean(cardiovascular.fainting_dizziness) ||
    Boolean(cardiovascular.palpitations) ||
    Boolean(cardiovascular.family_sudden_death);

  const anyRespYes =
    Boolean(respiratory.shortness_of_breath) || Boolean(respiratory.asthma_or_inhaler);

  const anyNervousYes =
    Boolean(nervous.concussion_or_head_injury) ||
    Boolean(nervous.seizures_or_numbness) ||
    Boolean(nervous.severe_migraines);

  const togglePainLocation = (loc: PainLocationCode) => {
    const exists = musculoskeletal.pain_locations.includes(loc);
    const nextLocations = exists
      ? musculoskeletal.pain_locations.filter((item) => item !== loc)
      : [...musculoskeletal.pain_locations, loc];
    onChange({
      ...answers,
      musculoskeletal: {
        ...musculoskeletal,
        pain_locations: nextLocations,
        other_pain_location: nextLocations.includes('OTHER')
          ? musculoskeletal.other_pain_location
          : '',
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Section 1: Medical History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Stethoscope className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.medicalHistory.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.medicalHistory.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <YesNoQuestionRow
            id="mh-chronic"
            label={q.sections.medicalHistory.chronicDisease}
            value={medical_history.chronic_disease}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                medical_history: {
                  ...medical_history,
                  chronic_disease: val,
                  chronic_disease_details: val ? medical_history.chronic_disease_details : '',
                },
              })
            }
          />
          {medical_history.chronic_disease === true && (
            <TextareaField
              id="mh-chronic-details"
              label={q.detailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={medical_history.chronic_disease_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  medical_history: {
                    ...medical_history,
                    chronic_disease_details: e.target.value,
                  },
                })
              }
            />
          )}

          <YesNoQuestionRow
            id="mh-surgery"
            label={q.sections.medicalHistory.previousSurgery}
            value={medical_history.previous_surgery}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                medical_history: {
                  ...medical_history,
                  previous_surgery: val,
                  previous_surgery_details: val ? medical_history.previous_surgery_details : '',
                },
              })
            }
          />
          {medical_history.previous_surgery === true && (
            <TextareaField
              id="mh-surgery-details"
              label={q.detailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={medical_history.previous_surgery_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  medical_history: {
                    ...medical_history,
                    previous_surgery_details: e.target.value,
                  },
                })
              }
            />
          )}

          <YesNoQuestionRow
            id="mh-meds"
            label={q.sections.medicalHistory.regularMedications}
            value={medical_history.regular_medications}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                medical_history: {
                  ...medical_history,
                  regular_medications: val,
                  regular_medications_details: val
                    ? medical_history.regular_medications_details
                    : '',
                },
              })
            }
          />
          {medical_history.regular_medications === true && (
            <TextareaField
              id="mh-meds-details"
              label={q.detailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={medical_history.regular_medications_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  medical_history: {
                    ...medical_history,
                    regular_medications_details: e.target.value,
                  },
                })
              }
            />
          )}

          <YesNoQuestionRow
            id="mh-allergies"
            label={q.sections.medicalHistory.allergies}
            value={medical_history.allergies}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                medical_history: {
                  ...medical_history,
                  allergies: val,
                  allergies_details: val ? medical_history.allergies_details : '',
                },
              })
            }
          />
          {medical_history.allergies === true && (
            <TextareaField
              id="mh-allergies-details"
              label={q.detailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={medical_history.allergies_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  medical_history: {
                    ...medical_history,
                    allergies_details: e.target.value,
                  },
                })
              }
            />
          )}
        </div>
      </section>

      {/* Section 2: Cardiovascular */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <HeartPulse className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.cardiovascular.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.cardiovascular.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <YesNoQuestionRow
            id="cv-chest"
            label={q.sections.cardiovascular.chestPain}
            value={cardiovascular.chest_pain}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                cardiovascular: { ...cardiovascular, chest_pain: val },
              })
            }
          />
          <YesNoQuestionRow
            id="cv-fainting"
            label={q.sections.cardiovascular.faintingDizziness}
            value={cardiovascular.fainting_dizziness}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                cardiovascular: { ...cardiovascular, fainting_dizziness: val },
              })
            }
          />
          <YesNoQuestionRow
            id="cv-palpitations"
            label={q.sections.cardiovascular.palpitations}
            value={cardiovascular.palpitations}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                cardiovascular: { ...cardiovascular, palpitations: val },
              })
            }
          />
          <YesNoQuestionRow
            id="cv-family"
            label={q.sections.cardiovascular.familySuddenDeath}
            value={cardiovascular.family_sudden_death}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                cardiovascular: { ...cardiovascular, family_sudden_death: val },
              })
            }
          />
          {anyCardioYes && (
            <TextareaField
              id="cv-details"
              label={q.sections.cardiovascular.additionalDetails}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={cardiovascular.details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  cardiovascular: { ...cardiovascular, details: e.target.value },
                })
              }
            />
          )}
        </div>
      </section>

      {/* Section 3: Respiratory */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Wind className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.respiratory.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.respiratory.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <YesNoQuestionRow
            id="resp-sob"
            label={q.sections.respiratory.shortnessOfBreath}
            value={respiratory.shortness_of_breath}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                respiratory: { ...respiratory, shortness_of_breath: val },
              })
            }
          />
          <YesNoQuestionRow
            id="resp-asthma"
            label={q.sections.respiratory.asthmaOrInhaler}
            value={respiratory.asthma_or_inhaler}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                respiratory: { ...respiratory, asthma_or_inhaler: val },
              })
            }
          />
          {anyRespYes && (
            <TextareaField
              id="resp-details"
              label={q.sections.respiratory.additionalDetails}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={respiratory.details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  respiratory: { ...respiratory, details: e.target.value },
                })
              }
            />
          )}
        </div>
      </section>

      {/* Section 4: Musculoskeletal */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Bone className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.musculoskeletal.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.musculoskeletal.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
            <p className="mb-2.5 text-sm font-medium text-slate-800">
              {q.sections.musculoskeletal.painLocationsQuestion}
            </p>
            <div className="flex flex-wrap gap-2">
              {PAIN_LOCATION_CODES.map((loc) => {
                const selected = musculoskeletal.pain_locations.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => togglePainLocation(loc)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-medical-500 bg-medical-600 text-white shadow-xs'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {q.sections.musculoskeletal.locations[loc]}
                  </button>
                );
              })}
            </div>
            {musculoskeletal.pain_locations.includes('OTHER') && (
              <div className="mt-3">
                <InputField
                  id="ms-other-pain"
                  label={q.sections.musculoskeletal.otherPainLabel}
                  requiredLabel={t.common.requiredField}
                  placeholder={q.sections.musculoskeletal.otherPainPlaceholder}
                  disabled={disabled}
                  value={musculoskeletal.other_pain_location}
                  onChange={(e) =>
                    onChange({
                      ...answers,
                      musculoskeletal: {
                        ...musculoskeletal,
                        other_pain_location: e.target.value,
                      },
                    })
                  }
                />
              </div>
            )}
          </div>

          <YesNoQuestionRow
            id="ms-fracture"
            label={q.sections.musculoskeletal.previousFractureOrTear}
            value={musculoskeletal.previous_fracture_or_tear}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                musculoskeletal: {
                  ...musculoskeletal,
                  previous_fracture_or_tear: val,
                  previous_fracture_or_tear_details: val
                    ? musculoskeletal.previous_fracture_or_tear_details
                    : '',
                },
              })
            }
          />
          {musculoskeletal.previous_fracture_or_tear === true && (
            <TextareaField
              id="ms-fracture-details"
              label={q.detailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={musculoskeletal.previous_fracture_or_tear_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  musculoskeletal: {
                    ...musculoskeletal,
                    previous_fracture_or_tear_details: e.target.value,
                  },
                })
              }
            />
          )}

          <YesNoQuestionRow
            id="ms-restricted"
            label={q.sections.musculoskeletal.restrictedMovement}
            value={musculoskeletal.restricted_movement}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                musculoskeletal: {
                  ...musculoskeletal,
                  restricted_movement: val,
                  details: val ? musculoskeletal.details : '',
                },
              })
            }
          />
          {musculoskeletal.restricted_movement === true && (
            <TextareaField
              id="ms-restricted-details"
              label={q.sections.musculoskeletal.additionalDetails}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={musculoskeletal.details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  musculoskeletal: {
                    ...musculoskeletal,
                    details: e.target.value,
                  },
                })
              }
            />
          )}
        </div>
      </section>

      {/* Section 5: Nervous System */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Brain className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.nervous.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.nervous.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <YesNoQuestionRow
            id="nv-concussion"
            label={q.sections.nervous.concussionOrHeadInjury}
            value={nervous.concussion_or_head_injury}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                nervous: { ...nervous, concussion_or_head_injury: val },
              })
            }
          />
          <YesNoQuestionRow
            id="nv-seizures"
            label={q.sections.nervous.seizuresOrNumbness}
            value={nervous.seizures_or_numbness}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                nervous: { ...nervous, seizures_or_numbness: val },
              })
            }
          />
          <YesNoQuestionRow
            id="nv-migraines"
            label={q.sections.nervous.severeMigraines}
            value={nervous.severe_migraines}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                nervous: { ...nervous, severe_migraines: val },
              })
            }
          />
          {anyNervousYes && (
            <TextareaField
              id="nv-details"
              label={q.sections.nervous.additionalDetails}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              rows={2}
              disabled={disabled}
              value={nervous.details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  nervous: { ...nervous, details: e.target.value },
                })
              }
            />
          )}
        </div>
      </section>

      {/* Section 6: Nutrition & Lifestyle */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-medical-100 bg-medical-50/60 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-600 text-white">
            <Activity className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{q.sections.lifestyle.title}</h3>
            <p className="text-xs text-slate-500">{q.sections.lifestyle.subtitle}</p>
          </div>
        </div>
        <div className="space-y-3 p-4">
          <div className="max-w-xs">
            <InputField
              id="ls-sleep"
              type="number"
              min={1}
              max={24}
              step="0.5"
              label={q.sections.lifestyle.sleepHoursLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.sections.lifestyle.sleepHoursPlaceholder}
              disabled={disabled}
              value={lifestyle.average_sleep_hours ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({
                  ...answers,
                  lifestyle: {
                    ...lifestyle,
                    average_sleep_hours: raw === '' ? null : Number(raw),
                  },
                });
              }}
            />
          </div>

          <YesNoQuestionRow
            id="ls-nutrition"
            label={q.sections.lifestyle.balancedNutrition}
            value={lifestyle.balanced_nutrition}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                lifestyle: { ...lifestyle, balanced_nutrition: val },
              })
            }
          />

          <YesNoQuestionRow
            id="ls-supplements"
            label={q.sections.lifestyle.supplementsUsed}
            value={lifestyle.supplements_used}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                lifestyle: {
                  ...lifestyle,
                  supplements_used: val,
                  supplements_details: val ? lifestyle.supplements_details : '',
                },
              })
            }
          />
          {lifestyle.supplements_used === true && (
            <InputField
              id="ls-supplements-details"
              label={q.sections.lifestyle.supplementsDetailsLabel}
              requiredLabel={t.common.requiredField}
              placeholder={q.detailsPlaceholder}
              disabled={disabled}
              value={lifestyle.supplements_details}
              onChange={(e) =>
                onChange({
                  ...answers,
                  lifestyle: {
                    ...lifestyle,
                    supplements_details: e.target.value,
                  },
                })
              }
            />
          )}

          <YesNoQuestionRow
            id="ls-smoking"
            label={q.sections.lifestyle.smoking}
            value={lifestyle.smoking}
            yesLabel={q.yes}
            noLabel={q.no}
            disabled={disabled}
            onSelect={(val) =>
              onChange({
                ...answers,
                lifestyle: { ...lifestyle, smoking: val },
              })
            }
          />
        </div>
      </section>

      {/* Section 7: Declarations & Consents */}
      {showConsents && (
        <section className="overflow-hidden rounded-xl border border-medical-200 bg-medical-50/40">
          <div className="flex items-center gap-3 border-b border-medical-200 bg-medical-50 px-4 py-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-medical-700 text-white">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{q.sections.consents.title}</h3>
              <p className="text-xs text-slate-500">{q.versionLabel}</p>
            </div>
          </div>

          <div className="space-y-3 p-4">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:bg-slate-50/70">
              <input
                type="checkbox"
                checked={accuracyDeclaration}
                disabled={disabled}
                onChange={(e) => onAccuracyChange?.(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-medical-600 focus:ring-medical-500"
              />
              <span className="text-sm leading-relaxed text-slate-800">
                {q.sections.consents.accuracyDeclaration}
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:bg-slate-50/70">
              <input
                type="checkbox"
                checked={medicalDataConsent}
                disabled={disabled}
                onChange={(e) => onMedicalConsentChange?.(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-medical-600 focus:ring-medical-500"
              />
              <span className="text-sm leading-relaxed text-slate-800">
                {q.sections.consents.medicalDataConsent}
              </span>
            </label>

            {isUnder18 && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
                <input
                  type="checkbox"
                  checked={guardianConsent}
                  disabled={disabled}
                  onChange={(e) => onGuardianConsentChange?.(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-500"
                />
                <span className="text-sm font-semibold leading-relaxed text-amber-950">
                  {q.sections.consents.guardianConsent}
                </span>
              </label>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
