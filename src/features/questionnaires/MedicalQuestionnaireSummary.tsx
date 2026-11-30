import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  countPositiveQuestionnaireFindings,
  normalizeQuestionnaireAnswers,
} from '@/features/questionnaires/questionnaireSchema';
import { useI18n } from '@/i18n/I18nContext';
import type { QuestionnaireAnswersV1 } from '@/types/domain';

interface MedicalQuestionnaireSummaryProps {
  rawAnswers: unknown;
  questionnaireVersion?: string;
  submittedAt?: string;
  accuracyDeclaration?: boolean;
  medicalDataConsent?: boolean;
  guardianConsent?: boolean;
  isUnder18?: boolean;
}

function AnswerRow({
  label,
  value,
  details,
  yesLabel,
  noLabel,
  unspecifiedLabel,
}: {
  label: string;
  value: boolean | null;
  details?: string;
  yesLabel: string;
  noLabel: string;
  unspecifiedLabel: string;
}) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-700">{label}</span>
        {value === true ? (
          <Badge variant="danger">{yesLabel}</Badge>
        ) : value === false ? (
          <Badge variant="success">{noLabel}</Badge>
        ) : (
          <Badge variant="neutral">{unspecifiedLabel}</Badge>
        )}
      </div>
      {details && details.trim().length > 0 && (
        <p className="mt-1.5 rounded bg-white px-2.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/70">
          {details}
        </p>
      )}
    </div>
  );
}

