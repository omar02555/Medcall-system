import { AlertTriangle, Clock } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay, type SlotPreviewSummary } from '@/lib/cairoDateTime';

interface SlotPreviewPanelProps {
  preview: SlotPreviewSummary;
}

export function SlotPreviewPanel({ preview }: SlotPreviewPanelProps) {
  const { t, lang } = useI18n();

  if (preview.errorType !== 'none') {
    const errorMsg =
      preview.errorType === 'invalid_time_range'
        ? t.campaigns.sessions.validation.timeInvalid
        : preview.errorType === 'invalid_duration'
          ? t.campaigns.sessions.validation.durationInvalid
          : preview.errorType === 'invalid_capacity'
            ? t.campaigns.sessions.validation.capacityInvalid
            : t.campaigns.sessions.validation.tooShort;

    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-800">
        {errorMsg}
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-medical-200 bg-medical-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-medical-900">
          <Clock className="h-4 w-4 text-medical-600" />
          <span>{t.campaigns.sessions.previewTitle}</span>
        </div>
        <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700">
          <span>
            {t.campaigns.sessions.previewDurationTotal}: {preview.totalMinutes}{' '}
            {t.campaigns.sessions.minutesUnit}
          </span>
          <span>
            {t.campaigns.sessions.previewSlotsCount}:{' '}
            <strong className="text-medical-700">{preview.slots.length}</strong>
          </span>
          <span>
            {t.campaigns.sessions.previewTotalCapacity}:{' '}
            <strong className="text-emerald-700">{preview.totalTheoreticalCapacity}</strong>
          </span>
        </div>
      </div>

      {preview.remainingMinutes > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="font-medium">
            {t.campaigns.sessions.remainderWarning.replace(
              '{minutes}',
              String(preview.remainingMinutes),
            )}
          </p>
        </div>
      )}

      <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {preview.slots.map((slot) => (
          <div
            key={slot.index}
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <span className="font-semibold text-slate-800">
              {slot.index}. {formatTimeDisplay(slot.start_time, lang)} –{' '}
              {formatTimeDisplay(slot.end_time, lang)}
            </span>
            <span className="rounded bg-medical-50 px-2 py-0.5 font-bold text-medical-700">
              {slot.capacity}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
