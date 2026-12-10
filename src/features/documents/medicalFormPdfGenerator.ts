import { PDFDocument, type PDFPage, rgb } from 'pdf-lib';
import { normalizeQuestionnaireAnswers } from '@/features/questionnaires/questionnaireSchema';
import type { BookingWithDetails, CampaignMedicalLevel } from '@/types/domain';
import {
  type DrawTextOptions,
  type EmbeddedPdfAssets,
  type PdfAssetBytes,
  drawMixedLine,
  embedPdfAssets,
  measureMixedTextWidth,
} from './arabicPdfRenderer';

export const MEDCALL_FORM_TEMPLATE_VERSION = 'OFFICIAL-PDF-v2';

const INK_COLOR = rgb(0.05, 0.22, 0.38);
const CHECK_COLOR = rgb(0.05, 0.32, 0.52);

function splitIsoDateParts(isoDate: string | null | undefined): {
  day: string;
  month: string;
  year: string;
} {
  if (!isoDate) return { day: '', month: '', year: '' };
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { day: isoDate, month: '', year: '' };
  return { year: m[1], month: m[2], day: m[3] };
}

export function buildSafePdfFilename(
  playerName: string,
  bookingReference: string,
  usedFilenames?: Set<string>,
): string {
  const cleanedName = playerName
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 48);

  const safeRef = bookingReference.replace(/[^A-Za-z0-9_-]/g, '');
  const base = `${cleanedName || 'player'}_${safeRef || 'form'}`;

  if (!usedFilenames) {
    return `${base}.pdf`;
  }

  let candidate = `${base}.pdf`;
  let suffix = 2;
  while (usedFilenames.has(candidate)) {
    candidate = `${base}_${suffix}.pdf`;
    suffix += 1;
  }
  usedFilenames.add(candidate);
  return candidate;
}

export function buildStoragePdfPath(
  booking: Pick<BookingWithDetails, 'id' | 'booking_reference'>,
): string {
  const safeRef = booking.booking_reference.replace(/[^A-Za-z0-9_-]/g, '');
  return `bookings/${booking.id}/${safeRef || 'medical_form'}_${MEDCALL_FORM_TEMPLATE_VERSION}.pdf`;
}

/**
 * Draws mixed Arabic/Latin text auto-shrunk between `maxSize` and `minSize` to fit `maxWidth`
 * so long names/details never overflow adjacent labels on the official form.
 */