export function MedicalQuestionnaireSummary({
  rawAnswers,
  questionnaireVersion,
  submittedAt,
  accuracyDeclaration,
  medicalDataConsent,
  guardianConsent,
  isUnder18,
}: MedicalQuestionnaireSummaryProps) {
  const { t, formatDate } = useI18n();
  const q = t.questionnaire;
  const answers: QuestionnaireAnswersV1 = normalizeQuestionnaireAnswers(rawAnswers);
  const findingsCount = countPositiveQuestionnaireFindings(answers);

  const { medical_history, cardiovascular, respiratory, musculoskeletal, nervous, lifestyle } =
    answers;

  return (
    <div className="space-y-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
          findingsCount > 0
            ? 'border-amber-200 bg-amber-50/70 text-amber-900'
            : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
        }`}
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          {findingsCount > 0 ? (
            <AlertCircle className="h-4.5 w-4.5 text-amber-700" />
          ) : (
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-700" />
          )}
          <span>
            {findingsCount > 0
              ? `${q.positiveFindings}: ${findingsCount}`
              : q.noPositiveFindings}
          </span>
        </div>
        {(questionnaireVersion || submittedAt) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {questionnaireVersion && (
              <Badge variant="medical">{questionnaireVersion.toUpperCase()}</Badge>
            )}
            {submittedAt && <span>{formatDate(submittedAt)}</span>}
          </div>
        )}
      </div>

      {/* 1. Medical History */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-medical-700">
          {q.sections.medicalHistory.title}
        </h4>
        <div className="space-y-2">
          <AnswerRow
            label={q.sections.medicalHistory.chronicDisease}
            value={medical_history.chronic_disease}
            details={medical_history.chronic_disease_details}
            yesLabel={q.yes}
            noLabel={q.no}
            unspecifiedLabel={q.unspecified}
          />
          <AnswerRow
            label={q.sections.medicalHistory.previousSurgery}
            value={medical_history.previous_surgery}
            details={medical_history.previous_surgery_details}
            yesLabel={q.yes}
            noLabel={q.no}
            unspecifiedLabel={q.unspecified}
          />
          <AnswerRow
            label={q.sections.medicalHistory.regularMedications}
            value={medical_history.regular_medications}
            details={medical_history.regular_medications_details}
            yesLabel={q.yes}
            noLabel={q.no}
            unspecifiedLabel={q.unspecified}
          />
          <AnswerRow
            label={q.sections.medicalHistory.allergies}
            value={medical_history.allergies}
            details={medical_history.allergies_details}
            yesLabel={q.yes}
            noLabel={q.no}
            unspecifiedLabel={q.unspecified}
          />
        </div>
      </div>

      {/* 2. Cardiovascular & 3. Respiratory */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.cardiovascular.title}
          </h4>
          <div className="space-y-2">
            <AnswerRow
              label={q.sections.cardiovascular.chestPain}
              value={cardiovascular.chest_pain}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.cardiovascular.faintingDizziness}
              value={cardiovascular.fainting_dizziness}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.cardiovascular.palpitations}
              value={cardiovascular.palpitations}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.cardiovascular.familySuddenDeath}
              value={cardiovascular.family_sudden_death}
              details={cardiovascular.details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.respiratory.title}
          </h4>
          <div className="space-y-2">
            <AnswerRow
              label={q.sections.respiratory.shortnessOfBreath}
              value={respiratory.shortness_of_breath}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.respiratory.asthmaOrInhaler}
              value={respiratory.asthma_or_inhaler}
              details={respiratory.details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
          </div>

          <h4 className="mb-3 mt-5 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.nervous.title}
          </h4>
          <div className="space-y-2">
            <AnswerRow
              label={q.sections.nervous.concussionOrHeadInjury}
              value={nervous.concussion_or_head_injury}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.nervous.seizuresOrNumbness}
              value={nervous.seizures_or_numbness}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.nervous.severeMigraines}
              value={nervous.severe_migraines}
              details={nervous.details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
          </div>
        </div>
      </div>

      {/* 4. Musculoskeletal & 6. Lifestyle */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.musculoskeletal.title}
          </h4>
          <div className="space-y-2">
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
              <p className="text-xs font-medium text-slate-700">
                {q.sections.musculoskeletal.painLocationsQuestion}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {musculoskeletal.pain_locations.length === 0 ? (
                  <Badge variant="success">{q.no}</Badge>
                ) : (
                  musculoskeletal.pain_locations.map((loc) => (
                    <Badge key={loc} variant="medical">
                      {q.sections.musculoskeletal.locations[loc]}
                      {loc === 'OTHER' && musculoskeletal.other_pain_location
                        ? `: ${musculoskeletal.other_pain_location}`
                        : ''}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <AnswerRow
              label={q.sections.musculoskeletal.previousFractureOrTear}
              value={musculoskeletal.previous_fracture_or_tear}
              details={musculoskeletal.previous_fracture_or_tear_details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.musculoskeletal.restrictedMovement}
              value={musculoskeletal.restricted_movement}
              details={musculoskeletal.details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.lifestyle.title}
          </h4>
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs">
              <span className="font-medium text-slate-700">
                {q.sections.lifestyle.sleepHoursLabel}
              </span>
              <Badge variant="medical">
                {lifestyle.average_sleep_hours !== null
                  ? `${lifestyle.average_sleep_hours}`
                  : q.unspecified}
              </Badge>
            </div>
            <AnswerRow
              label={q.sections.lifestyle.balancedNutrition}
              value={lifestyle.balanced_nutrition}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.lifestyle.supplementsUsed}
              value={lifestyle.supplements_used}
              details={lifestyle.supplements_details}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
            <AnswerRow
              label={q.sections.lifestyle.smoking}
              value={lifestyle.smoking}
              yesLabel={q.yes}
              noLabel={q.no}
              unspecifiedLabel={q.unspecified}
            />
          </div>
        </div>
      </div>

      {/* Consents snapshot if supplied */}
      {(accuracyDeclaration !== undefined || medicalDataConsent !== undefined) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-medical-700">
            {q.sections.consents.title}
          </h4>
          <div className="flex flex-wrap gap-2">
            {accuracyDeclaration !== undefined && (
              <Badge variant={accuracyDeclaration ? 'success' : 'danger'}>
                {accuracyDeclaration ? q.yes : q.no} — {q.sections.consents.accuracyDeclaration.slice(0, 48)}...
              </Badge>
            )}
            {medicalDataConsent !== undefined && (
              <Badge variant={medicalDataConsent ? 'success' : 'danger'}>
                {medicalDataConsent ? q.yes : q.no} — {q.sections.consents.medicalDataConsent.slice(0, 48)}...
              </Badge>
            )}
            {(isUnder18 || guardianConsent) && guardianConsent !== undefined && (
              <Badge variant={guardianConsent ? 'success' : 'danger'}>
                {guardianConsent ? q.yes : q.no} — {q.sections.consents.guardianConsent.slice(0, 48)}...
              </Badge>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
