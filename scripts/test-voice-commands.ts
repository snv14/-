import assert from 'node:assert/strict';
import { parseVoiceCommand, type VoiceAction, type VoiceCommand } from '../src/lib/voice/voiceCommand';

const stores = [
  { key: 'store:veg', name: 'محل الخضر' },
  { key: 'store:groc', name: 'المواد الغذائية' },
  { key: 'store:nour', name: 'بقالة النور' },
];
const payables = [
  ...stores,
  { key: 'monthly:rent', name: 'كراء الدار' },
  { key: 'external:ahmed', name: 'أحمد' },
];
const run = (text: string, fallback: VoiceAction = 'store_debt') =>
  parseVoiceCommand(text, { stores, payables, todayKey: '2026-12-23', fallback });

const cases: Array<[string, Partial<VoiceCommand>, VoiceAction?]> = [
  // Stores
  ['افتح محل الجزار سقف 15000', { action: 'store_new', name: 'الجزار', amount: 15000, category: 'meat' }],
  ['زيد محل جديد فارماسي الشفاء', { action: 'store_new', name: 'فارماسي الشفاء', category: 'pharmacy' }],
  ['افتح محل الخضر', { openStoreKey: 'store:veg' }],
  // Store debts
  ['ديت من عند الخضر 1500 دج اليوم', { action: 'store_debt', targetKey: 'store:veg', amount: 1500 }],
  ['دين جديد عند محل الخضر ألفين دينار البارح', { action: 'store_debt', targetKey: 'store:veg', amount: 2000, date: '2026-12-22' }],
  ['سجل دين لبقالة النور 700', { action: 'store_debt', targetKey: 'store:nour', amount: 700 }],
  // Payments
  ['سددت 2000 للخضر', { action: 'payment', targetKey: 'store:veg', amount: 2000 }],
  ['سدد دين إلى أحمد 5000 دينار', { action: 'payment', targetKey: 'external:ahmed', amount: 5000 }],
  ['خلصت لأحمد كامل', { action: 'payment', targetKey: 'external:ahmed', payAll: true, amount: 0 }],
  ['خلصت الكراء 20000', { action: 'payment', targetKey: 'monthly:rent', amount: 20000 }],
  ['سددت المواد الغذايه ثلاثة آلاف', { action: 'payment', targetKey: 'store:groc', amount: 3000 }],
  ['سدد دين 500', { action: 'payment', targetKey: '', amount: 500 }],
  // Other sections
  ['دين شهري الأنترنت 3000 غدوة', { action: 'monthly_debt', name: 'الأنترنت', amount: 3000, date: '2026-12-24' }],
  ['دين خارجي لأمين 10000', { action: 'external_debt', name: 'أمين', amount: 10000 }],
  ['تسلفت من عند يوسف 4000 دج', { action: 'external_debt', name: 'يوسف', amount: 4000 }],
  ['شريت الخبز بـ 200 دينار', { action: 'purchase', amount: 200 }],
  ['دفعت فاتورة الكهرباء 3500', { action: 'expense', amount: 3500 }],
  ['دخلني 8000 دينار', { action: 'income', amount: 8000 }],
  ['1200 اليوم', { action: 'purchase', amount: 1200 }, 'purchase'],
  // Navigation
  ['افتح ديون الشهر', { openPage: 'monthly-debts' }],
  ['وريني المحلات', { openPage: 'stores' }],
  ['افتح التقارير', { openPage: 'reports' }],
];
let failed = 0;
for (const [text, expected, fallback] of cases) {
  const got = run(text, fallback) as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(expected)) {
    if (got[key] !== value) {
      failed += 1;
      console.error(`FAIL "${text}": ${key} = ${JSON.stringify(got[key])}, expected ${JSON.stringify(value)}`);
    }
  }
}
assert.equal(failed, 0);
console.log(`PASS: ALL ${cases.length} VOICE COMMANDS MATCHED.`);
