import JSZip from 'jszip';
import { normalizeQuestionnaireAnswers } from '@/features/questionnaires/questionnaireSchema';
import type { BookingWithDetails, CampaignMedicalLevel } from '@/types/domain';

export interface WordTemplateAssets {
  level2Docx: Uint8Array;
  level3Docx: Uint8Array;
  questionnaireDocx: Uint8Array;
}

let cachedWordTemplates: WordTemplateAssets | null = null;

async function fetchTemplateBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load Word template asset: ${url}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function loadBrowserWordTemplates(): Promise<WordTemplateAssets> {
  if (cachedWordTemplates) return cachedWordTemplates;
  const [level2Docx, level3Docx, questionnaireDocx] = await Promise.all([
    fetchTemplateBytes('/templates/level_2.docx'),
    fetchTemplateBytes('/templates/level_3.docx'),
    fetchTemplateBytes('/templates/questionnaire.docx'),
  ]);
  cachedWordTemplates = { level2Docx, level3Docx, questionnaireDocx };
  return cachedWordTemplates;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function buildSafeWordFilename(
  playerFullName: string,
  bookingReference: string,
): string {
  const cleanName = playerFullName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  const cleanRef = bookingReference.trim().replace(/[^A-Za-z0-9_-]/g, '');
  return `${cleanName || 'MEDCALL_Player'}_${cleanRef || 'FORM'}.docx`;
}

/**
 * Replaces the N-th <w:t> inside a single <w:p> element, or transforms all <w:t> runs in a paragraph.
 */
function transformParagraphByMatch(
  docXml: string,
  predicate: (joinedText: string) => boolean,
  replacer: (paragraphXml: string) => string,
): string {
  const pRegex = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  return docXml.replace(pRegex, (pXml) => {
    const texts: string[] = [];
    const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let m: RegExpExecArray | null;
    while ((m = tRegex.exec(pXml)) !== null) {
      texts.push(m[1]);
    }
    const joined = texts.join('');
    if (!predicate(joined)) return pXml;
    return replacer(pXml);
  });
}

function replaceNthTextRun(
  pXml: string,
  targetIndex: number,
  nextText: string,
): string {
  let idx = 0;
  return pXml.replace(/<w:t\b([^>]*)>([\s\S]*?)<\/w:t>/g, (full, attrs: string) => {
    const current = idx;
    idx += 1;
    if (current !== targetIndex) return full;
    const hasPreserve = attrs.includes('xml:space="preserve"');
    const finalAttrs = hasPreserve ? attrs : ` xml:space="preserve"${attrs}`;
    return `<w:t${finalAttrs}>${escapeXml(nextText)}</w:t>`;
  });
}

function appendTextRunToParagraph(pXml: string, textToAppend: string): string {
  const runXml = `<w:r><w:rPr><w:b/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(textToAppend)}</w:t></w:r>`;
  return pXml.replace(/<\/w:p>$/, `${runXml}</w:p>`);
}

function replaceCheckboxesInParagraph(pXml: string, checkedIndices: number[]): string {
  const checkedSet = new Set(checkedIndices);
  let boxIdx = 0;
  return pXml.replace(/<w:t\b([^>]*)>([\s\S]*?)<\/w:t>/g, (full, attrs: string, inner: string) => {
    if (!inner.includes('☐')) return full;
    const updated = inner.replace(/☐/g, () => {
      const symbol = checkedSet.has(boxIdx) ? '☑' : '☐';
      boxIdx += 1;
      return symbol;
    });
    return `<w:t${attrs}>${updated}</w:t>`;
  });
}

function yesNoCheckboxIndex(val: boolean | null, noOffset: number, yesOffset: number): number[] {
  if (val === true) return [yesOffset];
  if (val === false) return [noOffset];
  return [];
}

function populatePage1Xml(docXml: string, booking: BookingWithDetails): string {
  const [year = '2026', month = '01', day = '01'] = (booking.session.session_date || '').split('-');
  const sportName = booking.sport.sport_name_ar || booking.sport.sport_name_en;
  const clubName = booking.club.club_name;
  const ageStr = `${booking.age_at_examination} سنة`;
  const idNum = booking.player.identity_document_number || '—';
  const fileRef = booking.booking_reference || booking.player.player_code;

  let out = docXml;

  // 1. رقم الملف الطبي -> append booking reference
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('رقم') && txt.includes('الملف') && txt.includes('الطب'),
    (pXml) => appendTextRunToParagraph(pXml, ` : ${fileRef}`),
  );

  // 2. أسم اللاعـب / .... اللعبه / ....
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('اللاعـب') && txt.includes('اللعبه'),
    (pXml) => {
      let replacedDots = 0;
      return pXml.replace(/<w:t\b([^>]*)>([\s\S]*?)<\/w:t>/g, (full, attrs: string, inner: string) => {
        if (/^\.{5,}$/.test(inner.trim())) {
          replacedDots += 1;
          const val = replacedDots === 1 ? ` ${booking.player.full_name} ` : ` ${sportName} `;
          return `<w:t xml:space="preserve"${attrs.replace(' xml:space="preserve"', '')}>${escapeXml(val)}</w:t>`;
        }
        if (replacedDots >= 2 && inner.trim() === '.') {
          return `<w:t${attrs}></w:t>`;
        }
        return full;
      });
    },
  );

  // 3. الرقــم القومى / .... العمر / .... الجهه التابع لها ..../ تاريخ الفحص: .... / .... / .........
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('القومى') && txt.includes('العمر') && txt.includes('الفحص'),
    (pXml) => {
      let dotGroup = 0;
      let passedFahs = false;
      let datePart = 0;
      return pXml.replace(/<w:t\b([^>]*)>([\s\S]*?)<\/w:t>/g, (full, attrs: string, inner: string) => {
        if (inner.includes('الفحص')) {
          passedFahs = true;
          return full;
        }
        if (!passedFahs && /\.{5,}/.test(inner)) {
          dotGroup += 1;
          if (dotGroup === 1) {
            return `<w:t xml:space="preserve">${escapeXml(` ${idNum} `)}</w:t>`;
          }
          if (dotGroup === 2) {
            return `<w:t xml:space="preserve">${escapeXml(` ${ageStr} `)}</w:t>`;
          }
          if (dotGroup === 3) {
            const suffix = inner.includes('/') ? ' /' : '';
            return `<w:t xml:space="preserve">${escapeXml(` ${clubName}${suffix}`)}</w:t>`;
          }
        }
        if (passedFahs && /^\.+$/.test(inner.trim())) {
          datePart += 1;
          if (datePart === 1) return `<w:t xml:space="preserve">${escapeXml(day)}</w:t>`;
          if (datePart === 2) return `<w:t xml:space="preserve">${escapeXml(month)}</w:t>`;
          if (datePart === 3) return `<w:t xml:space="preserve">${escapeXml(year)}</w:t>`;
          return `<w:t${attrs}></w:t>`;
        }
        return full;
      });
    },
  );

  return out;
}

