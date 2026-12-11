import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import {
  computeSlotPreview,
  formatTimeDisplay,
  MAX_SLOT_CAPACITY,
  normalizeTimeInput,
  PRESET_SLOT_DURATIONS,
} from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import { generateSessionSlots } from './campaignsService';
import type { SessionGroup } from './sessionGroups';
import { SlotPreviewPanel } from './SlotPreviewPanel';

interface SlotGeneratorModalProps {
  sessionGroup: SessionGroup | null;
  onClose: () => void;
  onGenerated: () => Promise<void> | void;
}

export function SlotGeneratorModal({
  sessionGroup,
  onClose,
  onGenerated,
}: SlotGeneratorModalProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const { showToast } = useToast();

  const [durationMode, setDurationMode] = useState('30');
  const [customDuration, setCustomDuration] = useState('30');
  const [capacity, setCapacity] = useState('40');
  const [formError, setFormError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!sessionGroup) return;

    const initialDuration = sessionGroup.slot_duration_minutes;
    const isPreset = PRESET_SLOT_DURATIONS.includes(
      initialDuration as (typeof PRESET_SLOT_DURATIONS)[number],
    );
    setDurationMode(isPreset ? String(initialDuration) : 'custom');
    setCustomDuration(String(initialDuration));
    setCapacity(
      String(Math.min(sessionGroup.max_capacity || MAX_SLOT_CAPACITY, MAX_SLOT_CAPACITY)),
    );
    setFormError(null);
  }, [sessionGroup]);

  const effectiveDuration =
    durationMode === 'custom' ? Number(customDuration) : Number(durationMode);
  const numericCapacity = Number(capacity);

  const preview = useMemo(() => {
    if (!sessionGroup) {
      return computeSlotPreview('16:00', '16:00', 30, 40);
    }
    return computeSlotPreview(
      normalizeTimeInput(sessionGroup.start_time),
      normalizeTimeInput(sessionGroup.end_time),
      effectiveDuration,
      numericCapacity,
    );
  }, [effectiveDuration, numericCapacity, sessionGroup]);

  if (!sessionGroup) return null;

  const handleGenerate = async () => {
    setFormError(null);
    if (preview.errorType !== 'none') {
      setFormError(
        preview.errorType === 'invalid_capacity'
          ? t.campaigns.sessions.validation.capacityInvalid
          : preview.errorType === 'invalid_duration'
            ? t.campaigns.sessions.validation.durationInvalid
            : t.campaigns.sessions.validation.tooShort,
      );
      return;
    }

    setGenerating(true);
    try {
      let totalCreated = 0;
      let totalSkipped = 0;
      let lastRemaining = 0;

      const openMembers = sessionGroup.memberSessions.filter((s) => s.status === 'OPEN');
      for (const member of openMembers) {
        const result = await generateSessionSlots(
          member.id,
          effectiveDuration,
          numericCapacity,
        );
        totalCreated += result.created_count;
        totalSkipped += result.skipped_count;
        lastRemaining = result.remaining_minutes;
      }

      if (totalCreated === 0 && totalSkipped > 0) {
        showToast('info', t.campaigns.slots.allAlreadyExist);
      } else if (lastRemaining > 0) {
        showToast(
          'success',
          t.campaigns.slots.generatedWithRemainder
            .replace('{created}', String(totalCreated))
            .replace('{skipped}', String(totalSkipped))
            .replace('{remaining}', String(lastRemaining)),
        );
      } else {
        showToast(
          'success',
          t.campaigns.slots.generatedSuccess
            .replace('{created}', String(totalCreated))
            .replace('{skipped}', String(totalSkipped)),
        );
      }
      await onGenerated();
      onClose();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setGenerating(false);
    }
  };

  const sportsSummary = sessionGroup.sports
    .slice(0, 3)
    .map((sp) => (lang === 'ar' ? sp.sport_name_ar : sp.sport_name_en))
    .join(lang === 'ar' ? '، ' : ', ');
  const extraCount = Math.max(0, sessionGroup.sports.length - 3);
  const fullSportLabel =
    extraCount > 0
      ? `${sportsSummary} (+${extraCount})`
      : sportsSummary;

  return (
    <Modal
      open={Boolean(sessionGroup)}
      onClose={generating ? () => undefined : onClose}
      title={t.campaigns.slots.generatorModalTitle}
      subtitle={`${fullSportLabel} · ${formatDateOnly(sessionGroup.session_date)} (${formatTimeDisplay(sessionGroup.start_time, lang)} – ${formatTimeDisplay(sessionGroup.end_time, lang)})`}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={generating}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={handleGenerate}
            loading={generating}
            disabled={preview.errorType !== 'none'}
          >
            {t.campaigns.slots.generateButton}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-slate-500">
          {t.campaigns.slots.generatorModalSubtitle}
        </p>

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField
            id="gen-duration-preset"
            label={t.campaigns.sessions.durationPresetLabel}
            value={durationMode}
            onChange={(e) => setDurationMode(e.target.value)}
            disabled={generating}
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
              id="gen-custom-duration"
              type="number"
              dir="ltr"
              min={5}
              max={240}
              label={t.campaigns.sessions.customDurationLabel}
              value={customDuration}
              onChange={(e) => setCustomDuration(e.target.value)}
              disabled={generating}
            />
          )}

          <InputField
            id="gen-capacity"
            type="number"
            dir="ltr"
            min={1}
            max={MAX_SLOT_CAPACITY}
            label={t.campaigns.sessions.maxCapacityLabel}
            hint={t.campaigns.sessions.maxCapacityHint}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            disabled={generating}
          />
        </div>

        <SlotPreviewPanel preview={preview} />
      </div>
    </Modal>
  );
}
