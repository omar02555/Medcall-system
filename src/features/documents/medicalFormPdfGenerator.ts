import { PDFDocument, type PDFPage, rgb } from 'pdf-lib';
import {
  A4_HEIGHT,
  A4_WIDTH,
  type EmbeddedPdfAssets,
  type PdfAssetBytes,
  drawMixedLine,
  drawVectorCheckbox,
  drawWrappedRtlParagraph,
  embedPdfAssets,
} from '@/features/documents/arabicPdfRenderer';
import {
  PAIN_LOCATION_CODES,
  normalizeQuestionnaireAnswers,
} from '@/features/questionnaires/questionnaireSchema';
import { formatCairoDateTime, formatTimeDisplay } from '@/lib/cairoDateTime';
import type {
  BookingWithDetails,
  IdentityDocumentType,
  PainLocationCode,
  PlayerGender,
  SportsLevel,
} from '@/types/domain';

export const MEDCALL_FORM_TEMPLATE_VERSION = 'OFFICIAL-v1';

const COLORS = {
  medicalBlue: rgb(0.01, 0.41, 0.63), // #0369A1
  softBlueBg: rgb(0.94, 0.976, 1), // #F0F9FF
  headerBand: rgb(0.88, 0.945, 0.996),
  border: rgb(0.79, 0.83, 0.88),
  lightRowBg: rgb(0.975, 0.985, 0.995),
  textDark: rgb(0.06, 0.09, 0.16),
  textMuted: rgb(0.39, 0.45, 0.55),
  draftWarnBg: rgb(1, 0.98, 0.92),
  draftWarnBorder: rgb(0.92, 0.73, 0.3),
  draftWarnText: rgb(0.55, 0.34, 0.03),
  white: rgb(1, 1, 1),
} as const;

const DOC_TYPE_LABELS_AR: Record<IdentityDocumentType, string> = {
  NATIONAL_ID: 'الرقم القومي',
  BIRTH_CERTIFICATE: 'شهادة الميلاد',
  PASSPORT: 'جواز السفر',
  OTHER: 'وثيقة هوية أخرى',
};

const GENDER_LABELS_AR: Record<PlayerGender, string> = {
  MALE: 'ذكر',
  FEMALE: 'أنثى',
};

const LEVEL_LABELS_AR: Record<SportsLevel, string> = {
  RECREATIONAL: 'ممارس / هاوٍ',
  COMPETITIVE: 'منافس / قطاع بطولات',
  PROFESSIONAL: 'محترف / فريق أول',
};

const PAIN_LOC_LABELS_AR: Record<PainLocationCode, string> = {
  KNEE: 'الركبة',
  ANKLE: 'الكاحل',
  BACK: 'الظهر',
  SHOULDER: 'الكتف',
  OTHER: 'أخرى',
};

const RELATIONSHIP_LABELS_AR: Record<string, string> = {
  FATHER: 'الأب',
  MOTHER: 'الأم',
  BROTHER: 'الأخ',
  SISTER: 'الأخت',
  LEGAL_GUARDIAN: 'وصي قانوني',
  OTHER: 'أخرى',
};

export function buildSafePdfFilename(
  playerFullName: string,
  bookingReference: string,
): string {
  const cleanName = playerFullName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 50);
  const cleanRef = bookingReference
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 32);
  const namePart = cleanName || 'Player';
  const refPart = cleanRef || 'BOOKING';
  return `${namePart}_${refPart}.pdf`;
}

export function buildStoragePdfPath(booking: Pick<BookingWithDetails, 'id' | 'booking_reference'>): string {
  const cleanRef = booking.booking_reference.replace(/[^A-Za-z0-9_-]/g, '');
  return `bookings/${booking.id}/${cleanRef || 'form'}.pdf`;
}

