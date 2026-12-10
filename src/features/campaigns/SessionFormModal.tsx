import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import {
  computeSlotPreview,
  MAX_SLOT_CAPACITY,
  normalizeTimeInput,
  PRESET_SLOT_DURATIONS,
} from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { CampaignDetails, SessionWithDetails } from '@/types/domain';
import {
  createCampaignSession,
  generateSessionSlots,
  updateCampaignSession,
} from './campaignsService';
import { SlotPreviewPanel } from './SlotPreviewPanel';

interface SessionFormModalProps {
  open: boolean;
  campaign: CampaignDetails;
  session: SessionWithDetails | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function SessionFormModal({
  open,
  campaign,
  session,
  onClose,
  onSaved,
}: SessionFormModalProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(session);

  const selectableSports = useMemo(
    () =>
      campaign.clubSports.filter(
        (sport) => sport.status === 'ACTIVE' || sport.id === session?.sport_id,
      ),
    [campaign.clubSports, session?.sport_id],
  );

  const [sportId, setSportId] = useState('');
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('19:00');
  const [durationMode, setDurationMode] = useState<string>('30');
  const [customDuration, setCustomDuration] = useState('30');
  const [maxCapacity, setMaxCapacity] = useState('40');
  const [generateOnCreate, setGenerateOnCreate] = useState(true);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const initialDuration = session?.slot_duration_minutes ?? 30;
    const isPreset = PRESET_SLOT_DURATIONS.includes(
      initialDuration as (typeof PRESET_SLOT_DURATIONS)[number],
    );

    setSportId(session?.sport_id ?? selectableSports[0]?.id ?? '');
    setSessionDate(session?.session_date ?? campaign.start_date);
    setStartTime(session ? normalizeTimeInput(session.start_time) : '16:00');
    setEndTime(session ? normalizeTimeInput(session.end_time) : '19:00');
    setDurationMode(isPreset ? String(initialDuration) : 'custom');
    setCustomDuration(String(initialDuration));
    setMaxCapacity(String(session?.max_capacity ?? MAX_SLOT_CAPACITY));
    setGenerateOnCreate(!session);
    setErrors({});
    setFormError(null);
  }, [campaign.start_date, open, selectableSports, session]);

  const effectiveDuration =
    durationMode === 'custom' ? Number(customDuration) : Number(durationMode);
  const numericCapacity = Number(maxCapacity);

  const preview = useMemo(
    () => computeSlotPreview(startTime, endTime, effectiveDuration, numericCapacity),
    [effectiveDuration, endTime, numericCapacity, startTime],
  );

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (!sportId) {
      nextErrors.sportId = t.campaigns.sessions.validation.sportRequired;
    }
    if (!sessionDate) {
      nextErrors.sessionDate = t.campaigns.sessions.validation.dateRequired;
    } else if (sessionDate < campaign.start_date || sessionDate > campaign.end_date) {
      nextErrors.sessionDate = t.campaigns.sessions.validation.dateOutOfRange;
    }

    if (preview.errorType === 'invalid_time_range') {
      nextErrors.endTime = t.campaigns.sessions.validation.timeInvalid;
    } else if (preview.errorType === 'invalid_duration') {
      nextErrors.duration = t.campaigns.sessions.validation.durationInvalid;
    } else if (preview.errorType === 'invalid_capacity') {
      nextErrors.maxCapacity = t.campaigns.sessions.validation.capacityInvalid;
    } else if (preview.errorType === 'too_short') {
      nextErrors.duration = t.campaigns.sessions.validation.tooShort;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      if (session) {
        await updateCampaignSession(session.id, {
          sport_id: sportId,
          session_date: sessionDate,
          start_time: startTime,
          end_time: endTime,
          slot_duration_minutes: effectiveDuration,
          max_capacity: numericCapacity,
        });
        showToast('success', t.campaigns.messages.sessionUpdated);
      } else {
        const created = await createCampaignSession({
          campaign_id: campaign.id,
          sport_id: sportId,
          session_date: sessionDate,
          start_time: startTime,
          end_time: endTime,
          slot_duration_minutes: effectiveDuration,
          max_capacity: numericCapacity,
        });
        showToast('success', t.campaigns.messages.sessionCreated);

        if (generateOnCreate && preview.slots.length > 0) {
          const genResult = await generateSessionSlots(
            created.id,
            effectiveDuration,
            numericCapacity,
          );
          const msg =
            genResult.remaining_minutes > 0
              ? t.campaigns.slots.generatedWithRemainder
                  .replace('{created}', String(genResult.created_count))
                  .replace('{skipped}', String(genResult.skipped_count))
                  .replace('{remaining}', String(genResult.remaining_minutes))
              : t.campaigns.slots.generatedSuccess
                  .replace('{created}', String(genResult.created_count))
                  .replace('{skipped}', String(genResult.skipped_count));
          showToast('success', msg);
        }
      }

      await onSaved();
      onClose();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={isEditing ? t.campaigns.sessions.editSession : t.campaigns.sessions.addSession}
      subtitle={`${campaign.campaign_name} (${formatDateOnly(campaign.start_date)} – ${formatDateOnly(campaign.end_date)})`}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="session-form"
            loading={saving}
            disabled={selectableSports.length === 0}
          >
            {isEditing ? t.common.save : t.common.create}
          </Button>
        </>
      }
    >
      <form id="session-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {selectableSports.length === 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-800">
            {t.campaigns.details.noClubSportsWarning}
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            id="session-sport"
            label={t.campaigns.sessions.sportLabel}
            requiredLabel={t.common.requiredField}
            value={sportId}
            onChange={(e) => setSportId(e.target.value)}
            error={errors.sportId}
            disabled={saving || selectableSports.length === 0}
          >
            <option value="">{t.campaigns.sessions.sportPlaceholder}</option>
            {selectableSports.map((sport) => (
              <option key={sport.id} value={sport.id}>
                {lang === 'ar'
                  ? `${sport.sport_name_ar} (${sport.sport_name_en})`
                  : `${sport.sport_name_en} (${sport.sport_name_ar})`}
              </option>
            ))}
          </SelectField>

          <InputField
            id="session-date"
            type="date"
            dir="ltr"
            min={campaign.start_date}
            max={campaign.end_date}
            label={t.campaigns.sessions.dateLabel}
            requiredLabel={t.common.requiredField}
            hint={t.campaigns.sessions.dateRangeHint
              .replace('{start}', formatDateOnly(campaign.start_date))
              .replace('{end}', formatDateOnly(campaign.end_date))}
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            error={errors.sessionDate}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="session-start-time"
            type="time"
            dir="ltr"
            label={t.campaigns.sessions.startTimeLabel}
            requiredLabel={t.common.requiredField}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            disabled={saving}
          />

          <InputField
            id="session-end-time"
            type="time"
            dir="ltr"
            label={t.campaigns.sessions.endTimeLabel}
            requiredLabel={t.common.requiredField}
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            error={errors.endTime}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField
            id="session-duration-preset"
            label={t.campaigns.sessions.durationPresetLabel}
            value={durationMode}
            onChange={(e) => setDurationMode(e.target.value)}
            error={durationMode !== 'custom' ? errors.duration : undefined}
            disabled={saving}
          >
            {PRESET_SLOT_DURATIONS.map((mins) => (
              <option key={mins} value={String(mins)}>
                {mins} {t.campaigns.sessions.minutesUnit}
              </option>
            ))}
            <option value="custom">{t.campaigns.sessions.customDurationOption}</option>
          </SelectField>

          {durationMode === 'custom' && (
            <InputField
              id="session-custom-duration"
              type="number"
              dir="ltr"
              min={5}
              max={240}
              label={t.campaigns.sessions.customDurationLabel}
              value={customDuration}
              onChange={(e) => setCustomDuration(e.target.value)}
              error={errors.duration}
              disabled={saving}
            />
          )}

          <InputField
            id="session-capacity"
            type="number"
            dir="ltr"
            min={1}
            max={MAX_SLOT_CAPACITY}
            label={t.campaigns.sessions.maxCapacityLabel}
            hint={t.campaigns.sessions.maxCapacityHint}
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(e.target.value)}
            error={errors.maxCapacity}
            disabled={saving}
          />
        </div>

        {!isEditing && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <input
              type="checkbox"
              checked={generateOnCreate}
              onChange={(e) => setGenerateOnCreate(e.target.checked)}
              className="h-4 w-4 accent-medical-600"
              disabled={saving}
            />
            <span className="text-sm font-semibold text-slate-700">
              {t.campaigns.sessions.generateOnCreateLabel}
            </span>
          </label>
        )}

        {(!isEditing && generateOnCreate) && <SlotPreviewPanel preview={preview} />}
      </form>
    </Modal>
  );
}
