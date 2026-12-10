import { PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import reshaperPkg from 'arabic-persian-reshaper';
import bidiFactory from 'bidi-js';

const { ArabicShaper } = reshaperPkg;
const bidi = bidiFactory();

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;

export interface PdfAssetBytes {
  kufiRegular: Uint8Array;
  kufiBold: Uint8Array;
  sansRegular: Uint8Array;
  sansBold: Uint8Array;
  logoPng?: Uint8Array;
  ministryLogoPng?: Uint8Array;
  sportsMedLogoPng?: Uint8Array;
  level2Pdf: Uint8Array;
  level3Pdf: Uint8Array;
  questionnairePdf: Uint8Array;
}

export interface EmbeddedPdfAssets {
  kufiRegular: PDFFont;
  kufiBold: PDFFont;
  sansRegular: PDFFont;
  sansBold: PDFFont;
  logoImage?: PDFImage;
  ministryImage?: PDFImage;
  sportsMedImage?: PDFImage;
  level2Doc: PDFDocument;
  level3Doc: PDFDocument;
  questionnaireDoc: PDFDocument;
}

let cachedAssetBytes: PdfAssetBytes | null = null;

async function fetchBinaryAsset(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load PDF asset: ${url} (${response.status})`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function fetchOptionalBinaryAsset(url: string): Promise<Uint8Array | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}

export async function loadBrowserPdfAssets(): Promise<PdfAssetBytes> {
  if (cachedAssetBytes) return cachedAssetBytes;
  const [
    kufiRegular,
    kufiBold,
    sansRegular,
    sansBold,
    level2Pdf,
    level3Pdf,
    questionnairePdf,
    logoPng,
    ministryLogoPng,
    sportsMedLogoPng,
  ] = await Promise.all([
    fetchBinaryAsset('/fonts/DroidKufi-Regular.ttf'),
    fetchBinaryAsset('/fonts/DroidKufi-Bold.ttf'),
    fetchBinaryAsset('/fonts/DroidSans.ttf'),
    fetchBinaryAsset('/fonts/DroidSans-Bold.ttf'),
    fetchBinaryAsset('/templates/level_2.pdf'),
    fetchBinaryAsset('/templates/level_3.pdf'),
    fetchBinaryAsset('/templates/questionnaire.pdf'),
    fetchOptionalBinaryAsset('/medcall-logo.png'),
    fetchOptionalBinaryAsset('/forms/ministry-youth-sports.png'),
    fetchOptionalBinaryAsset('/forms/sports-medicine.png'),
  ]);
  cachedAssetBytes = {
    kufiRegular,
    kufiBold,
    sansRegular,
    sansBold,
    logoPng,
    ministryLogoPng,
    sportsMedLogoPng,
    level2Pdf,
    level3Pdf,
    questionnairePdf,
  };
  return cachedAssetBytes;
}

export async function embedPdfAssets(
  pdfDoc: PDFDocument,
  rawAssets?: PdfAssetBytes,
): Promise<EmbeddedPdfAssets> {
  const assets = rawAssets ?? (await loadBrowserPdfAssets());
  pdfDoc.registerFontkit(fontkit);
  const [
    kufiRegular,
    kufiBold,
    sansRegular,
    sansBold,
    level2Doc,
    level3Doc,
    questionnaireDoc,
    logoImage,
    ministryImage,
    sportsMedImage,
  ] = await Promise.all([
    pdfDoc.embedFont(assets.kufiRegular),
    pdfDoc.embedFont(assets.kufiBold),
    pdfDoc.embedFont(assets.sansRegular),
    pdfDoc.embedFont(assets.sansBold),
    PDFDocument.load(assets.level2Pdf),
    PDFDocument.load(assets.level3Pdf),
    PDFDocument.load(assets.questionnairePdf),
    assets.logoPng ? pdfDoc.embedPng(assets.logoPng) : Promise.resolve(undefined),
    assets.ministryLogoPng ? pdfDoc.embedPng(assets.ministryLogoPng) : Promise.resolve(undefined),
    assets.sportsMedLogoPng ? pdfDoc.embedPng(assets.sportsMedLogoPng) : Promise.resolve(undefined),
  ]);
  return {
    kufiRegular,
    kufiBold,
    sansRegular,
    sansBold,
    logoImage,
    ministryImage,
    sportsMedImage,
    level2Doc,
    level3Doc,
    questionnaireDoc,
  };
}

function isArabicGlyph(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x0600 && code <= 0x06ff) ||
    (code >= 0xfb50 && code <= 0xfdff) ||
    (code >= 0xfe70 && code <= 0xfeff)
  );
}

/**
 * Isolates contiguous ASCII/Latin/numeric sequences (dates, codes, times, English phrases)
 * using Unicode LRI/PDI so UAX#9 RTL reordering preserves internal digits/hyphens/parentheses.
 */
function isolateLtrTokens(text: string): string {
  return text.replace(
    /(\([A-Za-z0-9][^()]*\)|[A-Za-z0-9][A-Za-z0-9_./:-]*(?:(?:\s+|\s+[-–]\s+)[A-Za-z0-9][A-Za-z0-9_./:-]*)*)/g,
    '\u2066$1\u2069',
  );
}

export interface VisualFontRun {
  text: string;
  isArabic: boolean;
}

const BIDI_ISOLATE_RE = /^[\u2066\u2067\u2068\u2069]$/;

function isStrongArabicRunChar(ch: string, prevWasArabic: boolean, nextIsArabic: boolean): boolean {
  if (isArabicGlyph(ch)) return true;
  // Keep internal spaces strictly between Arabic letters inside the Arabic run
  if (ch === ' ' && prevWasArabic && nextIsArabic) return true;
  return false;
}

const RTL_MIRROR_MAP: Record<string, string> = {
  '(': ')',
  ')': '(',
  '[': ']',
  ']': '[',
  '{': '}',
  '}': '{',
};

/**
 * Shapes logical Arabic text, wraps/isolates LTR tokens using Unicode UAX#9 bidi indices,
 * and emits left-to-right drawing runs where each Arabic run is restored to logical order
 * so @pdf-lib/fontkit performs exactly ONE RTL glyph pass (never double-reversing!).
 */
export function buildVisualPdfRuns(rawLine: string): VisualFontRun[] {
  if (!rawLine) return [];
  const noDiacritics = rawLine.replace(/[\u064B-\u065F\u0670]/g, '');
  const isolated = isolateLtrTokens(noDiacritics);
  const shaped = ArabicShaper.convertArabic(isolated).replaceAll('\uFBFD', '\uFEF0');
  const embed = bidi.getEmbeddingLevels(shaped, 'rtl');
  const reorderedIndices = bidi.getReorderedIndices(shaped, embed);
  const mirrors = bidi.getMirroredCharactersMap(shaped, embed.levels);

  // Filter out invisible Unicode directional isolate controls while resolving mirrored brackets
  const visualChars: Array<{ ch: string; isRtlChar: boolean }> = [];
  for (const idx of reorderedIndices) {
    const ch = shaped[idx];
    if (BIDI_ISOLATE_RE.test(ch)) continue;
    const isRtl = embed.levels[idx] % 2 === 1;
    const mapped = mirrors.get(idx) ?? (isRtl ? (RTL_MIRROR_MAP[ch] ?? ch) : ch);
    visualChars.push({
      ch: mapped,
      isRtlChar: isRtl && isArabicGlyph(mapped),
    });
  }

  // Group into Arabic runs (reversed once back to logical for fontkit) vs LTR/space runs
  const runs: VisualFontRun[] = [];
  let i = 0;
  while (i < visualChars.length) {
    const prevArabic = i > 0 && visualChars[i - 1].isRtlChar;
    const nextArabic = i + 1 < visualChars.length && visualChars[i + 1].isRtlChar;
    const curIsArabic = isStrongArabicRunChar(visualChars[i].ch, prevArabic, nextArabic);

    let buf = visualChars[i].ch;
    let j = i + 1;
    while (j < visualChars.length) {
      const pArab = curIsArabic;
      const nArab = j + 1 < visualChars.length && visualChars[j + 1].isRtlChar;
      const nextIsArabicRun = isStrongArabicRunChar(visualChars[j].ch, pArab, nArab);
      if (nextIsArabicRun !== curIsArabic) break;
      buf += visualChars[j].ch;
      j += 1;
    }

    if (curIsArabic) {
      // Restore RTL visual slice to logical order so fontkit reverses it exactly once
      const logicalBuf = [...buf].reverse().join('');
      runs.push({ text: logicalBuf, isArabic: true });
    } else {
      runs.push({ text: buf, isArabic: false });
    }
    i = j;
  }

  return runs;
}

export function measureMixedTextWidth(
  rawText: string,
  size: number,
  arabicFont: PDFFont,
  latinFont: PDFFont,
): number {
  const runs = buildVisualPdfRuns(rawText);
  let width = 0;
  for (const r of runs) {
    width += (r.isArabic ? arabicFont : latinFont).widthOfTextAtSize(r.text, size);
  }
  return width;
}

/**
 * Splits logical text into wrapped lines BEFORE BiDi reordering so lines keep reading top-to-bottom.
 */
export function wrapLogicalText(
  text: string,
  maxWidth: number,
  size: number,
  arabicFont: PDFFont,
  latinFont: PDFFont,
): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const result: string[] = [];
  const paragraphs = clean.split('\n');

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    // Tokenize keeping whitespace-separated tokens (and keeping isolated LTR blocks together where short)
    const tokens = trimmed.split(/\s+/);
    let currentLine = '';

    for (const token of tokens) {
      const candidate = currentLine ? `${currentLine} ${token}` : token;
      if (measureMixedTextWidth(candidate, size, arabicFont, latinFont) <= maxWidth) {
        currentLine = candidate;
      } else if (!currentLine) {
        // Fallback character wrap for ultra-long unbroken tokens
        let chunk = '';
        for (const ch of token) {
          const next = chunk + ch;
          if (measureMixedTextWidth(next, size, arabicFont, latinFont) <= maxWidth) {
            chunk = next;
          } else {
            if (chunk) result.push(chunk);
            chunk = ch;
          }
        }
        currentLine = chunk;
      } else {
        result.push(currentLine);
        currentLine = token;
      }
    }

    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

export interface DrawTextOptions {
  xRight?: number;
  xCenter?: number;
  xLeft?: number;
  y: number;
  size: number;
  bold?: boolean;
  color?: ReturnType<typeof rgb>;
}

export function drawMixedLine(
  page: PDFPage,
  rawLine: string,
  assets: EmbeddedPdfAssets,
  options: DrawTextOptions,
): number {
  const arabicFont = options.bold ? assets.kufiBold : assets.kufiRegular;
  const latinFont = options.bold ? assets.sansBold : assets.sansRegular;
  const runs = buildVisualPdfRuns(rawLine);

  let totalWidth = 0;
  for (const r of runs) {
    totalWidth += (r.isArabic ? arabicFont : latinFont).widthOfTextAtSize(r.text, options.size);
  }

  let xCursor: number;
  if (typeof options.xRight === 'number') {
    xCursor = options.xRight - totalWidth;
  } else if (typeof options.xCenter === 'number') {
    xCursor = options.xCenter - totalWidth / 2;
  } else {
    xCursor = options.xLeft ?? 0;
  }

  const color = options.color ?? rgb(0.06, 0.09, 0.16);

  for (const r of runs) {
    const f = r.isArabic ? arabicFont : latinFont;
    page.drawText(r.text, {
      x: xCursor,
      y: options.y,
      size: options.size,
      font: f,
      color,
    });
    xCursor += f.widthOfTextAtSize(r.text, options.size);
  }

  return totalWidth;
}

export function drawWrappedRtlParagraph(
  page: PDFPage,
  text: string,
  assets: EmbeddedPdfAssets,
  options: {
    xRight: number;
    yStart: number;
    maxWidth: number;
    size: number;
    lineHeight: number;
    bold?: boolean;
    maxLines?: number;
    color?: ReturnType<typeof rgb>;
  },
): number {
  const arabicFont = options.bold ? assets.kufiBold : assets.kufiRegular;
  const latinFont = options.bold ? assets.sansBold : assets.sansRegular;
  const lines = wrapLogicalText(text, options.maxWidth, options.size, arabicFont, latinFont);
  const visibleLines =
    typeof options.maxLines === 'number' ? lines.slice(0, options.maxLines) : lines;

  let y = options.yStart;
  for (let i = 0; i < visibleLines.length; i++) {
    let lineText = visibleLines[i];
    if (
      typeof options.maxLines === 'number' &&
      i === visibleLines.length - 1 &&
      lines.length > options.maxLines
    ) {
      lineText = `${lineText}...`;
    }
    drawMixedLine(page, lineText, assets, {
      xRight: options.xRight,
      y,
      size: options.size,
      bold: options.bold,
      color: options.color,
    });
    y -= options.lineHeight;
  }
  return visibleLines.length;
}

export function drawVectorCheckbox(
  page: PDFPage,
  x: number,
  y: number,
  checked: boolean,
  size = 8.5,
  accentColor = rgb(0.01, 0.41, 0.63),
): void {
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color: checked ? rgb(0.94, 0.98, 1) : rgb(1, 1, 1),
    borderColor: checked ? accentColor : rgb(0.39, 0.45, 0.55),
    borderWidth: 0.9,
  });

  if (checked) {
    page.drawLine({
      start: { x: x + size * 0.2, y: y + size * 0.48 },
      end: { x: x + size * 0.42, y: y + size * 0.22 },
      thickness: 1.35,
      color: accentColor,
    });
    page.drawLine({
      start: { x: x + size * 0.42, y: y + size * 0.22 },
      end: { x: x + size * 0.82, y: y + size * 0.78 },
      thickness: 1.35,
      color: accentColor,
    });
  }
}
