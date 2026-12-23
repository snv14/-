import { ARABIC_MONTHS } from './constants';
import type { TransactionType, VoiceParsedDraft } from '../types/finance';

export interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    [index: number]: { transcript: string };
  }>;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous?: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function normalizeArabicDigits(input: string): string {
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(eastern.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)));
}

export function normalizeArabicText(input: string): string {
  return normalizeArabicDigits(input)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip tashkeel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ')
    .trim();
}

function addDays(isoDate: string, delta: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(text: string, todayKey: string): string {
  const norm = normalizeArabicText(text);

  if (/اول البارح|اول امس|قبل امس|قبل البارح|avant-hier|avant hier/.test(norm)) {
    return addDays(todayKey, -2);
  }
  if (/البارح|البارحه|لبراح|امس|hier|yesterday/.test(norm)) {
    return addDays(todayKey, -1);
  }
  if (/غدوه|غدا|غد|بكره|demain|tomorrow/.test(norm)) {
    return addDays(todayKey, 1);
  }
  if (/اليوم|نهار اليوم|aujourd'hui|aujourd hui|today/.test(norm)) {
    return todayKey;
  }

  // Explicit numeric dates
  const isoMatch = norm.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmyMatch = norm.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmMatch = norm.match(/\b(\d{1,2})[-/](\d{1,2})\b/);
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = Number(dmMatch[2]);
    const y = todayKey.slice(0, 4);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Day + Arabic month name (supports Algerian month names like جانفي/فيفري/etc.)
  const monthAliases: Record<string, number> = {
    جانفي: 1, يناير: 1, janvier: 1,
    فيفري: 2, فبراير: 2, fevrier: 2,
    مارس: 3, mars: 3,
    افريل: 4, ابريل: 4, avril: 4,
    ماي: 5, مايو: 5, mai: 5,
    جوان: 6, يونيو: 6, juin: 6,
    جويليه: 7, جويلية: 7, يوليو: 7, juillet: 7,
    اوت: 8, اغسطس: 8, aout: 8,
    سبتمبر: 9, septembre: 9,
    اكتوبر: 10, octobre: 10,
    نوفمبر: 11, novembre: 11,
    ديسمبر: 12, decembre: 12,
  };
  ARABIC_MONTHS.forEach((mName, idx) => {
    monthAliases[normalizeArabicText(mName)] = idx + 1;
  });

  for (const [mWord, mNum] of Object.entries(monthAliases)) {
    const re = new RegExp(`(\\d{1,2})\\s+${mWord}(?:\\s+(\\d{4}))?`);
    const match = norm.match(re);
    if (match) {
      const d = Number(match[1]);
      const y = match[2] ? Number(match[2]) : Number(todayKey.slice(0, 4));
      if (d >= 1 && d <= 31) {
        return `${y}-${String(mNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
  }

  return todayKey;
}

/** Parses a numeric token safely handling space, comma, and dot thousands separators. */
function parseLiteralNumberToken(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned) return 0;

  // Multiple spaces/commas/dots as thousands groups: "1 500 000", "1,500,000", "1.500.000"
  if (/^\d{1,3}(?:[\s,.\u00A0]\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/[\s,.\u00A0]/g, ''));
    return Number.isFinite(val) ? val : 0;
  }

  // Trailing decimal separator with 1-2 digits after removing thousands groups: "1,500.50" or "1.500,50"
  if (/^\d{1,3}(?:[\s,\u00A0]\d{3})+\.\d{1,2}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/[\s,\u00A0]/g, ''));
    return Number.isFinite(val) ? val : 0;
  }
  if (/^\d{1,3}(?:[\s.\u00A0]\d{3})+,\d{1,2}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/[\s.\u00A0]/g, '').replace(',', '.'));
    return Number.isFinite(val) ? val : 0;
  }

  // Single dot or comma followed by anything else -> decimal (e.g. "1.5", "1,5", "150000.25")
  const normalized = cleaned.replace(/[\s\u00A0]/g, '').replace(',', '.');
  const val = Number(normalized);
  return Number.isFinite(val) ? val : 0;
}

const ARABIC_WORD_VALUES: Record<string, number> = {
  واحد: 1, واحده: 1,
  اثنين: 2, اثنان: 2, اتنين: 2, تنين: 2, زوج: 2, زوز: 2,
  ثلاث: 3, ثلاثه: 3, تلات: 3, تلاته: 3, تلت: 3,
  اربع: 4, اربعه: 4,
  خمس: 5, خمسه: 5,
  ست: 6, سته: 6,
  سبع: 7, سبعه: 7,
  ثمان: 8, ثماني: 8, ثمانيه: 8, تمن: 8, تمنيه: 8,
  تسع: 9, تسعه: 9,
  عشر: 10, عشره: 10,
  احدعش: 11, احداشر: 11, احدعشر: 11,
  اثنعش: 12, اثناشر: 12, اثني: 12,
  ثلاثطاش: 13, تلطاش: 13,
  اربعطاش: 14, اربعتعش: 14,
  خمسطاش: 15, خمسطعش: 15,
  سطاش: 16, ستطعش: 16,
  سبعطاش: 17, سبعطعش: 17,
  ثمنطاش: 18, تمنطاش: 18,
  تسعطاش: 19, تسعطعش: 19,
  عشرين: 20, عشرون: 20,
  ثلاثين: 30, تلاتين: 30, ثلاثون: 30,
  اربعين: 40, اربعون: 40, ربعين: 40,
  خمسين: 50, خمسون: 50,
  ستين: 60, ستون: 60,
  سبعين: 70, سبعون: 70,
  ثمانين: 80, تمانين: 80, ثمانون: 80,
  تسعين: 90, تسعون: 90,
  ميه: 100, مئه: 100, مائه: 100, مايه: 100, مئة: 100, ميات: 100, مئات: 100,
  ميتين: 200, مئتين: 200, مائتين: 200, مايتين: 200,
  ثلثميه: 300, ثلثمائه: 300, ثلثمايه: 300, ثلاثميه: 300, ثلاثمائه: 300, ثلاثمايه: 300,
  ربعميه: 400, ربعمائه: 400, ربعمايه: 400, اربعميه: 400, اربعمائه: 400, اربعمايه: 400,
  خمسميه: 500, خمسمائه: 500, خمسمايه: 500,
  ستميه: 600, ستمائه: 600, ستمايه: 600,
  سبعميه: 700, سبعمائه: 700, سبعمايه: 700,
  ثمنميه: 800, ثمنمائه: 800, ثمنمايه: 800, تمنميه: 800, تمنمايه: 800, ثمانمائه: 800, ثمانمايه: 800, ثمانميه: 800,
  تسعميه: 900, تسعمائه: 900, تسعمايه: 900,
};

/** Evaluates literal spoken Arabic/Darija numbers (no centime division). */
function parseSpokenArabicLiteral(norm: string): number {
  const cleaned = norm
    .replace(/مليونين/g, ' 2 مليون ')
    .replace(/مليونان/g, ' 2 مليون ')
    .replace(/ملايين/g, ' مليون ')
    .replace(/مليار/g, ' مليار ')
    .replace(/الفين/g, ' 2 الف ')
    .replace(/الفان/g, ' 2 الف ')
    .replace(/الاف/g, ' الف ')
    .replace(/(\d)(مليون|الف|مليار)/g, '$1 $2')
    .replace(/(مليون|الف|مليار)(\d)/g, '$1 $2')
    .replace(/([^\s])ونص\b/g, '$1 ونص')
    .replace(/([^\s])ونصف\b/g, '$1 ونصف')
    .replace(/،|,|؛/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = cleaned.split(' ').filter(Boolean);
  let total = 0;
  let current = 0;
  let lastScale = 0;
  let matchedAny = false;

  const stripWa = (t: string) => (t.startsWith('و') && t.length > 2 ? t.slice(1) : t);

  for (let i = 0; i < tokens.length; i++) {
    const rawTok = tokens[i];
    const tok = stripWa(rawTok);

    if (tok === 'نص' || tok === 'نصف') {
      if (lastScale >= 1000) {
        total += lastScale / 2;
        lastScale = 0;
        matchedAny = true;
      }
      continue;
    }

    if (tok === 'مليار') {
      const mult = current > 0 ? current : 1;
      total += mult * 1_000_000_000;
      current = 0;
      lastScale = 1_000_000_000;
      matchedAny = true;
      continue;
    }

    if (tok === 'مليون') {
      const mult = current > 0 ? current : 1;
      total += mult * 1_000_000;
      current = 0;
      lastScale = 1_000_000;
      matchedAny = true;
      continue;
    }

    if (tok === 'الف') {
      const mult = current > 0 ? current : 1;
      total += mult * 1_000;
      current = 0;
      lastScale = 1_000;
      matchedAny = true;
      continue;
    }

    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      current += Number(tok);
      matchedAny = true;
      continue;
    }

    if (tok in ARABIC_WORD_VALUES) {
      const v = ARABIC_WORD_VALUES[tok];
      if (v === 100 && current > 0 && current < 10) {
        current *= 100;
      } else {
        current += v;
      }
      matchedAny = true;
      continue;
    }

    // Handle "عشرة" / "عشر" teen combinations like "خمسة عشر"
    if (matchedAny && rawTok !== 'و') {
      // Stop accumulating once we leave the number phrase (keep best found so far)
      if (total + current > 0) break;
    }
  }

  const finalVal = total + current;
  return matchedAny && finalVal > 0 ? Math.round(finalVal) : 0;
}

const PHRASE_AMOUNTS: Array<[RegExp, number]> = [
  [/ثلاث ملايين ونص|تلت ملايين ونص|3 ملايين ونص/, 3_500_000],
  [/ثلاث ملايين|تلت ملايين|3 ملايين/, 3_000_000],
  [/مليونين ونص|زوج ملايين ونص|2 ملايين ونص/, 2_500_000],
  [/مليونين|زوج ملايين|زوز ملايين|2 ملايين/, 2_000_000],
  [/مليون ونص|مليون ونصف/, 1_500_000],
  [/مليون وسبع[\s]?مي[هة] الف|مليون وسبع ميات الف/, 1_700_000],
  [/مليون وست[\s]?مي[هة] الف|مليون وست ميات الف/, 1_600_000],
  [/مليون وخمس[\s]?مي[هة] الف|مليون وخمس ميات الف/, 1_500_000],
  [/مليون وربع[\s]?مي[هة] الف|مليون واربع[\s]?مي[هة] الف|مليون واربع ميات الف/, 1_400_000],
  [/مليون وثلث[\s]?مي[هة] الف|مليون وثلاث[\s]?مي[هة] الف|مليون وثلاث ميات الف/, 1_300_000],
  [/مليون وميتين الف/, 1_200_000],
  [/مليون ومي[هة] الف/, 1_100_000],
  [/مليون/, 1_000_000],

  // Hundreds of thousands (literal value)
  [/تسع[\s]?مي[هة] الف|تسع ميات الف/, 900_000],
  [/ثمن[\s]?مي[هة] الف|تمن[\s]?مي[هة] الف|ثمان[\s]?مي[هة] الف|ثمان ميات الف/, 800_000],
  [/سبع[\s]?مي[هة] الف|سبع ميات الف/, 700_000],
  [/ست[\s]?مي[هة] الف|ست ميات الف/, 600_000],
  [/خمس[\s]?مي[هة] الف|خمسميات الف|خمس ميات الف/, 500_000],
  [/اربع[\s]?مي[هة] الف|ربعمي[هة] الف|ربعميات الف|اربع ميات الف/, 400_000],
  [/ثلاث[\s]?مي[هة] الف|تلت ميات الف|ثلثمي[هة] الف/, 300_000],
  [/ميتين وخمسين الف/, 250_000],
  [/ميتين الف/, 200_000],
  [/مي[هة] وخمسين الف|مائ[هة] وخمسين الف|ميه وخمسين الف/, 150_000],
  [/مي[هة] وعشرين الف/, 120_000],
  [/مي[هة] الف|مائ[هة] الف/, 100_000],

  // Tens of thousands (literal value)
  [/تسعين الف/, 90_000],
  [/ثمانين الف|تمانين الف/, 80_000],
  [/سبعين الف/, 70_000],
  [/ستين الف/, 60_000],
  [/خمسين الف/, 50_000],
  [/اربعين الف|ربعين الف/, 40_000],
  [/ثلاثين الف|تلاتين الف/, 30_000],
  [/خمس[\s]?وعشرين الف/, 25_000],
  [/عشرين الف/, 20_000],
  [/خمسطاش[\s]?الف|خمسطعش الف|خمسه عشر الف/, 15_000],
  [/عشر[\s]?الاف|عشره الاف|عشر الاف/, 10_000],
  [/خمس[\s]?الاف|خمسه الاف/, 5_000],

  // Direct spoken thousands + hundreds
  [/الفين وخمس[\s]?مي[هة]|الفين ونص/, 2_500],
  [/الفين وميتين/, 2_200],
  [/الفين/, 2_000],
  [/الف وتسع[\s]?مي[هة]/, 1_900],
  [/الف وثمن[\s]?مي[هة]/, 1_800],
  [/الف وسبع[\s]?مي[هة]/, 1_700],
  [/الف وست[\s]?مي[هة]/, 1_600],
  [/الف وخمس[\s]?مي[هة]|الف ونص/, 1_500],
  [/الف واربع[\s]?مي[هة]|الف وربعمي[هة]/, 1_400],
  [/الف وثلاث[\s]?مي[هة]|الف وثلثمي[هة]/, 1_300],
  [/الف وميتين/, 1_200],
  [/الف ومي[هة]|الف ومائ[هة]/, 1_100],
  [/تسع[\s]?مي[هة]/, 900],
  [/ثمن[\s]?مي[هة]|ثماني[هة] مائ[هة]/, 800],
  [/سبع[\s]?مي[هة]/, 700],
  [/ست[\s]?مي[هة]/, 600],
  [/خمس[\s]?مي[هة]|خمسمائ[هة]/, 500],
  [/اربع[\s]?مي[هة]|ربعمي[هة]/, 400],
  [/ثلاث[\s]?مي[هة]|ثلثمي[هة]/, 300],
  [/ميتين|مائتين/, 200],
  [/مي[هة]|مائ[هة]/, 100],
  [/\bالف\b/, 1_000],
];

export function parseLocalAmount(text: string): number {
  const norm = normalizeArabicText(text);

  // Strip explicit dates first so day/year numbers are not mistaken for amounts
  const withoutDates = norm
    .replace(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ')
    .replace(/\d{1,2}[-/.]\d{1,2}[-/.]\d{4}/g, ' ')
    .replace(/\b\d{1,2}[-/]\d{1,2}\b/g, ' ');

  // 1) Explicit compound digit + scale phrases (literal value: مليون = 1,000,000 | الف = 1,000)
  const millionAndThousand = withoutDates.match(
    /(\d+(?:[.,]\d+)?)\s*(?:مليون|ملايين|million|millions)\s*و\s*(\d+(?:[.,]\d+)?)\s*(?:الف|الاف|mille|thousand)/
  );
  if (millionAndThousand) {
    const mVal = parseLiteralNumberToken(millionAndThousand[1]);
    const kVal = parseLiteralNumberToken(millionAndThousand[2]);
    const total = Math.round(mVal * 1_000_000 + kVal * 1_000);
    if (Number.isFinite(total) && total > 0) return total;
  }

  const millionAndHalf = withoutDates.match(
    /(\d+(?:[.,]\d+)?)\s*(?:مليون|ملايين|million|millions)\s*و\s*(?:نص|نصف)/
  );
  if (millionAndHalf) {
    const val = parseLiteralNumberToken(millionAndHalf[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1_000_000 + 500_000);
  }

  const explicitMillion = withoutDates.match(
    /(\d+(?:[.,]\d+)?)\s*(?:مليون|ملايين|million|millions)/
  );
  if (explicitMillion) {
    const val = parseLiteralNumberToken(explicitMillion[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1_000_000);
  }

  const explicitThousand = withoutDates.match(
    /(\d+(?:[.,]\d+)?)\s*(?:الف|الاف|mille|thousand)/
  );
  if (explicitThousand) {
    const val = parseLiteralNumberToken(explicitThousand[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val * 1_000);
  }

  // 2) Check explicit currency digits (e.g. "150 000 دج", "1.500.000 da", "150,000 dzd")
  const withCurrency = withoutDates.match(
    /(\d{1,3}(?:[\s,.\u00A0]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:دج|دينار|da|dzd)/
  );
  if (withCurrency) {
    const val = parseLiteralNumberToken(withCurrency[1]);
    if (Number.isFinite(val) && val > 0) return Math.round(val);
  }

  // 3) Check spoken Arabic compositional / scale phrases before picking raw digits if scale words appear
  if (/(?:مليار|مليون|ملايين|مليونين|الف|الاف|الفين|ميه|مية|مئات|ميات)/.test(withoutDates)) {
    const spoken = parseSpokenArabicLiteral(withoutDates);
    if (spoken > 0) return spoken;
    for (const [pattern, value] of PHRASE_AMOUNTS) {
      if (pattern.test(withoutDates)) return value;
    }
  }

  // 4) Check plain numbers (with optional space, comma, or dot thousands separators)
  const plainMatches = Array.from(
    withoutDates.matchAll(
      /(\d{1,3}(?:[\s,.\u00A0]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/g
    )
  );
  if (plainMatches.length > 0) {
    const vals = plainMatches
      .map((m) => parseLiteralNumberToken(m[1]))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (vals.length > 0) {
      return Math.round(Math.max(...vals));
    }
  }

  // 5) Fallback spoken Arabic / Darija phrases
  for (const [pattern, value] of PHRASE_AMOUNTS) {
    if (pattern.test(withoutDates)) {
      return value;
    }
  }

  return 0;
}

export function parseLocalDateAndAmount(
  text: string,
  todayKey: string
): { date: string; amount: number } {
  const date = parseLocalDate(text, todayKey);
  const amount = parseLocalAmount(text);
  return { date, amount: Number.isFinite(amount) && amount > 0 ? amount : 0 };
}

export function detectLocalTransactionType(text: string): TransactionType {
  const norm = normalizeArabicText(text);
  if (
    /\b(سددت|سدد|تسديد|سداد|خلصت|خلص|دفعت|دفع|دفعه|رديت|رجعت|عطيت|مديت|بايي|paye|paid)\b/.test(
      norm
    )
  ) {
    return 'payment';
  }
  if (
    /\b(كاش|نقدا|نقد|مصروف|مصاريف|فاتوره|كهرباء|ضو|تريسيتي|ماء|غاز|نقل|طاكسي|بنزين|مازوط|كراء|ايجار|انترنت|فليكسي|cash)\b/.test(
      norm
    )
  ) {
    return 'cash_expense';
  }
  return 'debt';
}

export function matchStoreNameLocally(text: string, storeNames: string[]): string {
  if (!storeNames.length) return '';
  const normText = normalizeArabicText(text);

  const stripDefinite = (w: string) => w.replace(/^ال/, '');
  let best = '';
  let bestScore = 0;

  for (const name of storeNames) {
    const normName = normalizeArabicText(name);
    if (!normName) continue;
    if (normText.includes(normName)) {
      if (normName.length > bestScore) {
        best = name;
        bestScore = normName.length + 10;
      }
      continue;
    }
    const bareName = normName
      .split(' ')
      .map(stripDefinite)
      .filter((w) => w.length >= 2);
    for (const token of bareName) {
      if (normText.includes(token) && token.length > bestScore) {
        best = name;
        bestScore = token.length;
      }
    }
  }

  return best;
}

export function parseLocalTransactionVoice(
  transcript: string,
  storeNames: string[],
  todayKey: string
): VoiceParsedDraft {
  const cleaned = transcript.trim();
  const type = detectLocalTransactionType(cleaned);
  const { date, amount } = parseLocalDateAndAmount(cleaned, todayKey);
  const storeName = matchStoreNameLocally(cleaned, storeNames);

  return {
    type,
    amount,
    date,
    storeName,
    description: cleaned.slice(0, 120),
    notes: '',
    rawTranscript: cleaned,
    confidence: amount > 0 ? 0.85 : 0.45,
  };
}

export function getSpeechErrorArabic(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'يرجى السماح بصلاحية الميكروفون من إعدادات الهاتف أو المتصفح.';
    case 'no-speech':
      return 'لم يُلتقط أي صوت. قرّب الهاتف وتحدث بوضوح ثم أعد المحاولة.';
    case 'audio-capture':
      return 'تعذّر الوصول إلى ميكروفون الهاتف. تأكد أنه غير مستخدم بتطبيق آخر.';
    case 'network':
      return 'خدمة التعرف الصوتي بالمتصفح تتطلب تفعيل حزمة اللغة العربية على الهاتف أو استخدام ميكروفون لوحة المفاتيح أدناه.';
    case 'aborted':
      return '';
    default:
      return 'لم يتم التقاط صوت واضح. يمكنك إعادة المحاولة أو استخدام ميكروفون لوحة المفاتيح في الخانة أدناه.';
  }
}
