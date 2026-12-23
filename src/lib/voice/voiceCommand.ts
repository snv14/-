/**
 * Turns a spoken or typed sentence (Darija, Arabic, some French) into one action
 * of the app. The result only pre-fills a form: nothing is saved without review.
 */
import type { AppPage, StoreCategory } from '../../types/finance';
import {
  ARABIC_WORD_VALUES,
  normalizeArabicText,
  parseLocalAmount,
  parseLocalDate,
} from '../localVoiceParser';

export type VoiceAction =
  | 'store_new'
  | 'store_debt'
  | 'payment'
  | 'monthly_debt'
  | 'external_debt'
  | 'purchase'
  | 'expense'
  | 'income';

/** Something that can be named in the sentence. `key` is "store:id", "monthly:id" or "external:id". */
export interface VoiceTarget {
  key: string;
  name: string;
}

export interface VoiceContext {
  stores: VoiceTarget[];
  /** Everything that still has something to pay. */
  payables: VoiceTarget[];
  todayKey: string;
  /** Used when the sentence does not say what to do (depends on the open page). */
  fallback: VoiceAction;
}

export interface VoiceCommand {
  action: VoiceAction;
  amount: number;
  date: string;
  /** Name for a new store, monthly debt or person. */
  name: string;
  /** Matching existing target, or "" when none was recognised. */
  targetKey: string;
  /** Pay everything that is left. */
  payAll: boolean;
  category: StoreCategory;
  /** The sentence only asks to open a page. */
  openPage?: AppPage;
  openStoreKey?: string;
}

