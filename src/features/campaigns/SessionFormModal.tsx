import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Lock, Search } from 'lucide-react';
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
import type { CampaignDetails } from '@/types/domain';
import {
  createCampaignSession,
  generateSessionSlots,
  setCampaignSessionStatus,
  updateCampaignSession,
} from './campaignsService';
import type { SessionGroup } from './sessionGroups';
import { SlotPreviewPanel } from './SlotPreviewPanel';

interface SessionFormModalProps {
  open: boolean;
  campaign: CampaignDetails;
  sessionGroup: SessionGroup | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function SessionFormModal({
  open,
  campaign,
  sessionGroup,
  onClose,
  onSaved,
}: SessionFormModalProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(sessionGroup);

  const existingSportIdsSet = useMemo(
    () => new Set((sessionGroup?.memberSessions ?? []).map((s) => s.sport_id)),
    [sessionGroup],
  );

  const lockedSportIdsSet = useMemo(() => {
    const locked = new Set<string>();
    for (const s of sessionGroup?.memberSessions ?? []) {
      if (s.bookedCount > 0) {
        locked.add(s.sport_id);
      }
    }
    return locked;
  }, [sessionGroup]);

  const selectableSports = useMemo(
    () =>
      campaign.clubSports.filter(
        (sport) => sport.status === 'ACTIVE' || existingSportIdsSet.has(sport.id),
      ),
    [campaign.clubSports, existingSportIdsSet],
  );

  const [selectedSportIds, setSelectedSportIds] = useState<string[]>([]);
  const [sportSearch, setSportSearch] = useState('');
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

    const initialDuration = sessionGroup?.slot_duration_minutes ?? 30;
    const isPreset = PRESET_SLOT_DURATIONS.includes(
      initialDuration as (typeof PRESET_SLOT_DURATIONS)[number],
    );

    if (sessionGroup) {
      setSelectedSportIds(sessionGroup.memberSessions.map((m) => m.sport_id));
    } else {
      setSelectedSportIds(selectableSports[0] ? [selectableSports[0].id] : []);
    }

    setSportSearch('');
    setSessionDate(sessionGroup?.session_date ?? campaign.start_date);
    setStartTime(sessionGroup ? normalizeTimeInput(sessionGroup.start_time) : '16:00');
    setEndTime(sessionGroup ? normalizeTimeInput(sessionGroup.end_time) : '19:00');
    setDurationMode(isPreset ? String(initialDuration) : 'custom');
    setCustomDuration(String(initialDuration));
    setMaxCapacity(String(sessionGroup?.max_capacity ?? MAX_SLOT_CAPACITY));
    setGenerateOnCreate(sessionGroup ? sessionGroup.totalSlotsCount > 0 : true);
    setErrors({});
    setFormError(null);
  }, [campaign.start_date, open, selectableSports, sessionGroup]);

  const filteredSelectableSports = useMemo(() => {
    const q = sportSearch.trim().toLowerCase();
    if (!q) return selectableSports;
    return selectableSports.filter(
      (sp) =>
        sp.sport_name_ar.toLowerCase().includes(q) ||
        sp.sport_name_en.toLowerCase().includes(q) ||
        sp.sport_code.toLowerCase().includes(q),
    );
  }, [selectableSports, sportSearch]);

  const effectiveDuration =
    durationMode === 'custom' ? Number(customDuration) : Number(durationMode);
  const numericCapacity = Number(maxCapacity);

  const preview = useMemo(
    () => computeSlotPreview(startTime, endTime, effectiveDuration, numericCapacity),
    [effectiveDuration, endTime, numericCapacity, startTime],
  );

  const toggleSport = (id: string) => {
    if (saving) return;
    if (lockedSportIdsSet.has(id)) return;
    setSelectedSportIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllSports = () => {
    if (saving) return;
    setSelectedSportIds(selectableSports.map((s) => s.id));
  };

  const handleClearSports = () => {
    if (saving) return;
    setSelectedSportIds(Array.from(lockedSportIdsSet));
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (selectedSportIds.length === 0) {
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
      const targetSportSet = new Set(selectedSportIds);

      if (sessionGroup) {
        const existingBySport = new Map(
          sessionGroup.memberSessions.map((s) => [s.sport_id, s]),
        );

        // 1. Update retained sport sessions
        for (const sportId of selectedSportIds) {
          const existing = existingBySport.get(sportId);
          if (existing) {
            await updateCampaignSession(existing.id, {
              sport_id: sportId,
              session_date: sessionDate,
              start_time: startTime,
              end_time: endTime,
              slot_duration_minutes: effectiveDuration,
              max_capacity: numericCapacity,
            });
          }
        }

        // 2. Add newly checked sports to this session
        const shouldGenerateForNew =
          (generateOnCreate || sessionGroup.totalSlotsCount > 0) &&
          preview.slots.length > 0 &&
          sessionGroup.status === 'OPEN';

        for (const sportId of selectedSportIds) {
          if (!existingBySport.has(sportId)) {
            const created = await createCampaignSession({
              campaign_id: campaign.id,
              sport_id: sportId,
              session_date: sessionDate,
              start_time: startTime,
              end_time: endTime,
              slot_duration_minutes: effectiveDuration,
              max_capacity: numericCapacity,
            });

            if (shouldGenerateForNew) {
              await generateSessionSlots(created.id, effectiveDuration, numericCapacity);
            } else if (sessionGroup.status === 'CLOSED') {
              await setCampaignSessionStatus(created.id, 'CLOSED');
            }
          }
        }

        // 3. Cancel unchecked sports (that have 0 bookings)
        for (const existing of sessionGroup.memberSessions) {
          if (!targetSportSet.has(existing.sport_id) && existing.bookedCount === 0) {
            await setCampaignSessionStatus(existing.id, 'CANCELLED');
          }
        }

        showToast('success', t.campaigns.messages.sessionUpdated);
      } else {
        let totalCreatedSlots = 0;
        let totalSkippedSlots = 0;
        let lastRemainingMinutes = 0;

        for (const sportId of selectedSportIds) {
          const created = await createCampaignSession({
            campaign_id: campaign.id,
            sport_id: sportId,
            session_date: sessionDate,
            start_time: startTime,
            end_time: endTime,
            slot_duration_minutes: effectiveDuration,
            max_capacity: numericCapacity,
          });

          if (generateOnCreate && preview.slots.length > 0) {
            const genResult = await generateSessionSlots(
              created.id,
              effectiveDuration,
              numericCapacity,
            );
            totalCreatedSlots += genResult.created_count;
            totalSkippedSlots += genResult.skipped_count;
            lastRemainingMinutes = genResult.remaining_minutes;
          }
        }

        showToast('success', t.campaigns.messages.sessionCreated);

        if (generateOnCreate && totalCreatedSlots > 0) {
          const msg =
            lastRemainingMinutes > 0
              ? t.campaigns.slots.generatedWithRemainder
                  .replace('{created}', String(totalCreatedSlots))
                  .replace('{skipped}', String(totalSkippedSlots))
                  .replace('{remaining}', String(lastRemainingMinutes))
              : t.campaigns.slots.generatedSuccess
                  .replace('{created}', String(totalCreatedSlots))
                  .replace('{skipped}', String(totalSkippedSlots));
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

        {/* Multi-Sport Selector */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label className="text-xs font-bold text-slate-800">
                {lang === 'ar'
                  ? 'الألعاب / الرياضات المشمولة في الجلسة'
                  : 'Sports Included in Session'}{' '}
                <span className="text-medical-600">*</span>
              </label>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {lang === 'ar'
                  ? `يمكنك اختيار لعبة واحدة أو عدة ألعاب معاً في نفس الجلسة (تم اختيار ${selectedSportIds.length} من ${selectableSports.length})`
                  : `Select one or multiple sports for this session (${selectedSportIds.length} of ${selectableSports.length} selected)`}
              </p>
            </div>

            {selectableSports.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllSports}
                  disabled={saving || selectedSportIds.length === selectableSports.length}
                  className="rounded-lg border border-[#217FB3]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#075B87] transition hover:bg-[#E8F6FC] disabled:opacity-45"
                >
                  {lang === 'ar' ? 'تحديد كل الألعاب' : 'Select All'}
                </button>
                <button
                  type="button"
                  onClick={handleClearSports}
                  disabled={saving || selectedSportIds.length <= lockedSportIdsSet.size}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-45"
                >
                  {lang === 'ar' ? 'إلغاء التحديد' : 'Clear'}
                </button>
              </div>
            )}
          </div>

          {selectableSports.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={sportSearch}
                onChange={(e) => setSportSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث عن لعبة...' : 'Search sport...'}
                className="h-8 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 text-xs text-slate-800 focus:border-[#217FB3] focus:outline-none"
              />
            </div>
          )}

          <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3">
            {filteredSelectableSports.map((sport) => {
              const checked = selectedSportIds.includes(sport.id);
              const locked = lockedSportIdsSet.has(sport.id);
              const primaryLabel =
                lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en;
              const secondaryLabel =
                lang === 'ar' ? sport.sport_name_en : sport.sport_name_ar;

              return (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() => toggleSport(sport.id)}
                  disabled={saving || locked}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs transition ${
                    checked
                      ? 'border-[#217FB3] bg-[#E8F6FC]/85 text-[#075B87] shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  } ${locked ? 'cursor-not-allowed opacity-85' : ''}`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold">{primaryLabel}</p>
                    <p className="truncate text-[10px] text-slate-500">
                      {secondaryLabel}
                      {locked
                        ? lang === 'ar'
                          ? ' • بها حجوزات'
                          : ' • Has bookings'
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border ${
                      checked
                        ? 'border-[#217FB3] bg-[#217FB3] text-white'
                        : 'border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    {locked ? <Lock className="h-2.5 w-2.5" /> : <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>

          {errors.sportId && (
            <p className="text-xs font-semibold text-red-600">{errors.sportId}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <input
            type="checkbox"
            checked={generateOnCreate}
            onChange={(e) => setGenerateOnCreate(e.target.checked)}
            className="h-4 w-4 accent-medical-600"
            disabled={saving}
          />
          <span className="text-sm font-semibold text-slate-700">
            {isEditing
              ? lang === 'ar'
                ? 'توليد المواعيد تلقائياً لأي ألعاب جديدة تتم إضافتها لهذه الجلسة'
                : 'Automatically generate appointment slots for newly added sports in this session'
              : t.campaigns.sessions.generateOnCreateLabel}
          </span>
        </label>

        {generateOnCreate && <SlotPreviewPanel preview={preview} />}
      </form>
    </Modal>
  );
}
