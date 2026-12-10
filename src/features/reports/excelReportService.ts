import ExcelJS from 'exceljs';
import { triggerBlobDownload } from '@/features/documents/documentsService';
import { extractClubGovernorate } from '@/lib/campaignMetadata';
import {
  calculateAgeAtDate,
  formatTimeDisplay,
  getCairoTodayIso,
} from '@/lib/cairoDateTime';
import { supabase } from '@/lib/supabase';
import type {
  BookingWithDetails,
  PlayerGender,
} from '@/types/domain';

const EXCEL_TEMPLATE_VERSION = 'XLSX-v1';

const GENDER_AR: Record<PlayerGender, string> = {
  MALE: 'ذكر',
  FEMALE: 'أنثى',
};

const STATUS_AR: Record<string, string> = {
  CONFIRMED: 'مؤكد',
  CANCELLED: 'ملغى',
};

const RELATIONSHIP_AR: Record<string, string> = {
  FATHER: 'الأب',
  MOTHER: 'الأم',
  BROTHER: 'الأخ',
  SISTER: 'الأخت',
  LEGAL_GUARDIAN: 'وصي قانوني',
  OTHER: 'أخرى',
};

const HEADER_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0369A1' },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: 'FFFFFFFF' },
  size: 11,
  name: 'Calibri',
};

const SUMMARY_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF0F9FF' },
};

const ALT_ROW_FILL: ExcelJS.FillPattern = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

export function sanitizeExcelWorksheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned = rawName
    .replace(/[\[\]:*?/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  const base = cleaned || 'Sheet';
  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }
  let idx = 2;
  let candidate = `${base.slice(0, 28)}_${idx}`;
  while (usedNames.has(candidate)) {
    idx += 1;
    candidate = `${base.slice(0, 28)}_${idx}`;
  }
  usedNames.add(candidate);
  return candidate;
}

function buildSafeExcelFilename(parts: string[]): string {
  return (
    parts
      .filter(Boolean)
      .map((p) =>
        p
          .trim()
          .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
          .replace(/\s+/g, '_'),
      )
      .join('_')
      .slice(0, 90) + '.xlsx'
  );
}

function styleTableHeaderRow(row: ExcelJS.Row, colCount: number): void {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function autoFitColumns(sheet: ExcelJS.Worksheet, minWidth = 14, maxWidth = 42): void {
  sheet.columns.forEach((column) => {
    let maxLen = minWidth;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value === null || cell.value === undefined ? '' : String(cell.value);
      maxLen = Math.max(maxLen, Math.min(maxWidth, val.length + 5));
    });
    column.width = maxLen;
  });
}

function applyDailyPlayersSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  bookings: BookingWithDetails[],
): void {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }],
  });

  const headers = [
    'رقم الملف / التسلسل',
    'الاسم الكامل للاعب',
    'الرقم القومي / وثيقة الهوية',
    'رقم الهاتف',
    'اللعبة / الرياضة',
    'اسم النادي / الأكاديمية',
    'المحافظة',
    'تاريخ الفحص',
    'وقت بداية الموعد',
    'وقت نهاية الموعد',
    'تاريخ الميلاد',
    'العمر عند الفحص',
    'النوع',
    'اسم ولي الأمر',
    'هاتف ولي الأمر',
    'حالة الحجز',
  ];

  const headerRow = sheet.addRow(headers);
  styleTableHeaderRow(headerRow, headers.length);

  const sorted = [...bookings].sort((a, b) => {
    const numA = Number(a.booking_reference);
    const numB = Number(b.booking_reference);
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numA - numB;
    }
    const dt = a.session.session_date.localeCompare(b.session.session_date);
    if (dt !== 0) return dt;
    const tm = a.slot.start_time.localeCompare(b.slot.start_time);
    if (tm !== 0) return tm;
    return a.player.full_name.localeCompare(b.player.full_name);
  });

  sorted.forEach((b, index) => {
    const gov = b.club.governorate ?? extractClubGovernorate(b.club);
    const row = sheet.addRow([
      b.booking_reference,
      b.player.full_name,
      String(b.player.identity_document_number ?? ''),
      String(b.player.phone ?? ''),
      b.sport.sport_name_ar,
      b.club.club_name,
      gov,
      b.session.session_date,
      formatTimeDisplay(b.slot.start_time, 'en'),
      formatTimeDisplay(b.slot.end_time, 'en'),
      b.player.date_of_birth,
      b.age_at_examination,
      GENDER_AR[b.player.gender as PlayerGender] ?? b.player.gender,
      b.player.guardian_name ?? '—',
      b.player.guardian_phone ?? '—',
      STATUS_AR[b.status] ?? b.status,
    ]);
    row.height = 20;
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c);
      if (index % 2 === 1) cell.fill = ALT_ROW_FILL;
      cell.border = THIN_BORDER;
      if (c === 3 || c === 4 || c === 15) {
        cell.numFmt = '@';
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 12 ? 'center' : 'right',
      };
    }
  });

  const totalRow = sheet.addRow([
    'الإجمالي',
    `${sorted.length} لاعب`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  totalRow.height = 22;
  for (let c = 1; c <= headers.length; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = SUMMARY_FILL;
    cell.font = { bold: true };
    cell.border = THIN_BORDER;
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, sorted.length + 1), column: headers.length },
  };
  autoFitColumns(sheet);
}