function drawPageHeaderAndFooter(
  page: PDFPage,
  assets: EmbeddedPdfAssets,
  options: {
    pageNumber: 1 | 2;
    titleAr: string;
    booking: BookingWithDetails;
    generatedAtIso: string;
  },
): void {
  const margin = 30;
  const contentWidth = A4_WIDTH - margin * 2;
  const rightX = A4_WIDTH - margin;

  // Outer header band
  page.drawRectangle({
    x: margin,
    y: A4_HEIGHT - 96,
    width: contentWidth,
    height: 68,
    color: COLORS.softBlueBg,
    borderColor: COLORS.medicalBlue,
    borderWidth: 1,
  });

  // Left side: MEDCALL logo + Sports Medicine emblem if available
  const logoDims = assets.logoImage.scaleToFit(116, 36);
  page.drawImage(assets.logoImage, {
    x: margin + 10,
    y: A4_HEIGHT - 68,
    width: logoDims.width,
    height: logoDims.height,
  });
  if (assets.sportsMedImage) {
    const smDims = assets.sportsMedImage.scaleToFit(42, 42);
    page.drawImage(assets.sportsMedImage, {
      x: margin + 132,
      y: A4_HEIGHT - 76,
      width: smDims.width,
      height: smDims.height,
    });
  }

  // Right side: Ministry of Youth & Sports emblem if available
  const titleRightX = assets.ministryImage ? rightX - 66 : rightX - 12;
  if (assets.ministryImage) {
    const minDims = assets.ministryImage.scaleToFit(48, 52);
    page.drawImage(assets.ministryImage, {
      x: rightX - 58,
      y: A4_HEIGHT - 84,
      width: minDims.width,
      height: minDims.height,
    });
  }

  const levelBadgeText =
    options.booking.campaign.medical_level === 'LEVEL_3'
      ? 'المستوى الطبي الثالث (الاتحادات الرياضية وبطولات الجمهورية)'
      : 'المستوى الطبي الثاني (الأكاديميات ومراكز التدريب)';

  // Main Arabic title & official metadata
  drawMixedLine(page, options.titleAr, assets, {
    xRight: titleRightX,
    y: A4_HEIGHT - 49,
    size: 12.5,
    bold: true,
    color: COLORS.medicalBlue,
  });

  drawMixedLine(page, levelBadgeText, assets, {
    xRight: titleRightX,
    y: A4_HEIGHT - 67,
    size: 8.2,
    bold: true,
    color: COLORS.textDark,
  });

  drawMixedLine(
    page,
    `ميدكول للخدمات والاستشارات الطبية  |  س.ت: 157356  |  تليفون: 01002880111 / 02 48831250`,
    assets,
    {
      xRight: titleRightX,
      y: A4_HEIGHT - 84,
      size: 7.2,
      color: COLORS.textMuted,
    },
  );

  // Consistent Footer
  page.drawLine({
    start: { x: margin, y: 38 },
    end: { x: rightX, y: 38 },
    thickness: 0.7,
    color: COLORS.border,
  });

  drawMixedLine(
    page,
    `استمارة MEDCALL الرسمية (${MEDCALL_FORM_TEMPLATE_VERSION}) — قرار وزير الشباب والرياضة 1642 لسنة 2024 وتعديلاته 109 لسنة 2026`,
    assets,
    {
      xRight: rightX,
      y: 25,
      size: 6.8,
      color: COLORS.textMuted,
    },
  );

  drawMixedLine(
    page,
    `صفحة ${options.pageNumber} من 2 | ${formatCairoDateTime(options.generatedAtIso, 'en')}`,
    assets,
    {
      xLeft: margin,
      y: 25,
      size: 7,
      color: COLORS.textMuted,
    },
  );
}

function drawSectionHeaderBar(
  page: PDFPage,
  assets: EmbeddedPdfAssets,
  yTop: number,
  title: string,
  margin = 30,
  height = 20,
): number {
  page.drawRectangle({
    x: margin,
    y: yTop - height,
    width: A4_WIDTH - margin * 2,
    height,
    color: COLORS.medicalBlue,
  });
  drawMixedLine(page, title, assets, {
    xRight: A4_WIDTH - margin - 8,
    y: yTop - height + 5.5,
    size: height < 18 ? 8.5 : 9.5,
    bold: true,
    color: COLORS.white,
  });
  return yTop - height;
}