function populateQuestionnaireXml(docXml: string, booking: BookingWithDetails): string {
  const q = booking.questionnaire;
  const a = normalizeQuestionnaireAnswers(q?.answers);
  const [year = '2026', month = '01', day = '01'] = (booking.session.session_date || '').split('-');
  const [dobY = '', dobM = '', dobD = ''] = (booking.player.date_of_birth || '').split('-');
  const sportName = booking.sport.sport_name_ar || booking.sport.sport_name_en;
  const clubName = booking.club.club_name;
  const phoneDisplay = booking.player.guardian_phone || booking.player.phone || '—';

  let out = docXml;

  // Gender
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('الجنس') && txt.includes('ذكر'),
    (pXml) => replaceCheckboxesInParagraph(pXml, [booking.player.gender === 'FEMALE' ? 1 : 0]),
  );

  // Basic Info line 1: اسم اللاعب / تاريخ الميلاد / السن / الرياضة / النادي
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('اسم') && txt.includes('اللاعب') && txt.includes('الميلاد'),
    (pXml) => {
      // Runs: [3]=spaces after اللاعب, [10]=dd, [12]=mm, [14]=yyyy+السن?, let's rebuild cleanly keeping pPr
      const pPrMatch = pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      const line = `اسم اللاعب: ${booking.player.full_name}   |   تاريخ الميلاد: ${dobD}/${dobM}/${dobY}   |   السن: ${booking.age_at_examination}   |   الرياضة: ${sportName}   |   النادي: ${clubName}`;
      return `<w:p>${pPr}<w:r><w:rPr><w:sz w:val="20"/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    },
  );

  // Exam date
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('تاريخ') && txt.includes('الفحص') && txt.includes('/'),
    (pXml) => {
      const pPrMatch = pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      const line = `تاريخ الفحص: ${day} / ${month} / ${year}`;
      return `<w:p>${pPr}<w:r><w:rPr><w:sz w:val="20"/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    },
  );

  // Sports Level
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('مستوى') && txt.includes('اللعب'),
    (pXml) => {
      const idx =
        booking.sports_level === 'RECREATIONAL'
          ? 0
          : booking.sports_level === 'COMPETITIVE'
            ? 1
            : 2;
      return replaceCheckboxesInParagraph(pXml, [idx]);
    },
  );

  // Guardian & Phone
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ولي') && txt.includes('الهاتف'),
    (pXml) => {
      const pPrMatch = pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      const guardianText = booking.player.guardian_name || 'لا ينطبق';
      const line = `اسم ولي الأمر: ${guardianText}       |       رقم الهاتف: ${phoneDisplay}`;
      return `<w:p>${pPr}<w:r><w:rPr><w:sz w:val="20"/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    },
  );

  // Section 2: Medical History
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('أمراض') && txt.includes('مزمنة'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.medical_history.chronic_disease, 0, 1),
      );
      if (a.medical_history.chronic_disease && a.medical_history.chronic_disease_details) {
        next = appendTextRunToParagraph(next, ` (${a.medical_history.chronic_disease_details})`);
      }
      return next;
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('عمليات') && txt.includes('مستشفى'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.medical_history.previous_surgery, 0, 1),
      );
      if (a.medical_history.previous_surgery && a.medical_history.previous_surgery_details) {
        next = appendTextRunToParagraph(next, ` (${a.medical_history.previous_surgery_details})`);
      }
      return next;
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('حساسية') && !txt.includes('صدر'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.medical_history.allergies, 0, 1),
      );
      if (a.medical_history.allergies && a.medical_history.allergies_details) {
        next = appendTextRunToParagraph(next, ` (${a.medical_history.allergies_details})`);
      }
      return next;
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('أدوية') && txt.includes('منتظمة'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.medical_history.regular_medications, 0, 1),
      );
      if (a.medical_history.regular_medications && a.medical_history.regular_medications_details) {
        next = appendTextRunToParagraph(next, ` (${a.medical_history.regular_medications_details})`);
      }
      return next;
    },
  );

  // Section 3: Cardiovascular
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ألم') && txt.includes('صدر') && txt.includes('خفقان'),
    (pXml) =>
      replaceCheckboxesInParagraph(pXml, [
        ...yesNoCheckboxIndex(a.cardiovascular.chest_pain, 0, 1),
        ...yesNoCheckboxIndex(a.cardiovascular.exertional_dyspnea, 2, 3),
        ...yesNoCheckboxIndex(a.cardiovascular.fainting_dizziness, 4, 5),
        ...yesNoCheckboxIndex(a.cardiovascular.palpitations, 6, 7),
      ]),
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('تشخيص') && txt.includes('قلب'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.cardiovascular.heart_or_bp_diagnosis, 0, 1),
      );
      if (a.cardiovascular.heart_or_bp_diagnosis && a.cardiovascular.heart_or_bp_details) {
        next = appendTextRunToParagraph(next, ` (${a.cardiovascular.heart_or_bp_details})`);
      }
      return next;
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('تاريخ') && txt.includes('عائلي'),
    (pXml) => {
      let next = replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.cardiovascular.family_sudden_death, 0, 1),
      );
      if (a.cardiovascular.family_sudden_death && a.cardiovascular.family_sudden_death_details) {
        next = appendTextRunToParagraph(next, ` (${a.cardiovascular.family_sudden_death_details})`);
      }
      return next;
    },
  );

  // Section 4: Respiratory
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ربو') && txt.includes('حساسية'),
    (pXml) =>
      replaceCheckboxesInParagraph(pXml, [
        ...yesNoCheckboxIndex(a.respiratory.asthma_or_chest_allergy, 0, 1),
        ...yesNoCheckboxIndex(a.respiratory.wheezing_or_cough, 2, 3),
      ]),
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('بخاخات') && txt.includes('تنفسية'),
    (pXml) =>
      replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.respiratory.respiratory_inhalers, 0, 1),
      ),
  );

  // Section 5: Musculoskeletal
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('كسور') && txt.includes('التواءات'),
    (pXml) =>
      replaceCheckboxesInParagraph(pXml, [
        ...yesNoCheckboxIndex(a.musculoskeletal.fractures, 0, 1),
        ...yesNoCheckboxIndex(a.musculoskeletal.sprains, 2, 3),
        ...yesNoCheckboxIndex(a.musculoskeletal.muscle_injuries, 4, 5),
      ]),
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ألم') && txt.includes('حالي') && txt.includes('ركبة'),
    (pXml) => {
      const locs = new Set(a.musculoskeletal.pain_locations);
      const checked: number[] = [];
      if (locs.has('KNEE')) checked.push(0);
      if (locs.has('ANKLE')) checked.push(1);
      if (locs.has('BACK')) checked.push(2);
      if (locs.has('SHOULDER')) checked.push(3);
      if (locs.has('OTHER')) checked.push(4);
      let next = replaceCheckboxesInParagraph(pXml, checked);
      if (locs.has('OTHER') && a.musculoskeletal.other_pain_location) {
        next = appendTextRunToParagraph(next, ` (${a.musculoskeletal.other_pain_location})`);
      }
      return next;
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('منع') && txt.includes('سابق'),
    (pXml) =>
      replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.musculoskeletal.previous_play_restriction, 0, 1),
      ),
  );

  // Section 6: Nervous System
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ارتجاج') && txt.includes('بالمخ'),
    (pXml) =>
      replaceCheckboxesInParagraph(pXml, [
        ...yesNoCheckboxIndex(a.nervous.concussion_or_head_injury, 0, 1),
        ...yesNoCheckboxIndex(a.nervous.seizures_or_loss_of_consciousness, 2, 3),
      ]),
  );

  // Section 7: Lifestyle
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('ساعات') && txt.includes('النوم'),
    (pXml) => {
      const sleepVal =
        a.lifestyle.average_sleep_hours !== null ? `${a.lifestyle.average_sleep_hours} ساعة` : '—';
      return replaceNthTextRun(pXml, 4, ` ${sleepVal}`);
    },
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('إجهاد') && txt.includes('فقدان'),
    (pXml) =>
      replaceCheckboxesInParagraph(
        pXml,
        yesNoCheckboxIndex(a.lifestyle.fatigue_or_weight_loss, 0, 1),
      ),
  );

  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('تغذية') && txt.includes('مناسبة'),
    (pXml) => {
      const idx =
        a.lifestyle.nutrition_quality === 'YES'
          ? [0]
          : a.lifestyle.nutrition_quality === 'NO'
            ? [1]
            : a.lifestyle.nutrition_quality === 'SOMETIMES'
              ? [2]
              : [];
      return replaceCheckboxesInParagraph(pXml, idx);
    },
  );

  // Declaration bottom signature line (leave signature blank, prefill player name & date)
  out = transformParagraphByMatch(
    out,
    (txt) => txt.includes('الاسم') && txt.includes('التوقيع') && txt.includes('التاريخ'),
    (pXml) => {
      const pPrMatch = pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      const line = `الاسم: ${booking.player.full_name}      التوقيع: ........................      التاريخ: ${day} / ${month} / ${year}`;
      return `<w:p>${pPr}<w:r><w:rPr><w:sz w:val="20"/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    },
  );

  return out;
}

