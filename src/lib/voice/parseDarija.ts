/**
 * Local Algerian-darija (and FR/EN) financial sentence parser.
 * Turns raw speech/text into a VoiceParsedDraft without any network call.
 * Number rules follow the app's voice spec: «مية ألف»=1000 DA,
 * «مليون»=10000 DA, «مليون ونص»=15000 DA, «خمسمية»=500 DA, etc.
 */
import type { TransactionType, VoiceParsedDraft } from '../../types/finance';
import { parseLocalAmount } from '../localVoiceParser';

export interface ParseContext {
  storeNames: string[];
  /** Stores that currently have unpaid debt (drives payment vs expense). */
  storesWithOpenDebts?: string[];
  today: string; // YYYY-MM-DD
}

const AR_MONTHS = [
  'جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت',
  'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
const FR_MONTHS = [
  'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout',
  'septembre', 'octobre', 'novembre', 'decembre',
];
const EN_MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
];

/** Lowercase, strip diacritics/accents, unify Arabic letter variants. */
export function normalizeArabic(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // tashkeel + tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/é|è|ê|ë/g, 'e')
    .replace(/à|â|ä/g, 'a')
    .replace(/î|ï/g, 'i')
    .replace(/ô|ö/g, 'o')
    .replace(/ù|û|ü/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/[.,!?؟،؛:"'«»()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAmount(normalized: string): number {
  return parseLocalAmount(normalized);
}

function extractDate(normalized: string, today: string): string {
  const now = new Date(`${today}T12:00:00`);
  const shift = (days: number): string => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };

  if (/(?:اليوم|today)/.test(normalized)) return today;
  if (/(?:البارح|البارحه|امس|أمس|yesterday|hier)/.test(normalized)) return shift(-1);

  // Optional day + month name (Algerian / French / English month names)
  const months = [...AR_MONTHS, ...FR_MONTHS, ...EN_MONTHS];
  for (const month of months) {
    const esc = month.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = normalized.match(new RegExp(`(?:^|\\s)(\\d{1,2})?\\s*(?:${esc})(?:\\s|$)`));
    if (m) {
      const idx =
        AR_MONTHS.includes(month)
          ? AR_MONTHS.indexOf(month)
          : FR_MONTHS.includes(month)
            ? FR_MONTHS.indexOf(month)
            : EN_MONTHS.indexOf(month);
      const day = m[1] ? Math.min(31, Math.max(1, Number(m[1]))) : now.getDate();
      const year = now.getFullYear();
      const candidate = `${year}-${String(idx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      // If the date is more than a week in the future, assume previous year
      if (candidate > today && (new Date(`${candidate}T12:00:00`).getTime() - now.getTime()) / 86400000 > 7) {
        return `${year - 1}-${String(idx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      return candidate;
    }
  }
  return today;
}

function matchStore(text: string, storeNames: string[]): { mentioned: string; openDebt: boolean } | null {
  const stripPrefix = (w: string): string => w.replace(/^(لل|وال|بال|كال|فال|مل|ل|و|ب|ك|ف|ن)+/, '');
  const words = text
    .split(' ')
    .map(stripPrefix)
    .filter((w) => w.length >= 3);
  let best: { mentioned: string; openDebt: boolean } | null = null;
  for (const name of storeNames) {
    const n = normalizeArabic(name);
    if (!n) continue;
    const nStripped = stripPrefix(n);
    const hit =
      text.includes(n) ||
      words.some((w) => (nStripped.includes(w) || w.includes(nStripped)) && w.length >= 3);
    if (hit) {
      const candidate = { mentioned: name, openDebt: false };
      if (!best || name.length > best.mentioned.length) best = candidate;
    }
  }
  return best;
}

function detectType(normalized: string, storeWithOpenDebt: boolean): TransactionType {
  const explicitPayment = /(?:سدد|سداد|سدت|soldé|solde|rembours)/.test(normalized);
  const payVerb = /(?:خلصت|خلص|دفعت|دفعت|أديت|اديت|payer|paye\b)/.test(normalized);
  const debtWord = /(?:دين|كريدي|ديت|دفتر|credit|dette)/.test(normalized);
  const cashWord = /(?:صرف|خرج|شريت|شرا|فاتورة|مشتريات|depens|achat|facture)/.test(normalized);

  if (explicitPayment) return 'payment';
  if (payVerb && storeWithOpenDebt) return 'payment';
  if (debtWord) return 'debt';
  if (payVerb || cashWord) return 'cash_expense';
  return 'cash_expense';
}

/** Parse a raw transcript into an editable transaction draft. Fully local. */
export function parseDarija(raw: string, ctx: ParseContext): VoiceParsedDraft {
  const normalized = normalizeArabic(raw);
  const amount = extractAmount(raw);
  const date = extractDate(normalized, ctx.today);

  const store = matchStore(normalized, ctx.storeNames);
  const openDebtStores = new Set((ctx.storesWithOpenDebts ?? []).map((s) => normalizeArabic(s)));
  const storeWithOpenDebt = store ? openDebtStores.has(normalizeArabic(store.mentioned)) : false;

  const type = detectType(normalized, storeWithOpenDebt);

  const dateExplicit = /(?:اليوم|البارح|امس|أمس|today|yesterday|hier|جانفي|فيفري|مارس|أفريل|جوان|جويلية|أوت|سبتمبر|أكتوبر|نوفمبر|ديسمبر|janvier|fevrier|mars|avril|juin|juillet|aout|septembre|octobre|novembre|december|january|february|april|june|july|august|october)/.test(normalized);
  const confidence = Math.min(
    0.95,
    0.45 + (amount > 0 ? 0.3 : 0) + (store ? 0.1 : 0) + (dateExplicit ? 0.1 : 0)
  );

  return {
    rawTranscript: raw.trim(),
    type,
    storeName: store?.mentioned ?? '',
    amount,
    date,
    description: raw.trim().slice(0, 240),
    notes: '',
    confidence,
  };
}