function drawMedicalFitnessCertificatePage(
  pdfDoc: PDFDocument,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
  generatedAtIso: string,
): void {
  const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  const margin = 30;
  const contentWidth = A4_WIDTH - margin * 2;
  const rightX = A4_WIDTH - margin;

  drawPageHeaderAndFooter(page, assets, {
    pageNumber: 1,
    titleAr: 'شهادة اللياقة الطبية لممارسة النشاط الرياضي',
    booking,
    generatedAtIso,
  });

  // Official Level Banner
  const isLevel3 = booking.campaign.medical_level === 'LEVEL_3';
  page.drawRectangle({
    x: margin,
    y: A4_HEIGHT - 122,
    width: contentWidth,
    height: 19,
    color: COLORS.softBlueBg,
    borderColor: COLORS.medicalBlue,
    borderWidth: 0.7,
  });
  drawMixedLine(
    page,
    `القافلة: ${booking.campaign.campaign_name}  |  النادي: ${booking.club.club_name}  |  المستوى: ${isLevel3 ? 'المستوى الطبي الثالث' : 'المستوى الطبي الثاني'}`,
    assets,
    {
      xRight: rightX - 8,
      y: A4_HEIGHT - 116,
      size: 7.5,
      bold: true,
      color: COLORS.medicalBlue,
    },
  );

  // SECTION A: PLAYER INFORMATION & BLANK PHOTO SPACE
  let cursorY = drawSectionHeaderBar(page, assets, A4_HEIGHT - 130, 'أولاً: بيانات اللاعب الأساسية', margin);

  const infoBoxHeight = 132;
  const photoBoxWidth = 104;
  const infoGap = 10;
  const gridWidth = contentWidth - photoBoxWidth - infoGap;
  const gridX = margin + photoBoxWidth + infoGap;

  // Reserved Blank Photo Area (Left side)
  page.drawRectangle({
    x: margin,
    y: cursorY - infoBoxHeight - 6,
    width: photoBoxWidth,
    height: infoBoxHeight,
    color: COLORS.lightRowBg,
    borderColor: COLORS.border,
    borderWidth: 1,
  });
  drawMixedLine(page, 'صورة اللاعب', assets, {
    xCenter: margin + photoBoxWidth / 2,
    y: cursorY - 62,
    size: 9,
    bold: true,
    color: COLORS.textMuted,
  });
  drawMixedLine(page, '(تُثبّت ورقياً)', assets, {
    xCenter: margin + photoBoxWidth / 2,
    y: cursorY - 78,
    size: 7.5,
    color: COLORS.textMuted,
  });

  // Player info 2-column grid (Right side)
  const docLabel =
    DOC_TYPE_LABELS_AR[booking.player.identity_document_type as IdentityDocumentType] ??
    booking.player.identity_document_type;
  const playerInfoRows: Array<{ label: string; value: string }> = [
    {
      label: 'رقم الملف الطبي / المرجع',
      value: `${booking.player.player_code}  |  ${booking.booking_reference}`,
    },
    {
      label: 'اسم اللاعب بالكامل',
      value: booking.player.full_name,
    },
    {
      label: 'الرياضة / النشاط',
      value: `${booking.sport.sport_name_ar} (${booking.sport.sport_name_en})`,
    },
    {
      label: `وثيقة الهوية (${docLabel})`,
      value: booking.player.identity_document_number,
    },
    {
      label: 'العمر في تاريخ الفحص',
      value: `${booking.age_at_examination} سنة  (تاريخ الميلاد: ${booking.player.date_of_birth})`,
    },
    {
      label: 'النادي / الجهة التابع لها',
      value: booking.club.club_name,
    },
    {
      label: 'تاريخ وموعد الفحص الطبي',
      value: `${booking.session.session_date}  |  ${formatTimeDisplay(booking.slot.start_time, 'en')} - ${formatTimeDisplay(booking.slot.end_time, 'en')}`,
    },
  ];

  const rowHeight = infoBoxHeight / playerInfoRows.length;
  for (let i = 0; i < playerInfoRows.length; i++) {
    const rowY = cursorY - 6 - (i + 1) * rowHeight;
    page.drawRectangle({
      x: gridX,
      y: rowY,
      width: gridWidth,
      height: rowHeight,
      color: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });

    // Label cell divider
    const labelWidth = 140;
    page.drawRectangle({
      x: gridX + gridWidth - labelWidth,
      y: rowY,
      width: labelWidth,
      height: rowHeight,
      color: COLORS.softBlueBg,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });

    drawMixedLine(page, playerInfoRows[i].label, assets, {
      xRight: gridX + gridWidth - 6,
      y: rowY + 5.5,
      size: 7.5,
      bold: true,
      color: COLORS.medicalBlue,
    });

    drawMixedLine(page, playerInfoRows[i].value, assets, {
      xRight: gridX + gridWidth - labelWidth - 8,
      y: rowY + 5.5,
      size: 8,
      color: COLORS.textDark,
    });
  }

  // SECTION B: BLANK MEDICAL EXAMINATION TABLE (NEVER AUTO-FILLED)
  cursorY = cursorY - infoBoxHeight - 18;
  cursorY = drawSectionHeaderBar(
    page,
    assets,
    cursorY,
    'ثانياً: جدول الفحوصات الطبية (تُترك فارغة ويُملأ بمعرفة الطبيب المختص)',
    margin,
  );

  cursorY -= 4;
  // Table column headers (RTL: Examination | Clinical Notes | Result)
  const colResultW = 110;
  const colNotesW = 245;
  const colExamW = contentWidth - colResultW - colNotesW;
  const tableHeaderH = 22;

  const colExamX = margin + colResultW + colNotesW;
  const colNotesX = margin + colResultW;
  const colResultX = margin;

  page.drawRectangle({
    x: colExamX,
    y: cursorY - tableHeaderH,
    width: colExamW,
    height: tableHeaderH,
    color: COLORS.headerBand,
    borderColor: COLORS.border,
    borderWidth: 0.7,
  });
  page.drawRectangle({
    x: colNotesX,
    y: cursorY - tableHeaderH,
    width: colNotesW,
    height: tableHeaderH,
    color: COLORS.headerBand,
    borderColor: COLORS.border,
    borderWidth: 0.7,
  });
  page.drawRectangle({
    x: colResultX,
    y: cursorY - tableHeaderH,
    width: colResultW,
    height: tableHeaderH,
    color: COLORS.headerBand,
    borderColor: COLORS.border,
    borderWidth: 0.7,
  });

  drawMixedLine(page, 'نوع الفحص الطبي', assets, {
    xRight: colExamX + colExamW - 8,
    y: cursorY - 14.5,
    size: 8.5,
    bold: true,
    color: COLORS.medicalBlue,
  });
  drawMixedLine(page, 'الملاحظات والتفاصيل الإكلينيكية', assets, {
    xRight: colNotesX + colNotesW - 8,
    y: cursorY - 14.5,
    size: 8.5,
    bold: true,
    color: COLORS.medicalBlue,
  });
  drawMixedLine(page, 'النتيجة', assets, {
    xCenter: colResultX + colResultW / 2,
    y: cursorY - 14.5,
    size: 8.5,
    bold: true,
    color: COLORS.medicalBlue,
  });

  cursorY -= tableHeaderH;

  const examRows: Array<{ title: string; subtitle: string; height: number }> = isLevel3
    ? [
        {
          title: 'التاريخ المرضي للاعب والعائلة والكشف الإكلينيكي',
          subtitle: 'Medical & Family History / Clinical Exam',
          height: 44,
        },
        { title: 'فحص الباطنة (الكشف الباطني)', subtitle: 'Internal Medicine Examination', height: 42 },
        {
          title: 'فحص القلب الرياضي: رسم القلب الكهربائي (ECG)',
          subtitle: 'Sports Cardiology / Electrocardiogram',
          height: 44,
        },
        {
          title: 'موجات صوتية على القلب (Echo)',
          subtitle: 'Echocardiography (Level 3 Mandatory)',
          height: 44,
        },
        { title: 'المعمل (صورة دم كاملة - CBC)', subtitle: 'Laboratory Complete Blood Count', height: 44 },
        {
          title: 'توصيات الطبيب وملاحظات إضافية',
          subtitle: 'Additional Notes & Recommendations',
          height: 50,
        },
      ]
    : [
        {
          title: 'التاريخ المرضي للاعب والعائلة والكشف الإكلينيكي',
          subtitle: 'Medical & Family History / Clinical Exam',
          height: 50,
        },
        { title: 'فحص الباطنة (الكشف الباطني)', subtitle: 'Internal Medicine Examination', height: 50 },
        {
          title: 'فحص القلب الرياضي: رسم القلب الكهربائي (ECG)',
          subtitle: 'Sports Cardiology / Electrocardiogram',
          height: 52,
        },
        { title: 'المعمل (صورة دم كاملة - CBC)', subtitle: 'Laboratory Complete Blood Count', height: 52 },
        {
          title: 'توصيات الطبيب وملاحظات إضافية',
          subtitle: 'Additional Notes & Recommendations',
          height: 64,
        },
      ];

  for (let i = 0; i < examRows.length; i++) {
    const row = examRows[i];
    const rowY = cursorY - row.height;
    const bg = i % 2 === 0 ? COLORS.white : COLORS.lightRowBg;

    page.drawRectangle({
      x: colExamX,
      y: rowY,
      width: colExamW,
      height: row.height,
      color: COLORS.softBlueBg,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });
    page.drawRectangle({
      x: colNotesX,
      y: rowY,
      width: colNotesW,
      height: row.height,
      color: bg,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });
    page.drawRectangle({
      x: colResultX,
      y: rowY,
      width: colResultW,
      height: row.height,
      color: bg,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });

    drawMixedLine(page, row.title, assets, {
      xRight: colExamX + colExamW - 8,
      y: cursorY - 17,
      size: 8.5,
      bold: true,
      color: COLORS.textDark,
    });
    drawMixedLine(page, row.subtitle, assets, {
      xRight: colExamX + colExamW - 8,
      y: cursorY - 31,
      size: 7.2,
      color: COLORS.textMuted,
    });

    cursorY = rowY;
  }

  // Blank Medical Fitness Decision Row (NEVER checked by system)
  const decisionH = 34;
  cursorY -= decisionH;
  page.drawRectangle({
    x: margin,
    y: cursorY,
    width: contentWidth,
    height: decisionH,
    color: COLORS.softBlueBg,
    borderColor: COLORS.medicalBlue,
    borderWidth: 0.8,
  });

  drawMixedLine(page, 'القرار الطبي النهائي (يُحدد يدوياً):', assets, {
    xRight: rightX - 10,
    y: cursorY + 13,
    size: 8.5,
    bold: true,
    color: COLORS.medicalBlue,
  });

  const decisionOpts = [
    { label: 'لائق لممارسة النشاط الرياضي', xBox: 350 },
    { label: 'غير لائق مؤقتاً / نهائياً', xBox: 215 },
    { label: 'استكمال فحوصات', xBox: 112 },
  ];
  for (const opt of decisionOpts) {
    drawVectorCheckbox(page, opt.xBox, cursorY + 12, false, 9);
    drawMixedLine(page, opt.label, assets, {
      xRight: opt.xBox - 5,
      y: cursorY + 13,
      size: 8,
      color: COLORS.textDark,
    });
  }

  // SECTION C: BLANK SIGNATURES & COMPANY STAMP AREA (NEVER FILLED BY SYSTEM)
  cursorY -= 12;
  cursorY = drawSectionHeaderBar(
    page,
    assets,
    cursorY,
    'ثالثاً: الاعتمادات الطبية والتوقيعات والأختام (تُترك فارغة للاعتماد الفعلي)',
    margin,
  );

  const sigBoxH = 88;
  const sigBoxW = (contentWidth - 18) / 4;
  const sigTitles = [
    { ar: 'توقيع طبيب الباطنة والقلب', en: 'Cardiologist & Internal Med.' },
    { ar: 'توقيع المدير الطبي', en: 'Medical Director Signature' },
    { ar: 'خاتم شركة MEDCALL', en: 'Company Official Stamp' },
    { ar: 'اعتماد وختم الجهة الإدارية', en: 'Admin Approval & Stamp' },
  ];

  const sigY = cursorY - sigBoxH - 6;
  for (let i = 0; i < 4; i++) {
    // Arrange RTL: slot 0 on rightmost
    const bx = rightX - (i + 1) * sigBoxW - i * 6;
    page.drawRectangle({
      x: bx,
      y: sigY,
      width: sigBoxW,
      height: sigBoxH,
      color: COLORS.white,
      borderColor: COLORS.border,
      borderWidth: 0.7,
    });
    page.drawRectangle({
      x: bx,
      y: sigY + sigBoxH - 28,
      width: sigBoxW,
      height: 28,
      color: COLORS.lightRowBg,
      borderColor: COLORS.border,
      borderWidth: 0.7,
    });
    drawMixedLine(page, sigTitles[i].ar, assets, {
      xCenter: bx + sigBoxW / 2,
      y: sigY + sigBoxH - 12,
      size: 7.2,
      bold: true,
      color: COLORS.textDark,
    });
    drawMixedLine(page, sigTitles[i].en, assets, {
      xCenter: bx + sigBoxW / 2,
      y: sigY + sigBoxH - 23,
      size: 6.5,
      color: COLORS.textMuted,
    });
    page.drawLine({
      start: { x: bx + 12, y: sigY + 18 },
      end: { x: bx + sigBoxW - 12, y: sigY + 18 },
      thickness: 0.6,
      color: COLORS.border,
    });
  }
}

