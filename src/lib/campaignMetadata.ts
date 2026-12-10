import type { CampaignMedicalLevel } from '@/types/domain';

const MED_LEVEL_TAG_RE = /\s*\[MED_LEVEL:(LEVEL_2|LEVEL_3)\]\s*/g;
const GOV_TAG_RE = /\s*\[GOV:([^\]]+)\]\s*/g;
const CONTACTS_TAG_RE = /\s*\[CONTACTS:([A-Za-z0-9+/=_-]+)\]\s*/g;

export interface EncodedClubContact {
  contact_name: string;
  contact_phone: string;
  role_title: string | null;
  is_primary: boolean;
}

export const EGYPT_GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الشرقية',
  'الدقهلية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
] as const;

export function extractCampaignMedicalLevel(raw?: {
  medical_level?: string | null;
  description?: string | null;
} | null): CampaignMedicalLevel {
  if (!raw) return 'LEVEL_2';
  if (raw.medical_level === 'LEVEL_3' || raw.medical_level === 'LEVEL_2') {
    return raw.medical_level;
  }
  const desc = raw.description ?? '';
  const match = desc.match(/\[MED_LEVEL:(LEVEL_2|LEVEL_3)\]/);
  if (match && (match[1] === 'LEVEL_2' || match[1] === 'LEVEL_3')) {
    return match[1];
  }
  return 'LEVEL_2';
}

export function cleanCampaignDescription(description?: string | null): string | null {
  if (!description) return null;
  const cleaned = description.replace(MED_LEVEL_TAG_RE, ' ').trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function encodeCampaignDescriptionWithLevel(
  description: string | null | undefined,
  level: CampaignMedicalLevel,
): string {
  const base = cleanCampaignDescription(description);
  return base ? `${base}\n[MED_LEVEL:${level}]` : `[MED_LEVEL:${level}]`;
}

export function extractClubGovernorate(raw?: {
  governorate?: string | null;
  description?: string | null;
  address?: string | null;
  club_name?: string | null;
} | null): string {
  if (!raw) return 'القاهرة';
  if (raw.governorate && raw.governorate.trim()) {
    return raw.governorate.trim();
  }
  const desc = raw.description ?? '';
  const match = desc.match(/\[GOV:([^\]]+)\]/);
  if (match && match[1]?.trim()) {
    return match[1].trim();
  }

  const haystack = `${raw.address ?? ''} ${raw.club_name ?? ''}`;
  for (const gov of EGYPT_GOVERNORATES) {
    if (haystack.includes(gov)) return gov;
  }
  if (/روكسي|هليوبوليس|مصر الجديدة|الزمالك|الجزيرة|مدينة نصر|المعادي|التجمع|الشروق|المقطم|حلوان/i.test(haystack)) {
    return 'القاهرة';
  }
  if (/الشيخ زايد|زايد|أكتوبر|اكتوبر|الدقي|المهندسين|العجوزة|الهرم|فيصل|\bZED\b|زد/i.test(haystack)) {
    return 'الجيزة';
  }
  if (/سموحة|سبورتنج|الإسكندرية|الاسكندرية/i.test(haystack)) {
    return 'الإسكندرية';
  }
  if (/العاشر|الصفوة|الزقازيق/i.test(haystack)) {
    return 'الشرقية';
  }
  return 'القاهرة';
}

export function cleanClubDescription(description?: string | null): string | null {
  if (!description) return null;
  const cleaned = description
    .replace(GOV_TAG_RE, ' ')
    .replace(CONTACTS_TAG_RE, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function extractEncodedClubContacts(description?: string | null): EncodedClubContact[] {
  if (!description) return [];
  const match = description.match(/\[CONTACTS:([A-Za-z0-9+/=_-]+)\]/);
  if (!match?.[1]) return [];
  try {
    const json = decodeURIComponent(escape(atob(match[1])));
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c === 'object')
      .map((c) => ({
        contact_name: typeof c.contact_name === 'string' ? c.contact_name : '',
        contact_phone: typeof c.contact_phone === 'string' ? c.contact_phone : '',
        role_title: typeof c.role_title === 'string' && c.role_title ? c.role_title : null,
        is_primary: Boolean(c.is_primary),
      }))
      .filter((c) => c.contact_name || c.contact_phone);
  } catch {
    return [];
  }
}

export function encodeClubDescriptionWithGovernorate(
  description: string | null | undefined,
  governorate: string | null | undefined,
  contacts?: EncodedClubContact[],
): string | null {
  const base = cleanClubDescription(description);
  const gov = governorate?.trim();
  const parts: string[] = [];
  if (base) parts.push(base);
  if (gov) parts.push(`[GOV:${gov}]`);
  if (contacts && contacts.length > 0) {
    try {
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(contacts))));
      parts.push(`[CONTACTS:${b64}]`);
    } catch {
      // Ignore encoding error
    }
  }
  return parts.length > 0 ? parts.join('\n') : null;
}
