import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nContext';
import { CAIRO_TIME_ZONE, getCairoTodayIso } from '@/lib/cairoDateTime';

export interface CalendarDayBadge {
  key: string;
  label: string;
  className: string;
}

interface MonthCalendarGridProps {
  year: number;
  monthIndex: number; // 0-11
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onChangeMonth: (nextYear: number, nextMonthIndex: number) => void;
  getDayMeta: (dateStr: string) => {
    sessionsCount: number;
    badges: CalendarDayBadge[];
    isInCampaignSpan?: boolean;
  };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function MonthCalendarGrid({
  year,
  monthIndex,
  selectedDate,
  onSelectDate,
  onChangeMonth,
  getDayMeta,
}: MonthCalendarGridProps) {
  const { t, lang, dir } = useI18n();
  const todayIso = getCairoTodayIso();

  const monthLabel = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    timeZone: CAIRO_TIME_ZONE,
    year: 'numeric',
    month: 'long',
  }).format(new Date(Date.UTC(year, monthIndex, 15, 12, 0, 0)));

  // Week starts on Saturday (Egypt standard work week) -> Saturday = 6
  const firstDayOfMonth = new Date(Date.UTC(year, monthIndex, 1, 12, 0, 0));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0, 12, 0, 0)).getUTCDate();
  const firstWeekdayUtc = firstDayOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstWeekdayUtc + 1) % 7; // Saturday = 0 offset

  const weekdayLabels =
    lang === 'ar'
      ? ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
      : ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

  const cells: Array<{ dateStr: string | null; dayNumber: number | null }> = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ dateStr: null, dayNumber: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ dateStr: toIsoDate(year, monthIndex, day), dayNumber: day });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, dayNumber: null });
  }

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, monthIndex + delta, 1, 12, 0, 0));
    onChangeMonth(next.getUTCFullYear(), next.getUTCMonth());
  };

  const jumpToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    if (y && m) {
      onChangeMonth(y, m - 1);
      onSelectDate(todayIso);
    }
  };

  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold text-slate-900">{monthLabel}</h3>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={jumpToday}>
            {t.campaigns.calendar.today}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<PrevIcon className="h-4 w-4" />}
            onClick={() => stepMonth(-1)}
            aria-label={t.campaigns.calendar.prevMonth}
          />
          <Button
            variant="outline"
            size="sm"
            icon={<NextIcon className="h-4 w-4" />}
            onClick={() => stepMonth(1)}
            aria-label={t.campaigns.calendar.nextMonth}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[640px] overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-600">
            {weekdayLabels.map((dayLabel) => (
              <div key={dayLabel} className="px-2 py-2.5">
                {dayLabel}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 rtl:divide-x-reverse">
            {cells.map((cell, idx) => {
              if (!cell.dateStr || !cell.dayNumber) {
                return <div key={`blank-${idx}`} className="min-h-24 bg-slate-50/40 p-2" />;
              }

              const { sessionsCount, badges, isInCampaignSpan } = getDayMeta(cell.dateStr);
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayIso;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => onSelectDate(cell.dateStr!)}
                  className={`flex min-h-24 flex-col items-stretch justify-between p-2 text-start transition-colors ${
                    isSelected
                      ? 'bg-medical-50/80 ring-2 ring-inset ring-medical-500'
                      : isInCampaignSpan
                        ? 'bg-medical-50/25 hover:bg-slate-50'
                        : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday
                          ? 'bg-medical-600 text-white'
                          : isSelected
                            ? 'text-medical-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {sessionsCount > 0 && (
                      <span className="rounded-full bg-medical-100 px-1.5 py-0.5 text-[10px] font-bold text-medical-800">
                        {sessionsCount} {t.campaigns.calendar.sessionsBadge}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {badges.slice(0, 2).map((badge) => (
                      <div
                        key={badge.key}
                        className={`truncate rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </div>
                    ))}
                    {badges.length > 2 && (
                      <div className="text-[10px] font-semibold text-slate-400">
                        +{badges.length - 2}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
