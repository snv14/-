/**
 * Receipt OCR: runs Tesseract (ara + fra + eng) fully on-device, then extracts
 * the amount and date from the recognized text. No network calls.
 */
import { createWorker } from 'tesseract.js';

let workerPromise: Promise<Awaited<ReturnType<typeof createWorker>>> | null = null;

async function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker(['ara', 'fra', 'eng'], 1, {
      corePath: '/tesseract/',
      langPath: '/tesseract/',
      workerPath: '/tesseract/worker.min.js',
      gzip: true,
      logger: () => {},
      errorHandler: () => {},
    });
  }
  return workerPromise;
}

/** Recognize text in an image blob. Returns the raw recognized text. */
export async function ocrImage(image: Blob): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(image);
  return (data?.text ?? '').trim();
}

export interface ReceiptFields {
  amount: number;
  /** YYYY-MM-DD when a date was found, otherwise ''. */
  date: string;
  merchant: string;
  raw: string;
}

function parseNumberToken(token: string): number {
  let t = token.replace(/\s/g, '');
  // Both separators present: the last one is the decimal separator
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const decimals = t.length - lastComma - 1;
    t = decimals === 2 ? t.replace(',', '.') : t.replace(/,/g, '');
  } else if (lastDot >= 0) {
    const decimals = t.length - lastDot - 1;
    // "1.500" is a thousands group in European format when exactly 3 digits follow
    if (decimals === 3 && t.length >= 5) t = t.replace(/\./g, '');
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Pull amount / date / merchant out of OCR text (Algerian receipts: dd/mm/yyyy). */
export function extractReceiptFields(text: string): ReceiptFields {
  const raw = text.trim();
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // ---- Amount: prefer an explicit total line, else the largest number ----
  let amount = 0;
  const totalLine = lines.find((l) =>
    /(?:total|montant|montant\s+total|suma|summe|المجموع|الإجمالي|المجموع\s+الكلي|الجمع)/i.test(l)
  );
  if (totalLine) {
    const m = totalLine.match(/(\d[\d\s.,]*)/);
    if (m) amount = parseNumberToken(m[1]);
  }
  if (amount <= 0) {
    for (const l of lines) {
      const matches = l.match(/\d[\d\s.,]{1,14}/g) ?? [];
      for (const cand of matches) {
        const n = parseNumberToken(cand);
        if (n > amount) amount = n;
      }
    }
    // A lone tiny number (a quantity) is not an amount
    if (amount < 1) amount = 0;
  }

  // ---- Date: dd/mm/yyyy (Algeria) or yyyy-mm-dd ----
  let date = '';
  const iso = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const slash = raw.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (iso) {
    date = `${iso[1]}-${iso[2]}-${iso[3]}`;
  } else if (slash) {
    const day = Number(slash[1]);
    const month = Number(slash[2]);
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // ---- Merchant: first short line that is not pure numbers ----
  const merchant =
    lines.find((l) => l.length >= 3 && l.length <= 60 && !/^\d+[\d\s.,:/-]*$/.test(l)) ?? '';

  return { amount: Math.round(amount), date, merchant, raw };
}