function drawQuestionYesNoBox(
  page: PDFPage,
  assets: EmbeddedPdfAssets,
  options: {
    xRight: number;
    y: number;
    width: number;
    label: string;
    value: boolean | null;
    details?: string;
    rowBg: ReturnType<typeof rgb>;
    compact?: boolean;
  },
): number {
  const cleanDetails = (options.details ?? '').trim();
  const textMaxW = options.width - 115;
  const wrappedLabel = options.label;
  const hasDetails = options.value === true && cleanDetails.length > 0;
  const baseH = options.compact ? 14.5 : 15.8;
  const rowH = hasDetails ? (options.compact ? 23.5 : 26) : baseH;

  const boxLeft = options.xRight - options.width;
  const rowBottom = options.y - rowH;

  page.drawRectangle({
    x: boxLeft,
    y: rowBottom,
    width: options.width,
    height: rowH,
    color: options.rowBg,
    borderColor: COLORS.border,
    borderWidth: 0.45,
  });

  // Checkboxes on left side of row
  const yesCheckX = boxLeft + 52;
  const noCheckX = boxLeft + 16;
  const checkY = options.y - 11;

  drawVectorCheckbox(page, yesCheckX, checkY, options.value === true, 7.2);
  drawMixedLine(page, 'نعم', assets, {
    xRight: yesCheckX - 3,
    y: checkY + 0.8,
    size: 7,
    bold: options.value === true,
    color: COLORS.textDark,
  });

  drawVectorCheckbox(page, noCheckX, checkY, options.value === false, 7.2);
  drawMixedLine(page, 'لا', assets, {
    xRight: noCheckX - 3,
    y: checkY + 0.8,
    size: 7,
    bold: options.value === false,
    color: COLORS.textDark,
  });

  // Question label on right
  drawWrappedRtlParagraph(page, wrappedLabel, assets, {
    xRight: options.xRight - 6,
    yStart: options.y - 10,
    maxWidth: textMaxW,
    size: 7.2,
    lineHeight: 9,
    maxLines: 1,
    color: COLORS.textDark,
  });

  if (hasDetails) {
    drawWrappedRtlParagraph(page, `التفاصيل: ${cleanDetails}`, assets, {
      xRight: options.xRight - 10,
      yStart: options.y - (options.compact ? 20 : 21.5),
      maxWidth: options.width - 20,
      size: 6.8,
      lineHeight: 8.5,
      maxLines: 1,
      color: COLORS.medicalBlue,
    });
  }

  return rowBottom;
}