function drawFittedField(
  page: PDFPage,
  rawText: string | null | undefined,
  assets: EmbeddedPdfAssets,
  options: Omit<DrawTextOptions, 'size'> & {
    maxWidth: number;
    maxSize?: number;
    minSize?: number;
  },
): void {
  const clean = (rawText ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return;

  const maxSize = options.maxSize ?? 9.5;
  const minSize = options.minSize ?? 6.2;
  const arabicFont = options.bold ? assets.kufiBold : assets.kufiRegular;
  const latinFont = options.bold ? assets.sansBold : assets.sansRegular;

  let chosenSize = maxSize;
  while (chosenSize > minSize) {
    const w = measureMixedTextWidth(clean, chosenSize, arabicFont, latinFont);
    if (w <= options.maxWidth) break;
    chosenSize = Math.max(minSize, Number((chosenSize - 0.4).toFixed(2)));
  }

  let finalText = clean;
  if (measureMixedTextWidth(finalText, chosenSize, arabicFont, latinFont) > options.maxWidth) {
    while (
      finalText.length > 1 &&
      measureMixedTextWidth(`${finalText}…`, chosenSize, arabicFont, latinFont) > options.maxWidth
    ) {
      finalText = finalText.slice(0, -1).trimEnd();
    }
    finalText = `${finalText}…`;
  }

  drawMixedLine(page, finalText, assets, {
    ...options,
    size: chosenSize,
    color: options.color ?? INK_COLOR,
  });
}

/**
 * Stamps a crisp vector checkmark directly inside an existing `☐` glyph square
 * on `questionnaire.pdf` without modifying or covering the original square border.
 *
 * Measured geometry on `questionnaire.pdf` (612 x 792):
 * For a `☐` word starting at `boxXMin` on a line whose `pdfY` (`792 - yMax`) is `linePdfY`,
 * the drawn square outline spans `x = [boxXMin + 0.6 .. boxXMin + 7.6]` and
 * `y = [linePdfY + 3.0 .. linePdfY + 10.5]`.
 */
function stampCheckInBox(page: PDFPage, boxXMin: number, linePdfY: number): void {
  const x0 = boxXMin + 0.6;
  const y0 = linePdfY + 3.0;
  const w = 7.0;
  const h = 7.5;

  page.drawLine({
    start: { x: x0 + w * 0.18, y: y0 + h * 0.5 },
    end: { x: x0 + w * 0.43, y: y0 + h * 0.2 },
    thickness: 1.45,
    color: CHECK_COLOR,
  });
  page.drawLine({
    start: { x: x0 + w * 0.43, y: y0 + h * 0.2 },
    end: { x: x0 + w * 0.86, y: y0 + h * 0.84 },
    thickness: 1.45,
    color: CHECK_COLOR,
  });
}

function stampYesNoPair(
  page: PDFPage,
  val: boolean | null,
  noBoxXMin: number,
  yesBoxXMin: number,
  linePdfY: number,
): void {
  if (val === false) {
    stampCheckInBox(page, noBoxXMin, linePdfY);
  } else if (val === true) {
    stampCheckInBox(page, yesBoxXMin, linePdfY);
  }
}

/**
 * Page 1: Exact official Ministry + MEDCALL Certificate PDF (`level_2.pdf` or `level_3.pdf`).
 * Only fills player header fields; clinical examination table, fitness decision `(     )`,
 * doctor/director signatures, and stamps remain 100% untouched and blank.
 */
function stampCertificatePage1(
  page: PDFPage,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
): void {
  const examDate = splitIsoDateParts(booking.session.session_date);
  const sportLabel = booking.sport.sport_name_ar || booking.sport.sport_name_en;
  const ageLabel = `${booking.age_at_examination} سنة`;

  // 1. Rounded box next to "رقم الملف الطبي": x=[215..328], pdfY=[579..603]
  drawFittedField(page, booking.booking_reference, assets, {
    xCenter: 271.5,
    y: 587.5,
    maxWidth: 104,
    maxSize: 9.5,
    minSize: 7,
    bold: true,
  });

  // 2. Row 1 (dots at pdfY ≈ 560.5 -> baseline y = 562.5):
  //    "أسم اللاعب /" dots=[305.6..511.8] | "اللعبه /" dots=[141.4..265.8]
  drawFittedField(page, booking.player.full_name, assets, {
    xRight: 508,
    y: 562.5,
    maxWidth: 200,
    maxSize: 10.5,
    minSize: 7.5,
    bold: true,
  });
  drawFittedField(page, sportLabel, assets, {
    xRight: 263,
    y: 562.5,
    maxWidth: 120,
    maxSize: 10,
    minSize: 7.5,
    bold: true,
  });

  // 3. Row 2 (dots at pdfY ≈ 532.0 -> baseline y = 534.0):
  //    "الرقم القومى /" dots=[305.4..507.5] | "العمر /" dots=[138.1..266.5]
  drawFittedField(page, booking.player.identity_document_number, assets, {
    xRight: 503,
    y: 534.0,
    maxWidth: 196,
    maxSize: 10.5,
    minSize: 8,
    bold: true,
  });
  drawFittedField(page, ageLabel, assets, {
    xRight: 263,
    y: 534.0,
    maxWidth: 122,
    maxSize: 10,
    minSize: 8,
    bold: true,
  });

  // 4. Row 3 (dots at pdfY ≈ 503.4 -> baseline y = 505.5):
  //    "الجهه التابع لها /" dots=[304.7..502.9] | "تاريخ الفحص: .... / .... / ........."
  drawFittedField(page, booking.club.club_name, assets, {
    xRight: 499,
    y: 505.5,
    maxWidth: 192,
    maxSize: 10,
    minSize: 7.5,
    bold: true,
  });

  // Exam date segments: DD in [214.9..230.5], MM in [187.8..203.4], YYYY in [141.2..176.0]
  if (examDate.day) {
    drawFittedField(page, examDate.day, assets, {
      xCenter: 222.7,
      y: 505.5,
      maxWidth: 16,
      maxSize: 9.5,
      bold: true,
    });
  }
  if (examDate.month) {
    drawFittedField(page, examDate.month, assets, {
      xCenter: 195.6,
      y: 505.5,
      maxWidth: 16,
      maxSize: 9.5,
      bold: true,
    });
  }
  if (examDate.year) {
    drawFittedField(page, examDate.year, assets, {
      xCenter: 158.6,
      y: 505.5,
      maxWidth: 34,
      maxSize: 9.5,
      bold: true,
    });
  }
}

/**
 * Page 2: Exact official MEDCALL Athlete Medical Questionnaire PDF (`questionnaire.pdf`).
 * Fills all basic data blanks, all checkboxes (`☐`), detail lines (`____________`),
 * and pre-fills player name & date on the bottom declaration (leaving signature blank).
 */
function stampQuestionnairePage2(
  page: PDFPage,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
): void {
  const a = normalizeQuestionnaireAnswers(booking.questionnaire?.answers);
  const dob = splitIsoDateParts(booking.player.date_of_birth);
  const examDate = splitIsoDateParts(booking.session.session_date);
  const sportLabel = booking.sport.sport_name_ar || booking.sport.sport_name_en;

  // =========================================================================
  // أولاً: البيانات الأساسية
  // =========================================================================

  // Row 1 (linePdfY = 643.5 -> baseline y = 646.2)
  // اسم اللاعب [403.1..476.5]
  drawFittedField(page, booking.player.full_name, assets, {
    xRight: 476.5,
    y: 646.2,
    maxWidth: 74,
    maxSize: 8.2,
    minSize: 4.8,
    bold: true,
  });
  // تاريخ الميلاد ____/____/____ [273.3..352.9] -> DD [328..352], MM [301..325], YYYY [274..298]
  if (dob.day) {
    drawFittedField(page, dob.day, assets, {
      xCenter: 340.5,
      y: 646.2,
      maxWidth: 22,
      maxSize: 8.2,
      bold: true,
    });
  }
  if (dob.month) {
    drawFittedField(page, dob.month, assets, {
      xCenter: 313.0,
      y: 646.2,
      maxWidth: 22,
      maxSize: 8.2,
      bold: true,
    });
  }
  if (dob.year) {
    drawFittedField(page, dob.year, assets, {
      xCenter: 285.5,
      y: 646.2,
      maxWidth: 24,
      maxSize: 7.8,
      bold: true,
    });
  }
  // السن [211.1..247.9]
  drawFittedField(page, `${booking.age_at_examination}`, assets, {
    xCenter: 229.5,
    y: 646.2,
    maxWidth: 34,
    maxSize: 8.5,
    bold: true,
  });
  // الجنس: ذكر boxXMin=174.9 | أنثى boxXMin=143.9
  if (booking.player.gender === 'MALE') {
    stampCheckInBox(page, 174.9, 643.5);
  } else if (booking.player.gender === 'FEMALE') {
    stampCheckInBox(page, 143.9, 643.5);
  }

  // Row 2 (linePdfY = 620.9 -> baseline y = 623.6)
  // الرياضة [414.2..487.7] | النادي/الأكاديمية [281.5..354.8] (empty margin to left allows up to 140pt)
  drawFittedField(page, sportLabel, assets, {
    xRight: 486,
    y: 623.6,
    maxWidth: 71,
    maxSize: 8.2,
    minSize: 6.0,
    bold: true,
  });
  drawFittedField(page, booking.club.club_name, assets, {
    xRight: 353,
    y: 623.6,
    maxWidth: 130,
    maxSize: 8.2,
    minSize: 6.0,
    bold: true,
  });

  // Row 3 (linePdfY = 598.3 -> baseline y = 601.0)
  // مستوى اللعب: ترفيهي=464.4 | تنافسي=422.4 | احترافي=384.8
  if (booking.sports_level === 'RECREATIONAL') {
    stampCheckInBox(page, 464.4, 598.3);
  } else if (booking.sports_level === 'COMPETITIVE') {
    stampCheckInBox(page, 422.4, 598.3);
  } else if (booking.sports_level === 'PROFESSIONAL') {
    stampCheckInBox(page, 384.8, 598.3);
  }
  // تاريخ الفحص ____/____/____ [217.7..297.3] -> DD [273..297], MM [246..270], YYYY [218..243]
  if (examDate.day) {
    drawFittedField(page, examDate.day, assets, {
      xCenter: 285.0,
      y: 601.0,
      maxWidth: 22,
      maxSize: 8.2,
      bold: true,
    });
  }
  if (examDate.month) {
    drawFittedField(page, examDate.month, assets, {
      xCenter: 257.5,
      y: 601.0,
      maxWidth: 22,
      maxSize: 8.2,
      bold: true,
    });
  }
  if (examDate.year) {
    drawFittedField(page, examDate.year, assets, {
      xCenter: 230.0,
      y: 601.0,
      maxWidth: 24,
      maxSize: 7.8,
      bold: true,
    });
  }

  // Row 4 (linePdfY = 575.6 -> baseline y = 578.3)
  // اسم ولي الأمر [390.3..463.7] | رقم الهاتف [275.9..349.3]
  const guardianDisplay = booking.player.guardian_name?.trim() || '—';
  const contactPhone =
    booking.player.phone?.trim() || booking.player.guardian_phone?.trim() || '';
  drawFittedField(page, guardianDisplay, assets, {
    xRight: 462,
    y: 578.3,
    maxWidth: 71,
    maxSize: 8.0,
    minSize: 5.8,
    bold: true,
  });
  drawFittedField(page, contactPhone, assets, {
    xCenter: 312.6,
    y: 578.3,
    maxWidth: 72,
    maxSize: 8.2,
    minSize: 6.2,
    bold: true,
  });

  // =========================================================================
  // ثانياً: التاريخ المرضي
  // =========================================================================
  const mh = a.medical_history;

  // 1. أمراض مزمنة (linePdfY = 528.8): لا=423.6, نعم=398.9, blank=[311.6..385.0] (extends left if needed)
  stampYesNoPair(page, mh.chronic_disease, 423.6, 398.9, 528.8);
  if (mh.chronic_disease && mh.chronic_disease_details.trim()) {
    drawFittedField(page, mh.chronic_disease_details, assets, {
      xRight: 383,
      y: 531.5,
      maxWidth: 220,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // 2. عمليات/دخول مستشفى (linePdfY = 512.0): لا=394.3, نعم=369.6, blank=[282.4..355.9]
  stampYesNoPair(page, mh.previous_surgery, 394.3, 369.6, 512.0);
  if (mh.previous_surgery && mh.previous_surgery_details.trim()) {
    drawFittedField(page, mh.previous_surgery_details, assets, {
      xRight: 354,
      y: 514.7,
      maxWidth: 200,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // 3. حساسية (linePdfY = 495.0): لا=447.0, نعم=422.3, blank=[335.0..408.4]
  stampYesNoPair(page, mh.allergies, 447.0, 422.3, 495.0);
  if (mh.allergies && mh.allergies_details.trim()) {
    drawFittedField(page, mh.allergies_details, assets, {
      xRight: 406,
      y: 497.7,
      maxWidth: 240,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // 4. أدوية منتظمة (linePdfY = 478.2): لا=428.6, نعم=403.9, blank=[316.8..390.1]
  stampYesNoPair(page, mh.regular_medications, 428.6, 403.9, 478.2);
  if (mh.regular_medications && mh.regular_medications_details.trim()) {
    drawFittedField(page, mh.regular_medications_details, assets, {
      xRight: 388,
      y: 480.9,
      maxWidth: 225,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // =========================================================================
  // ثالثاً: القلب والدورة الدموية
  // =========================================================================
  const cv = a.cardiovascular;

  // Row 1 (linePdfY = 428.8): ألم صدر | نهجان | دوخة/إغماء | خفقان
  stampYesNoPair(page, cv.chest_pain, 444.0, 422.5, 428.8);
  stampYesNoPair(page, cv.exertional_dyspnea, 366.1, 344.5, 428.8);
  stampYesNoPair(page, cv.fainting_dizziness, 268.1, 246.7, 428.8);
  stampYesNoPair(page, cv.palpitations, 191.4, 169.8, 428.8);

  // Row 2 (linePdfY = 412.0): تشخيص قلب/ضغط لا=405.3, نعم=380.7, blank=[293.5..366.9]
  stampYesNoPair(page, cv.heart_or_bp_diagnosis, 405.3, 380.7, 412.0);
  if (cv.heart_or_bp_diagnosis && cv.heart_or_bp_details.trim()) {
    drawFittedField(page, cv.heart_or_bp_details, assets, {
      xRight: 365,
      y: 414.7,
      maxWidth: 210,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // Row 3 (linePdfY = 395.1): تاريخ عائلي مفاجئ لا=406.9, نعم=382.1, blank=[294.8..368.2]
  stampYesNoPair(page, cv.family_sudden_death, 406.9, 382.1, 395.1);
  if (cv.family_sudden_death && cv.family_sudden_death_details.trim()) {
    drawFittedField(page, cv.family_sudden_death_details, assets, {
      xRight: 366,
      y: 397.8,
      maxWidth: 210,
      maxSize: 7.8,
      minSize: 6.0,
    });
  }

  // =========================================================================
  // رابعاً: الجهاز التنفسي
  // =========================================================================
  const rp = a.respiratory;

  // Row 1 (linePdfY = 345.6): ربو/حساسية صدر | صفير/كحة مع التمرين
  stampYesNoPair(page, rp.asthma_or_chest_allergy, 409.5, 388.0, 345.6);
  stampYesNoPair(page, rp.wheezing_or_cough, 274.2, 252.7, 345.6);

  // Row 2 (linePdfY = 328.8): بخاخات تنفسية
  stampYesNoPair(page, rp.respiratory_inhalers, 422.5, 401.0, 328.8);

  // =========================================================================
  // خامساً: الجهاز العضلي والعظمي
  // =========================================================================
  const ms = a.musculoskeletal;

  // Row 1 (linePdfY = 279.4): كسور | التواءات | إصابات عضلية
  stampYesNoPair(page, ms.fractures, 453.5, 431.9, 279.4);
  stampYesNoPair(page, ms.sprains, 367.6, 346.0, 279.4);
  stampYesNoPair(page, ms.muscle_injuries, 256.4, 234.8, 279.4);

  // Row 2 (linePdfY = 262.5): ألم حالي : ركبة=445.4, كاحل=410.1, ظهر=376.3, كتف=344.6, أخرى=313.3 + [240.8..289.7]
  if (ms.pain_locations.includes('KNEE')) stampCheckInBox(page, 445.4, 262.5);
  if (ms.pain_locations.includes('ANKLE')) stampCheckInBox(page, 410.1, 262.5);
  if (ms.pain_locations.includes('BACK')) stampCheckInBox(page, 376.3, 262.5);
  if (ms.pain_locations.includes('SHOULDER')) stampCheckInBox(page, 344.6, 262.5);
  if (ms.pain_locations.includes('OTHER')) {
    stampCheckInBox(page, 313.3, 262.5);
    if (ms.other_pain_location.trim()) {
      drawFittedField(page, ms.other_pain_location, assets, {
        xRight: 288,
        y: 265.2,
        maxWidth: 140,
        maxSize: 7.8,
        minSize: 6.0,
      });
    }
  }

  // Row 3 (linePdfY = 245.6): منع سابق من اللعب لا=406.1, نعم=384.4
  stampYesNoPair(page, ms.previous_play_restriction, 406.1, 384.4, 245.6);

  // =========================================================================
  // سادساً: الجهاز العصبي
  // =========================================================================
  const nv = a.nervous;

  // Row 1 (linePdfY = 196.2): ارتجاج بالمخ | فقدان وعي/تشنجات
  stampYesNoPair(page, nv.concussion_or_head_injury, 428.3, 406.7, 196.2);
  stampYesNoPair(page, nv.seizures_or_loss_of_consciousness, 303.2, 281.6, 196.2);

  // =========================================================================
  // سابعاً: نمط الحياة
  // =========================================================================
  const ls = a.lifestyle;

  // Row 1 (linePdfY = 148.9): إجهاد/فقدان وزن لا=415.4, نعم=393.8 | ساعات النوم:________ [275.6..314]
  stampYesNoPair(page, ls.fatigue_or_weight_loss, 415.4, 393.8, 148.9);
  if (ls.average_sleep_hours !== null) {
    drawFittedField(page, `${ls.average_sleep_hours}`, assets, {
      xCenter: 294.5,
      y: 151.6,
      maxWidth: 36,
      maxSize: 8.5,
      bold: true,
    });
  }

  // Row 2 (linePdfY = 132.1): تغذية مناسبة : نعم=431.0, لا=401.6, أحياناً=380.0
  if (ls.nutrition_quality === 'YES') {
    stampCheckInBox(page, 431.0, 132.1);
  } else if (ls.nutrition_quality === 'NO') {
    stampCheckInBox(page, 401.6, 132.1);
  } else if (ls.nutrition_quality === 'SOMETIMES') {
    stampCheckInBox(page, 380.0, 132.1);
  }

  // =========================================================================
  // إقرار (linePdfY = 69.2 -> baseline y = 71.8):
  // الاسم:__________ [447.2..502] | التوقيع:____________ (LEAVE BLANK) | التاريخ:________________ [235.8..324]
  // =========================================================================
  drawFittedField(page, booking.player.full_name, assets, {
    xRight: 503.5,
    y: 71.8,
    maxWidth: 56.5,
    maxSize: 7.5,
    minSize: 4.5,
    bold: true,
  });

  if (examDate.day && examDate.month && examDate.year) {
    drawFittedField(page, `${examDate.day} / ${examDate.month} / ${examDate.year}`, assets, {
      xCenter: 280.0,
      y: 71.8,
      maxWidth: 85,
      maxSize: 8.2,
      bold: true,
    });
  }
}

export async function appendBookingMedicalFormPages(
  pdfDoc: PDFDocument,
  booking: BookingWithDetails,
  assets: EmbeddedPdfAssets,
  _generatedAtIso = new Date().toISOString(),
): Promise<void> {
  const medicalLevel: CampaignMedicalLevel =
    booking.campaign.medical_level === 'LEVEL_3' ? 'LEVEL_3' : 'LEVEL_2';

  const certSourceDoc = medicalLevel === 'LEVEL_3' ? assets.level3Doc : assets.level2Doc;
  const [certPage] = await pdfDoc.copyPages(certSourceDoc, [0]);
  pdfDoc.addPage(certPage);
  stampCertificatePage1(certPage, booking, assets);

  const [questionnairePage] = await pdfDoc.copyPages(assets.questionnaireDoc, [0]);
  pdfDoc.addPage(questionnairePage);
  stampQuestionnairePage2(questionnairePage, booking, assets);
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