/**
 * Generates an official 2-page editable Microsoft Word (.docx) medical form
 * matching the campaign's Medical Level (LEVEL_2 or LEVEL_3) + Questionnaire Page 2.
 */
export async function generateSingleBookingWordDoc(
  booking: BookingWithDetails,
  customTemplates?: WordTemplateAssets,
): Promise<{ bytes: Uint8Array; fileName: string; medicalLevel: CampaignMedicalLevel }> {
  const templates = customTemplates ?? (await loadBrowserWordTemplates());
  const medicalLevel: CampaignMedicalLevel =
    booking.campaign.medical_level === 'LEVEL_3' ? 'LEVEL_3' : 'LEVEL_2';

  const page1Bytes =
    medicalLevel === 'LEVEL_3' ? templates.level3Docx : templates.level2Docx;

  const [zip1, zip2] = await Promise.all([
    JSZip.loadAsync(page1Bytes),
    JSZip.loadAsync(templates.questionnaireDocx),
  ]);

  const doc1Raw = await zip1.file('word/document.xml')!.async('string');
  const doc2Raw = await zip2.file('word/document.xml')!.async('string');

  const populatedPage1 = populatePage1Xml(doc1Raw, booking);
  const populatedPage2 = populateQuestionnaireXml(doc2Raw, booking);

  // Extract body inner XML of Page 2 before its FINAL <w:sectPr>
  const body2OpenTag = '<w:body>';
  const body2Start = populatedPage2.indexOf(body2OpenTag);
  const body2LastSectPr = populatedPage2.lastIndexOf('<w:sectPr');
  const page2BodyXml =
    body2Start !== -1 && body2LastSectPr > body2Start
      ? populatedPage2
          .slice(body2Start + body2OpenTag.length, body2LastSectPr)
          .replace(/r:embed="rId5"/g, 'r:embed="rId8"')
      : '';

  // Copy Page 2 letterhead image as media/image4.jpeg and register rId8
  const qImage = zip2.file('word/media/image1.jpeg');
  if (qImage) {
    zip1.file('word/media/image4.jpeg', await qImage.async('uint8array'));
    const relsXml = await zip1.file('word/_rels/document.xml.rels')!.async('string');
    const newRel =
      '<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image4.jpeg"/>';
    zip1.file(
      'word/_rels/document.xml.rels',
      relsXml.replace('</Relationships>', `${newRel}</Relationships>`),
    );
  }

  // Merge Page 1 + explicit page break + Page 2 before Page 1's FINAL <w:sectPr>
  const pageBreakXml = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const p1LastSectPr = populatedPage1.lastIndexOf('<w:sectPr');
  const mergedDocXml =
    p1LastSectPr !== -1
      ? `${populatedPage1.slice(0, p1LastSectPr)}${pageBreakXml}${page2BodyXml}${populatedPage1.slice(p1LastSectPr)}`
      : populatedPage1;

  zip1.file('word/document.xml', mergedDocXml);

  const bytes = await zip1.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
  });

  return {
    bytes,
    fileName: buildSafeWordFilename(booking.player.full_name, booking.booking_reference),
    medicalLevel,
  };
}