function drawMedicalQuestionnairePage(
  pdfDoc: PDFDocument,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
  generatedAtIso: string,
): void {
  const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  const margin = 30;
  const contentWidth = A4_WIDTH - margin * 2;
  const rightX = A4_WIDTH - margin;

  drawPageHeaderAndFooter(page, assets, {
    pageNumber: 2,
    titleAr: 'نموذج الاستبيان الطبي للاعبين',
    booking,
    generatedAtIso,
  });

  const q = booking.questionnaire;
  const answers = normalizeQuestionnaireAnswers(q?.answers ?? {});

  const mh = answers.medical_history;
  const cv = answers.cardiovascular;
  const rp = answers.respiratory;
  const ms = answers.musculoskeletal;
  const nv = answers.nervous;
  const ls = answers.lifestyle;

  const mhRows = [
    { label: 'أمراض مزمنة (السكري، الضغط، القلب، الغدة، إلخ)', val: mh.chronic_disease, details: mh.chronic_disease_details },
    { label: 'عمليات جراحية سابقة أو دخول المستشفى', val: mh.previous_surgery, details: mh.previous_surgery_details },
    { label: 'أدوية منتظمة يتناولها اللاعب حالياً', val: mh.regular_medications, details: mh.regular_medications_details },
    { label: 'حساسية تجاه أدوية أو أطعمة أو مواد', val: mh.allergies, details: mh.allergies_details },
  ];
  const cardioRespRows: Array<{ label: string; val: boolean | null; details?: string }> = [
    { label: 'ألم أو ضغط بالصدر أثناء ممارسة الرياضة أو بعدها', val: cv.chest_pain },
    { label: 'إغماء أو دوخة شديدة أثناء التمرين أو المجهود البدني', val: cv.fainting_dizziness },
    { label: 'خفقان سريع أو عدم انتظام ضربات القلب', val: cv.palpitations },
    { label: 'تاريخ عائلي لوفاة قلبية مفاجئة أو أمراض قلب وراثية', val: cv.family_sudden_death, details: cv.details },
    { label: 'ضيق تنفس غير معتاد أثناء الجهد البدني', val: rp.shortness_of_breath },
    { label: 'الربو أو حساسية الصدر أو استخدام بخاخات موسعة للشعب', val: rp.asthma_or_inhaler, details: rp.details },
  ];
  const msRows = [
    {
      label: 'إصابات سابقة (كسور أو التواء أو تمزق أربطة أو إصابات عضلية)',
      val: ms.previous_fracture_or_tear,
      details: ms.previous_fracture_or_tear_details,
    },
    {
      label: 'تقييد حركة المفصل أو عدم ثبات أو منع سابق من اللعب',
      val: ms.restricted_movement,
      details: ms.details,
    },
  ];
  const neuroLifeRows: Array<{ label: string; val: boolean | null; details?: string }> = [
    { label: 'ارتجاج مخ سابق أو إصابة رأس أفقدت الوعي أو التركيز', val: nv.concussion_or_head_injury },
    { label: 'نوبات تشنجات عصبية أو تنميل أو ضعف مفاجئ بالأطراف', val: nv.seizures_or_numbness },
    { label: 'نوبات صداع نصفي شديدة متكررة', val: nv.severe_migraines, details: nv.details },
    { label: 'نظام غذائي متوازن ومنتظم مع التدريب', val: ls.balanced_nutrition },
    { label: 'تناول مكملات غذائية أو فيتامينات رياضية', val: ls.supplements_used, details: ls.supplements_details },
    { label: 'التدخين أو استخدام منتجات التبغ', val: ls.smoking },
  ];

  const positiveDetailsCount = [...mhRows, ...cardioRespRows, ...msRows, ...neuroLifeRows].filter(
    (r) => r.val === true && (r.details ?? '').trim().length > 0,
  ).length;
  const compactMode = positiveDetailsCount > 4;
  const sectionHeaderH = 16;
  const sectionGap = compactMode ? 4 : 5.5;

  // SECTION 1: BASIC INFORMATION (4 compact 2-column rows)
  let y = drawSectionHeaderBar(page, assets, A4_HEIGHT - 102, '١. البيانات الأساسية للاعب', margin, sectionHeaderH);
  y -= 2;

  const guardianDisplay = booking.player.guardian_name
    ? `${booking.player.guardian_name} (${RELATIONSHIP_LABELS_AR[booking.player.guardian_relationship ?? ''] ?? booking.player.guardian_relationship ?? ''}) - ${booking.player.guardian_phone ?? ''}`
    : 'غير مطلوب / لا ينطبق';

  const basicPairs: Array<[string, string, string, string]> = [
    [
      'اسم اللاعب',
      booking.player.full_name,
      'الميلاد والعمر',
      `${booking.player.date_of_birth} (${booking.age_at_examination} سنة)`,
    ],
    [
      'النوع والرياضة',
      `${GENDER_LABELS_AR[booking.player.gender as PlayerGender] ?? booking.player.gender} — ${booking.sport.sport_name_ar}`,
      'المستوى الرياضي',
      LEVEL_LABELS_AR[booking.sports_level as SportsLevel] ?? booking.sports_level,
    ],
    [
      'النادي / الجهة',
      booking.club.club_name,
      'تاريخ الفحص',
      `${booking.session.session_date} (${booking.booking_reference})`,
    ],
    [
      'ولي الأمر',
      guardianDisplay,
      'رقم الهاتف',
      booking.player.phone,
    ],
  ];

  const halfW = contentWidth / 2;
  const basicRowH = 15;
  for (let i = 0; i < basicPairs.length; i++) {
    const rowBottom = y - basicRowH;
    const [l1, v1, l2, v2] = basicPairs[i];

    page.drawRectangle({
      x: margin + halfW,
      y: rowBottom,
      width: halfW,
      height: basicRowH,
      color: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      borderColor: COLORS.border,
      borderWidth: 0.45,
    });
    page.drawRectangle({
      x: margin,
      y: rowBottom,
      width: halfW,
      height: basicRowH,
      color: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      borderColor: COLORS.border,
      borderWidth: 0.45,
    });

    drawMixedLine(page, `${l1}:`, assets, {
      xRight: rightX - 5,
      y: rowBottom + 4.5,
      size: 6.9,
      bold: true,
      color: COLORS.medicalBlue,
    });
    drawMixedLine(page, v1, assets, {
      xRight: rightX - 66,
      y: rowBottom + 4.5,
      size: 7,
      color: COLORS.textDark,
    });

    drawMixedLine(page, `${l2}:`, assets, {
      xRight: margin + halfW - 5,
      y: rowBottom + 4.5,
      size: 6.9,
      bold: true,
      color: COLORS.medicalBlue,
    });
    drawMixedLine(page, v2, assets, {
      xRight: margin + halfW - 68,
      y: rowBottom + 4.5,
      size: 7,
      color: COLORS.textDark,
    });

    y = rowBottom;
  }

  // SECTION 2: MEDICAL HISTORY
  y -= sectionGap;
  y = drawSectionHeaderBar(page, assets, y, '٢. التاريخ الطبي العام', margin, sectionHeaderH);
  y -= 1.5;

  for (let i = 0; i < mhRows.length; i++) {
    y = drawQuestionYesNoBox(page, assets, {
      xRight: rightX,
      y,
      width: contentWidth,
      label: mhRows[i].label,
      value: mhRows[i].val,
      details: mhRows[i].details,
      rowBg: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      compact: compactMode,
    });
  }

  // SECTION 3: CARDIOVASCULAR & SECTION 4: RESPIRATORY
  y -= sectionGap;
  y = drawSectionHeaderBar(page, assets, y, '٣. القلب والدورة الدموية   |   ٤. الجهاز التنفسي', margin, sectionHeaderH);
  y -= 1.5;

  for (let i = 0; i < cardioRespRows.length; i++) {
    y = drawQuestionYesNoBox(page, assets, {
      xRight: rightX,
      y,
      width: contentWidth,
      label: cardioRespRows[i].label,
      value: cardioRespRows[i].val,
      details: cardioRespRows[i].details,
      rowBg: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      compact: compactMode,
    });
  }

  // SECTION 5: MUSCULOSKELETAL
  y -= sectionGap;
  y = drawSectionHeaderBar(page, assets, y, '٥. الجهاز العضلي الهيكلي والمفاصل', margin, sectionHeaderH);
  y -= 1.5;

  const painH = 18;
  const painBottom = y - painH;
  page.drawRectangle({
    x: margin,
    y: painBottom,
    width: contentWidth,
    height: painH,
    color: COLORS.softBlueBg,
    borderColor: COLORS.border,
    borderWidth: 0.45,
  });
  drawMixedLine(page, 'مواضع الألم الحالية:', assets, {
    xRight: rightX - 6,
    y: painBottom + 5.5,
    size: 7.2,
    bold: true,
    color: COLORS.medicalBlue,
  });

  let painCursorX = rightX - 96;
  for (const code of PAIN_LOCATION_CODES) {
    const checked = ms.pain_locations.includes(code);
    drawVectorCheckbox(page, painCursorX - 10, painBottom + 5, checked, 7.2);
    const labelStr =
      code === 'OTHER' && ms.other_pain_location.trim()
        ? `أخرى (${ms.other_pain_location.trim().slice(0, 18)})`
        : PAIN_LOC_LABELS_AR[code];
    drawMixedLine(page, labelStr, assets, {
      xRight: painCursorX - 14,
      y: painBottom + 5.8,
      size: 7,
      bold: checked,
      color: COLORS.textDark,
    });
    painCursorX -= code === 'OTHER' ? 95 : 74;
  }
  y = painBottom;

  for (let i = 0; i < msRows.length; i++) {
    y = drawQuestionYesNoBox(page, assets, {
      xRight: rightX,
      y,
      width: contentWidth,
      label: msRows[i].label,
      value: msRows[i].val,
      details: msRows[i].details,
      rowBg: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      compact: compactMode,
    });
  }

  // SECTION 6: NERVOUS SYSTEM & SECTION 7: LIFESTYLE
  y -= sectionGap;
  y = drawSectionHeaderBar(page, assets, y, '٦. الجهاز العصبي   |   ٧. التغذية ونمط الحياة', margin, sectionHeaderH);
  y -= 1.5;

  for (let i = 0; i < neuroLifeRows.length; i++) {
    y = drawQuestionYesNoBox(page, assets, {
      xRight: rightX,
      y,
      width: contentWidth,
      label: neuroLifeRows[i].label,
      value: neuroLifeRows[i].val,
      details: neuroLifeRows[i].details,
      rowBg: i % 2 === 0 ? COLORS.white : COLORS.lightRowBg,
      compact: compactMode,
    });
  }

  const sleepH = 15.5;
  const sleepBottom = y - sleepH;
  page.drawRectangle({
    x: margin,
    y: sleepBottom,
    width: contentWidth,
    height: sleepH,
    color: COLORS.softBlueBg,
    borderColor: COLORS.border,
    borderWidth: 0.45,
  });
  drawMixedLine(
    page,
    `متوسط ساعات النوم اليومية المقر بها: ${ls.average_sleep_hours ?? 'غير محدد'} ساعة / يوم`,
    assets,
    {
      xRight: rightX - 6,
      y: sleepBottom + 4.5,
      size: 7.2,
      bold: true,
      color: COLORS.medicalBlue,
    },
  );
  y = sleepBottom;

  // SECTION 8: DECLARATION & SIGNATURE AREAS (strictly clamped above y=46 footer)
  y -= sectionGap;
  y = drawSectionHeaderBar(page, assets, y, 'الإقرار والموافقات والتوقيعات', margin, sectionHeaderH);
  y -= 1.5;

  const minBottomY = 46;
  const declBottom = minBottomY;
  const declH = Math.max(54, y - declBottom);
  page.drawRectangle({
    x: margin,
    y: declBottom,
    width: contentWidth,
    height: declH,
    color: COLORS.white,
    borderColor: COLORS.border,
    borderWidth: 0.7,
  });

  const acc = Boolean(q?.accuracy_declaration);
  const medC = Boolean(q?.medical_data_consent);
  const guardC = Boolean(q?.guardian_consent);

  drawVectorCheckbox(page, rightX - 16, y - 12, acc, 7.2);
  drawMixedLine(
    page,
    'أقر بصحة ودقة جميع البيانات الطبية والشخصية المسجلة أعلاه دون أي تعديل.',
    assets,
    { xRight: rightX - 22, y: y - 11, size: 7, color: COLORS.textDark },
  );

  drawVectorCheckbox(page, rightX - 16, y - 24, medC, 7.2);
  drawMixedLine(
    page,
    'موافقة الفحص الطبي وحفظ ومعالجة بيانات الاستبيان لدى شركة MEDCALL لغرض التقييم الطبي.',
    assets,
    { xRight: rightX - 22, y: y - 23, size: 7, color: COLORS.textDark },
  );

  if (booking.age_at_examination < 18 || guardC) {
    drawVectorCheckbox(page, rightX - 16, y - 36, guardC, 7.2);
    drawMixedLine(
      page,
      'موافقة ولي الأمر القانوني للاعب دون 18 عاماً على إجراء الفحص الطبي الرياضي.',
      assets,
      { xRight: rightX - 22, y: y - 35, size: 7, color: COLORS.textDark },
    );
  }

  const sigLineY = declBottom + 8;
  drawMixedLine(page, 'توقيع اللاعب / ولي الأمر: ........................................', assets, {
    xRight: rightX - 10,
    y: sigLineY,
    size: 7.2,
    color: COLORS.textDark,
  });
  drawMixedLine(page, 'تاريخ التوقيع: ........ / ........ / 202..', assets, {
    xLeft: margin + 12,
    y: sigLineY,
    size: 7.2,
    color: COLORS.textDark,
  });
}