export async function generateDailyBookingsWorkbook(input: {
  clubId: string;
  clubName: string;
  campaignId: string;
  campaignName: string;
  sessionDate: string | 'ALL';
  bookings: BookingWithDetails[];
  slotsCount: number;
  download?: boolean;
  skipLog?: boolean;
}): Promise<{ buffer: ArrayBuffer; fileName: string; confirmedCount: number; sheetNames: string[] }> {
  const confirmed = input.bookings.filter(
    (b) =>
      b.campaign_id === input.campaignId &&
      (input.sessionDate === 'ALL' || b.session.session_date === input.sessionDate) &&
      b.status === 'CONFIRMED',
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDCALL Admin System';
  workbook.created = new Date();

  const usedSheetNames = new Set<string>();
  const summarySheetName = sanitizeExcelWorksheetName('الملخص اليومي', usedSheetNames);
  const allPlayersSheetName = sanitizeExcelWorksheetName('جميع اللاعبين', usedSheetNames);

  // SHEET 1: Daily Summary
  const summarySheet = workbook.addWorksheet(summarySheetName, {
    views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }],
  });

  const summaryHeader = summarySheet.addRow(['بيان التقرير اليومي', 'القيمة']);
  styleTableHeaderRow(summaryHeader, 2);

  const sportBuckets = new Map<string, BookingWithDetails[]>();
  for (const b of confirmed) {
    const list = sportBuckets.get(b.sport_id);
    if (list) list.push(b);
    else sportBuckets.set(b.sport_id, [b]);
  }

  const metaRows: Array<[string, string | number]> = [
    ['النادي الرياضي', input.clubName],
    ['المحافظة', confirmed[0]?.club.governorate ?? extractClubGovernorate(confirmed[0]?.club) ?? 'القاهرة'],
    ['القافلة الطبية', input.campaignName],
    ['تاريخ الفحص الطبي', input.sessionDate === 'ALL' ? 'جميع أيام القافلة' : input.sessionDate],
    ['إجمالي الحجوزات المؤكدة', confirmed.length],
    ['عدد الرياضات في هذا اليوم', sportBuckets.size],
    ['عدد المواعيد المجدولة', input.slotsCount],
  ];

  metaRows.forEach(([k, v], i) => {
    const row = summarySheet.addRow([k, v]);
    row.height = 20;
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = SUMMARY_FILL;
    if (i % 2 === 1) row.getCell(2).fill = ALT_ROW_FILL;
    row.getCell(1).border = THIN_BORDER;
    row.getCell(2).border = THIN_BORDER;
  });

  const breakdownTitle = summarySheet.addRow(['توزيع الحجوزات حسب الرياضة', 'عدد اللاعبين المؤكدين']);
  styleTableHeaderRow(breakdownTitle, 2);

  const sortedSports = Array.from(sportBuckets.values()).sort((a, b) =>
    a[0].sport.sport_name_ar.localeCompare(b[0].sport.sport_name_ar),
  );
  for (const list of sortedSports) {
    const row = summarySheet.addRow([list[0].sport.sport_name_ar, list.length]);
    row.height = 20;
    row.getCell(1).border = THIN_BORDER;
    row.getCell(2).border = THIN_BORDER;
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
  }
  const totalSportRow = summarySheet.addRow(['الإجمالي الكلي', confirmed.length]);
  totalSportRow.height = 22;
  totalSportRow.getCell(1).fill = SUMMARY_FILL;
  totalSportRow.getCell(2).fill = SUMMARY_FILL;
  totalSportRow.getCell(1).font = { bold: true };
  totalSportRow.getCell(2).font = { bold: true };
  totalSportRow.getCell(1).border = THIN_BORDER;
  totalSportRow.getCell(2).border = THIN_BORDER;
  totalSportRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
  autoFitColumns(summarySheet, 22, 48);

  // SHEET 2: All Players
  applyDailyPlayersSheet(workbook, allPlayersSheetName, confirmed);

  // ADDITIONAL SHEETS: One worksheet per sport
  for (const sportBookings of sortedSports) {
    const sportSheetName = sanitizeExcelWorksheetName(
      sportBookings[0].sport.sport_name_ar,
      usedSheetNames,
    );
    applyDailyPlayersSheet(workbook, sportSheetName, sportBookings);
  }

  const fileName = buildSafeExcelFilename([
    input.clubName,
    input.sessionDate,
    'Bookings',
  ]);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const buffer = rawBuffer instanceof ArrayBuffer ? rawBuffer : (rawBuffer as Uint8Array).slice().buffer;

  if (input.download) {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, fileName);
  }

  if (!input.skipLog) {
    try {
      await supabase.from('generated_documents').insert({
        campaign_id: input.campaignId,
        club_id: input.clubId,
        document_type: 'DAILY_EXCEL',
        template_version: EXCEL_TEMPLATE_VERSION,
        file_name: fileName,
        storage_path: null,
        record_count: confirmed.length,
        generation_status: 'GENERATED',
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    buffer,
    fileName,
    confirmedCount: confirmed.length,
    sheetNames: workbook.worksheets.map((ws) => ws.name),
  };
}

export async function generateHistoricalClubWorkbook(input: {
  clubId: string;
  clubName: string;
  bookings: BookingWithDetails[];
  mode?: 'FULL' | 'UNIQUE_PLAYERS_ONLY' | 'BOOKING_HISTORY_ONLY';
  yearFilter?: string;
  download?: boolean;
  skipLog?: boolean;
}): Promise<{
  buffer: ArrayBuffer;
  fileName: string;
  uniquePlayersCount: number;
  bookingsCount: number;
  sheetNames: string[];
}> {
  const mode = input.mode ?? 'FULL';
  const todayCairo = getCairoTodayIso();

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MEDCALL Admin System';
  workbook.created = new Date();

  const usedSheetNames = new Set<string>();

  // Aggregate unique players strictly by persistent player.id
  const playerMap = new Map<
    string,
    {
      bookingSample: BookingWithDetails;
      sports: Set<string>;
      firstRegDate: string;
      lastBookingDate: string;
      totalBookings: number;
    }
  >();

  for (const b of input.bookings) {
    const regDate = b.created_at.slice(0, 10);
    const examDate = b.session.session_date;
    const existing = playerMap.get(b.player_id);
    if (!existing) {
      playerMap.set(b.player_id, {
        bookingSample: b,
        sports: new Set([b.sport.sport_name_ar]),
        firstRegDate: regDate,
        lastBookingDate: examDate,
        totalBookings: 1,
      });
    } else {
      existing.sports.add(b.sport.sport_name_ar);
      if (regDate < existing.firstRegDate) existing.firstRegDate = regDate;
      if (examDate > existing.lastBookingDate) existing.lastBookingDate = examDate;
      existing.totalBookings += 1;
    }
  }

  // SHEET 1: UNIQUE PLAYERS
  if (mode === 'FULL' || mode === 'UNIQUE_PLAYERS_ONLY') {
    const uniqueSheetName = sanitizeExcelWorksheetName('اللاعبون الفريدون', usedSheetNames);
    const sheet = workbook.addWorksheet(uniqueSheetName, {
      views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }],
    });

    const headers = [
      'كود اللاعب',
      'اسم اللاعب',
      'الرقم القومي / وثيقة الهوية',
      'رقم الهاتف',
      'الرياضات المرتبطة',
      'النادي / الأكاديمية',
      'المحافظة',
      'تاريخ الميلاد',
      'العمر الحالي',
      'النوع',
      'اسم ولي الأمر',
      'هاتف ولي الأمر',
      'تاريخ أول تسجيل',
      'تاريخ آخر فحص',
      'إجمالي الحجوزات',
    ];
    const headerRow = sheet.addRow(headers);
    styleTableHeaderRow(headerRow, headers.length);

    const uniqueEntries = Array.from(playerMap.values()).sort((a, b) =>
      a.bookingSample.player.full_name.localeCompare(b.bookingSample.player.full_name),
    );

    uniqueEntries.forEach((entry, index) => {
      const sample = entry.bookingSample;
      const p = sample.player;
      const gov = sample.club.governorate ?? extractClubGovernorate(sample.club);
      const currentAge = calculateAgeAtDate(p.date_of_birth, todayCairo) ?? '';
      const guardianRel = p.guardian_relationship
        ? RELATIONSHIP_AR[p.guardian_relationship] ?? p.guardian_relationship
        : '';
      const guardianLabel = p.guardian_name
        ? guardianRel
          ? `${p.guardian_name} (${guardianRel})`
          : p.guardian_name
        : '—';

      const row = sheet.addRow([
        p.player_code,
        p.full_name,
        String(p.identity_document_number ?? ''),
        String(p.phone ?? ''),
        Array.from(entry.sports).join('، '),
        sample.club.club_name,
        gov,
        p.date_of_birth,
        currentAge,
        GENDER_AR[p.gender as PlayerGender] ?? p.gender,
        guardianLabel,
        p.guardian_phone ?? '—',
        entry.firstRegDate,
        entry.lastBookingDate,
        entry.totalBookings,
      ]);
      row.height = 20;
      for (let c = 1; c <= headers.length; c++) {
        const cell = row.getCell(c);
        if (index % 2 === 1) cell.fill = ALT_ROW_FILL;
        cell.border = THIN_BORDER;
        if (c === 3 || c === 4 || c === 12) cell.numFmt = '@';
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 9 || c === 15 ? 'center' : 'right',
        };
      }
    });

    const summaryRow = sheet.addRow([
      'الإجمالي',
      `${uniqueEntries.length} لاعب فريد`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      input.bookings.length,
    ]);
    summaryRow.height = 22;
    for (let c = 1; c <= headers.length; c++) {
      const cell = summaryRow.getCell(c);
      cell.fill = SUMMARY_FILL;
      cell.font = { bold: true };
      cell.border = THIN_BORDER;
    }

    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, uniqueEntries.length + 1), column: headers.length },
    };
    autoFitColumns(sheet);
  }

  // SHEET 2: BOOKING HISTORY (includes CONFIRMED + CANCELLED)
  if (mode === 'FULL' || mode === 'BOOKING_HISTORY_ONLY') {
    const historySheetName = sanitizeExcelWorksheetName('سجل الحجوزات', usedSheetNames);
    const sheet = workbook.addWorksheet(historySheetName, {
      views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }],
    });

    const headers = [
      'رقم الملف / التسلسل',
      'كود اللاعب',
      'اسم اللاعب',
      'الرقم القومي / وثيقة الهوية',
      'رقم الهاتف',
      'اللعبة / الرياضة',
      'النادي / الأكاديمية',
      'المحافظة',
      'القافلة الطبية',
      'تاريخ الفحص',
      'وقت الموعد',
      'العمر عند الفحص',
      'حالة الحجز',
      'تاريخ التسجيل',
    ];
    const headerRow = sheet.addRow(headers);
    styleTableHeaderRow(headerRow, headers.length);

    const sortedBookings = [...input.bookings].sort((a, b) => {
      const d = b.session.session_date.localeCompare(a.session.session_date);
      if (d !== 0) return d;
      const t = a.slot.start_time.localeCompare(b.slot.start_time);
      if (t !== 0) return t;
      return b.created_at.localeCompare(a.created_at);
    });

    sortedBookings.forEach((b, index) => {
      const gov = b.club.governorate ?? extractClubGovernorate(b.club);
      const row = sheet.addRow([
        b.booking_reference,
        b.player.player_code,
        b.player.full_name,
        String(b.player.identity_document_number ?? ''),
        String(b.player.phone ?? ''),
        b.sport.sport_name_ar,
        b.club.club_name,
        gov,
        b.campaign.campaign_name,
        b.session.session_date,
        `${formatTimeDisplay(b.slot.start_time, 'en')} - ${formatTimeDisplay(b.slot.end_time, 'en')}`,
        b.age_at_examination,
        STATUS_AR[b.status] ?? b.status,
        b.created_at.slice(0, 10),
      ]);
      row.height = 20;
      for (let c = 1; c <= headers.length; c++) {
        const cell = row.getCell(c);
        if (index % 2 === 1) cell.fill = ALT_ROW_FILL;
        cell.border = THIN_BORDER;
        if (c === 4 || c === 5) cell.numFmt = '@';
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 1 || c === 12 ? 'center' : 'right',
        };
      }
    });

    const summaryRow = sheet.addRow([
      'الإجمالي',
      `${sortedBookings.length} حجز`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
    summaryRow.height = 22;
    for (let c = 1; c <= headers.length; c++) {
      const cell = summaryRow.getCell(c);
      cell.fill = SUMMARY_FILL;
      cell.font = { bold: true };
      cell.border = THIN_BORDER;
    }

    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.max(1, sortedBookings.length + 1), column: headers.length },
    };
    autoFitColumns(sheet);
  }

  const suffix =
    mode === 'UNIQUE_PLAYERS_ONLY'
      ? 'Unique_Players'
      : mode === 'BOOKING_HISTORY_ONLY'
        ? 'Booking_History'
        : 'Historical_Report';

  const fileName = buildSafeExcelFilename([
    input.clubName,
    input.yearFilter && input.yearFilter !== 'ALL' ? input.yearFilter : '',
    suffix,
    todayCairo,
  ]);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const buffer = rawBuffer instanceof ArrayBuffer ? rawBuffer : (rawBuffer as Uint8Array).slice().buffer;

  if (input.download) {
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, fileName);
  }

  if (!input.skipLog) {
    try {
      const recordCount =
        mode === 'UNIQUE_PLAYERS_ONLY' ? playerMap.size : input.bookings.length;
      await supabase.from('generated_documents').insert({
        club_id: input.clubId === 'ALL' ? null : input.clubId,
        document_type: 'HISTORICAL_EXCEL',
        template_version: EXCEL_TEMPLATE_VERSION,
        file_name: fileName,
        storage_path: null,
        record_count: recordCount,
        generation_status: 'GENERATED',
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    buffer,
    fileName,
    uniquePlayersCount: playerMap.size,
    bookingsCount: input.bookings.length,
    sheetNames: workbook.worksheets.map((ws) => ws.name),
  };
}