/** Whole-word test on normalized text. JavaScript's \b does not work with Arabic letters. */
function has(norm: string, words: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:و|ف)?(?:${words})(?![\\p{L}\\p{N}])`, 'u').test(norm);
}

const OPEN = 'افتح|افتحي|نفتح|حل|حلي|ادخل|روح|اذهب|وريني|ورينا|اعرض|ouvre|ouvrir|open|show';
const ADD =
  'زيد|زيدي|نزيد|زد|اضف|اضافه|ضيف|نضيف|انشي|انشاء|دير|ديري|ندير|سجل|سجلي|ajoute|ajouter|creer|cree|add|create|new|nouveau';
const SHOP = 'محل|المحل|حانوت|الحانوت|متجر|دكان|magasin|boutique|store|shop';
const DEBT = 'دين|الدين|ديون|الديون|بالدين|كريدي|الكريدي|بالكريدي|credit|dette|debt';
const PAY =
  'سدد|سددت|نسدد|سددي|تسديد|سداد|السداد|خلص|خلصت|نخلص|دفع|دفعت|ندفع|ادفع|دفعه|رجعت|نرجع|رديت|نرد|عطيت|نعطي|paye|payer|paie|paid|pay';
const BUY = 'شريت|شرينا|نشري|اشتريت|شراء|مشتريات|المشتريات|تسوقت|قضيت|achete|achat|achats|bought';
const LOAN = 'خارجي|خارجيه|الخارجي|سلف|سلفه|سلفت|تسلفت|سلفني|سلفلي|قرض|emprunt|pret|loan';
const MONTHLY = 'شهري|الشهري|شهريه|mensuel|monthly';
const INCOME = 'دخل|دخلني|دخلوني|مدخول|ايراد|منحه|قبضت|ربحت|prime|revenu|income';
const EXPENSE =
  'كاش|نقدا|نقد|نقدي|مصروف|مصاريف|صرفت|فاتوره|الفاتوره|كهرباء|الكهرباء|ضو|الضو|تريسيتي|ماء|الماء|غاز|الغاز|نقل|طاكسي|تاكسي|بنزين|ليسونس|مازوط|كراء|الكراء|ايجار|انترنت|الانترنت|فليكسي|facture|cash';
const ALL = 'كامل|كاملا|كامله|كل|الكل|كلش|قاع|tout|all';

const PAGES: Array<[string, AppPage]> = [
  ['ديون الشهر|الديون الشهريه|ديون شهريه|دين الشهر', 'monthly-debts'],
  ['ديون خارجيه|الديون الخارجيه|الخارجيه', 'external-debts'],
  ['المحلات|محلات|الحوانت|magasins|stores', 'stores'],
  ['المشتريات|مشتريات|achats|purchases', 'daily-log'],
  ['السداد|المدفوعات|paiements|payments', 'payments'],
  ['بطاقات الديون|بطاقات الدين|بطاقات|الديون|ديون|dettes|debts', 'debts'],
  ['الميزانيه|ميزانيه|budget', 'budget'],
  ['الترحيل|ترحيل', 'rollover'],
  ['التقارير|تقارير|التقرير|rapports|reports', 'reports'],
  ['التنبيهات|تنبيهات|الاشعارات|اشعارات|notifications', 'notifications'],
  ['الاعدادات|اعدادات|parametres|settings', 'settings'],
  ['الملف الشخصي|حسابي|profil|profile', 'profile'],
  ['سله المحذوفات|المحذوفات|corbeille|trash', 'trash'],
  ['الرييسيه|accueil|home', 'dashboard'],
];

const CATEGORY_WORDS: Array<[string, StoreCategory]> = [
  ['خضر|خضره|خضار|خضرا|legumes', 'vegetables'],
  ['فواكه|فاكهه|فاكيه|fruits', 'fruits'],
  ['صيدليه|دواء|فارماسي|pharmacie|pharmacy', 'pharmacy'],
  ['حليب|البان|لبن|lait', 'dairy'],
  ['لحم|لحوم|جزار|قصاب|بوشي|boucherie', 'meat'],
  ['ملابس|حوايج|لبسه|vetements', 'clothing'],
  ['وقود|بنزين|محطه|station', 'fuel'],
  ['كتب|مكتبه|قرطاسيه|librairie', 'books'],
  ['مواد غذاييه|غذاييه|بقاله|بقال|عطار|عطريه|سوبيرات|epicerie|superette', 'groceries'],
];

/** Words that carry the command, never the name. */
const NOISE = new RegExp(
  `^(?:و|ف)?(?:${[
    OPEN, ADD, SHOP, DEBT, PAY, BUY, LOAN, MONTHLY, INCOME, ALL,
    'جديد|جديده|شهر|الشهر|لي|ليا|عندي|على|علي|الى|الي|من|عند|عندو|في|لمحل|للمحل|لحانوت|باسم|اسمه|اسمو|سميه',
    'سقف|بسقف|السقف|مبلغ|بمبلغ|قيمه|بقيمه|دج|دينار|دنانير|دا|da|dzd|dinar|dinars|plafond',
    'ديت|خذيت|جبت|انا|راني|هذا|هذه|نهار|يوم|بتاريخ|تاريخ|بواسطه|le|la|les|a|au|de|du|des|un|une|chez|the|to|for',
    'اليوم|البارح|البارحه|امس|اول|غدوه|غدا|بكره|hier|aujourd\'hui|demain|today|yesterday|tomorrow',
    'الف|الاف|الفين|مليون|ملايين|مليونين|مليار|نص|نصف|و|mille|cent|cents|million',
    'جانفي|فيفري|مارس|افريل|ماي|جوان|جويليه|اوت|سبتمبر|اكتوبر|نوفمبر|ديسمبر',
  ].join('|')})$`,
  'u'
);

function isNumberWord(word: string): boolean {
  const bare = word.replace(/^(?:ب|و)(?=.{3})/, '');
  return /\d/.test(word) || word in ARABIC_WORD_VALUES || bare in ARABIC_WORD_VALUES || NOISE.test(bare);
}

/** What is left of the sentence once commands, amounts and dates are removed. */
function extractName(transcript: string): string {
  const kept = transcript
    .replace(/[«»"“”،,.!؟?:؛]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((word) => {
      const norm = normalizeArabicText(word);
      return norm && !NOISE.test(norm) && !isNumberWord(norm);
    });
  if (kept.length === 0) return '';
  // "لأحمد" -> "أحمد", "للخضر" -> "الخضر"
  kept[0] = kept[0].replace(/^لل(?=.{2})/, 'ال').replace(/^ل(?=[أإآ])/, '');
  return kept.join(' ').slice(0, 80);
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

const bareWord = (word: string) => {
  const bare = word.replace(/^(?:و|ف)?(?:لل|بال|ال)/, '');
  return bare.length >= 2 ? bare : word;
};

function wordScore(spoken: string, wanted: string): number {
  let best = 0;
  // "لاحمد" may be "ل" + "احمد"
  for (const form of new Set([bareWord(spoken), spoken.replace(/^[لب](?=.{3})/, '')])) {
    if (form === wanted) return 1;
    // Speech recognition often misses one letter; short words must match exactly.
    if (wanted.length >= 4 && form.length >= 3) {
      best = Math.max(best, 1 - distance(form, wanted) / Math.max(form.length, wanted.length));
    }
  }
  return best >= 0.75 ? best : 0;
}

const GENERIC = /^(?:محل|محلات|حانوت|متجر|دكان|دين|صاحب|مواد|اخري|شهري|خارجي|عمي|الحاج)$/;

export function matchVoiceTarget(transcript: string, targets: VoiceTarget[]): VoiceTarget | null {
  const spoken = normalizeArabicText(transcript.replace(/[«»"“”،,.!؟?:؛]/g, ' ')).split(' ');
  let best: VoiceTarget | null = null;
  let bestScore = 0;
  for (const target of targets) {
    const wanted = normalizeArabicText(target.name).split(' ').map(bareWord);
    const useful = wanted.filter((w) => w.length >= 2 && !GENERIC.test(w));
    if (useful.length === 0) continue;
    const scores = useful.map((w) => Math.max(...spoken.map((s) => wordScore(s, w))));
    const total = scores.reduce((sum, s) => sum + s, 0);
    // Prefer more matched words, then names with fewer unspoken words.
    const score = total + total / useful.length / 10;
    if (total > 0 && score > bestScore) {
      best = target;
      bestScore = score;
    }
  }
  return best;
}

export function parseVoiceCommand(transcript: string, ctx: VoiceContext): VoiceCommand {
  const norm = normalizeArabicText(transcript.replace(/[«»"“”،!؟?:؛]/g, ' '));
  const amount = Math.max(0, parseLocalAmount(transcript));
  const command: VoiceCommand = {
    action: ctx.fallback,
    amount,
    date: parseLocalDate(transcript, ctx.todayKey),
    name: '',
    targetKey: '',
    payAll: false,
    category: CATEGORY_WORDS.find(([words]) => has(norm, `(?:ال|لل|بال)?(?:${words})`))?.[1] ?? 'other',
  };

  const debtWord = has(norm, DEBT);
  const store = matchVoiceTarget(transcript, ctx.stores);

  // "افتح محل ..." opens it when it exists and creates it otherwise.
  const verbThenShop = new RegExp(
    `(?<![\\p{L}\\p{N}])(${OPEN}|${ADD})\\s+(?:لي\\s+|ليا\\s+|un\\s+|une\\s+|le\\s+|a\\s+|new\\s+|nouveau\\s+)*(?:${SHOP})(?![\\p{L}\\p{N}])`,
    'u'
  ).exec(norm);
  const newShop = has(norm, `(?:${SHOP}) جديد`);
  if ((verbThenShop || newShop) && !debtWord) {
    const opening = Boolean(verbThenShop && has(verbThenShop[1], OPEN));
    if (store && opening && !newShop && amount === 0) return { ...command, openStoreKey: store.key };
    return { ...command, action: 'store_new', name: extractName(transcript) };
  }

  if (amount === 0 && has(norm, OPEN)) {
    const page = PAGES.find(([words]) => has(norm, words));
    if (page) return { ...command, openPage: page[1] };
    if (store) return { ...command, openStoreKey: store.key };
  }

  if (has(norm, PAY)) {
    const target = matchVoiceTarget(transcript, ctx.payables);
    // "دفعت فاتورة الكهرباء" is an expense unless it is one of the user's debts.
    if (target || debtWord || !has(norm, EXPENSE)) {
      return {
        ...command,
        action: 'payment',
        targetKey: target?.key ?? '',
        payAll: amount === 0 && has(norm, ALL),
      };
    }
    return { ...command, action: 'expense' };
  }

  if (has(norm, LOAN)) return { ...command, action: 'external_debt', name: extractName(transcript) };
  if (debtWord && has(norm, `${MONTHLY}|شهر|الشهر`)) {
    return { ...command, action: 'monthly_debt', name: extractName(transcript) };
  }
  if (has(norm, INCOME)) return { ...command, action: 'income' };
  if (debtWord || has(norm, 'ديت|خذيت')) {
    // A debt that names no known store keeps the page's own kind of debt.
    const own = ctx.fallback === 'monthly_debt' || ctx.fallback === 'external_debt';
    if (!store && own) return { ...command, name: extractName(transcript) };
    return { ...command, action: 'store_debt', targetKey: store?.key ?? '' };
  }
  if (has(norm, BUY)) return { ...command, action: 'purchase' };
  if (has(norm, EXPENSE)) return { ...command, action: 'expense' };

  if (ctx.fallback === 'payment') {
    return { ...command, targetKey: matchVoiceTarget(transcript, ctx.payables)?.key ?? '' };
  }
  if (ctx.fallback === 'store_debt') return { ...command, targetKey: store?.key ?? '' };
  return { ...command, name: extractName(transcript) };
}
