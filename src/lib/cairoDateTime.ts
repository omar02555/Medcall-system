export const CAIRO_TIME_ZONE = 'Africa/Cairo';
export const MAX_SLOT_CAPACITY = 40;
export const PRESET_SLOT_DURATIONS = [15, 30, 45, 60] as const;

export interface SlotPreviewItem {
  index: number;
  start_time: string;
  end_time: string;
  capacity: number;
}

export interface SlotPreviewSummary {
  slots: SlotPreviewItem[];
  totalMinutes: number;
  remainingMinutes: number;
  totalTheoreticalCapacity: number;
  errorType: 'none' | 'invalid_time_range' | 'invalid_duration' | 'invalid_capacity' | 'too_short';
}

export function getCairoTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getCairoMonthKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).format(date);
}

export function formatCairoDateOnly(dateStr: string, lang: 'ar' | 'en'): string {
  if (!dateStr) return '—';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;

  const safeUtcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone: CAIRO_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(safeUtcNoon);
}

export function formatCairoDateTime(isoString: string, lang: 'ar' | 'en'): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    timeZone: CAIRO_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function normalizeTimeInput(timeStr: string): string {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function formatTimeDisplay(timeStr: string, lang: 'ar' | 'en'): string {
  const clean = normalizeTimeInput(timeStr);
  const [hStr, mStr] = clean.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return timeStr;

  const refDate = new Date(Date.UTC(2026, 0, 1, hours, minutes, 0));
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(refDate);
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const clean = normalizeTimeInput(timeStr);
  const match = /^(\d{2}):(\d{2})$/.exec(clean);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours === 24 && minutes === 0) return 1440;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function minutesToTimeString(totalMinutes: number): string {
  if (totalMinutes === 1440) return '24:00';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function computeSlotPreview(
  startTime: string,
  endTime: string,
  durationMinutes: number,
  capacity: number,
): SlotPreviewSummary {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (startMin === null || endMin === null || endMin <= startMin) {
    return {
      slots: [],
      totalMinutes: 0,
      remainingMinutes: 0,
      totalTheoreticalCapacity: 0,
      errorType: 'invalid_time_range',
    };
  }

  if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
    return {
      slots: [],
      totalMinutes: endMin - startMin,
      remainingMinutes: 0,
      totalTheoreticalCapacity: 0,
      errorType: 'invalid_duration',
    };
  }

  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_SLOT_CAPACITY) {
    return {
      slots: [],
      totalMinutes: endMin - startMin,
      remainingMinutes: 0,
      totalTheoreticalCapacity: 0,
      errorType: 'invalid_capacity',
    };
  }

  const totalMinutes = endMin - startMin;
  if (totalMinutes < durationMinutes) {
    return {
      slots: [],
      totalMinutes,
      remainingMinutes: totalMinutes,
      totalTheoreticalCapacity: 0,
      errorType: 'too_short',
    };
  }

  const slots: SlotPreviewItem[] = [];
  let cursor = startMin;
  let index = 1;

  while (cursor + durationMinutes <= endMin) {
    const slotEnd = cursor + durationMinutes;
    slots.push({
      index,
      start_time: minutesToTimeString(cursor),
      end_time: minutesToTimeString(slotEnd),
      capacity,
    });
    cursor = slotEnd;
    index += 1;
  }

  const remainingMinutes = totalMinutes % durationMinutes;

  return {
    slots,
    totalMinutes,
    remainingMinutes,
    totalTheoreticalCapacity: slots.length * capacity,
    errorType: 'none',
  };
}

export function buildDefaultCampaignCode(clubCode: string, startDate: string): string {
  const cleanClub = (clubCode || 'CLUB')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  const datePart = (startDate || getCairoTodayIso()).replaceAll('-', '').slice(0, 8);
  const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CMP-${cleanClub}-${datePart}-${randPart}`.slice(0, 40);
}

export function getFutureBookingPath(bookingToken: string): string {
  return `/book/${bookingToken}`;
}

export function isValidIsoDateOnly(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Calculates age in completed years at examinationDateIso using Africa/Cairo calendar dates.
 * Matches PostgreSQL `extract(year from age(exam_date, dob))::integer`.
 */
export function calculateAgeAtDate(dateOfBirthIso: string, examinationDateIso: string): number | null {
  if (!isValidIsoDateOnly(dateOfBirthIso) || !isValidIsoDateOnly(examinationDateIso)) {
    return null;
  }
  const [dobYear, dobMonth, dobDay] = dateOfBirthIso.trim().split('-').map(Number);
  const [examYear, examMonth, examDay] = examinationDateIso.trim().split('-').map(Number);

  let age = examYear - dobYear;
  if (examMonth < dobMonth || (examMonth === dobMonth && examDay < dobDay)) {
    age -= 1;
  }
  if (age < 0) return null;
  return age;
}

export function normalizeIdentityDoc(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidEgyptianNationalId(value: string): boolean {
  return /^[0-9]{14}$/.test(normalizeIdentityDoc(value));
}

export function isValidContactPhone(value: string): boolean {
  const digits = value.replace(/[^0-9]/g, '');
  return digits.length >= 7 && digits.length <= 20;
}