export async function appendBookingMedicalFormPages(
  pdfDoc: PDFDocument,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
  generatedAtIso = new Date().toISOString(),
): Promise<void> {
  drawMedicalFitnessCertificatePage(pdfDoc, booking, assets, generatedAtIso);
  drawMedicalQuestionnairePage(pdfDoc, booking, assets, generatedAtIso);
}

export async function generateSingleBookingPdf(
  booking: BookingWithDetails,
  customAssets?: PdfAssetBytes,
): Promise<{ bytes: Uint8Array; fileName: string }> {
  const pdfDoc = await PDFDocument.create();
  const assets = await embedPdfAssets(pdfDoc, customAssets);
  const generatedAtIso = new Date().toISOString();

  await appendBookingMedicalFormPages(pdfDoc, booking, assets, generatedAtIso);

  const bytes = await pdfDoc.save();
  const fileName = buildSafePdfFilename(booking.player.full_name, booking.booking_reference);
  return { bytes, fileName };
}

export async function generateBatchPrintPdf(
  bookings: BookingWithDetails[],
  customAssets?: PdfAssetBytes,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const assets = await embedPdfAssets(pdfDoc, customAssets);
  const generatedAtIso = new Date().toISOString();

  for (const booking of bookings) {
    await appendBookingMedicalFormPages(pdfDoc, booking, assets, generatedAtIso);
  }

  return pdfDoc.save();
}
