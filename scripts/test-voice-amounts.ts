import assert from 'node:assert/strict';
import { parseLocalAmount } from '../src/lib/localVoiceParser';
import { parseVoiceCommand } from '../src/lib/voice/voiceCommand';
import { parseDarija } from '../src/lib/voice/parseDarija';

const cases: Array<[string, number]> = [
  // Plain & formatted digits
  ['150000', 150000],
  ['1500000', 1500000],
  ['150,000', 150000],
  ['150.000', 150000],
  ['150 000', 150000],
  ['1,500,000', 1500000],
  ['1.500.000', 1500000],
  ['1 500 000', 1500000],
  ['١٥٠٠٠٠', 150000],
  ['١٥٠٠٠٠٠', 1500000],
  ['150 000 دج', 150000],
  ['1.500.000 DA', 1500000],

  // Digit + scale words
  ['150 ألف', 150000],
  ['150 الف', 150000],
  ['50 الف', 50000],
  ['1500 الف', 1500000],
  ['1.5 مليون', 1500000],
  ['1,5 مليون', 1500000],
  ['1 مليون و 500 الف', 1500000],
  ['2 مليون ونص', 2500000],
  ['3 ملايين', 3000000],

  // Spoken Arabic / Darija word phrases (literal values!)
  ['مية وخمسين ألف', 150000],
  ['مئة وخمسون ألف', 150000],
  ['مائة وخمسين الف', 150000],
  ['مليون وخمسمائة ألف', 1500000],
  ['مليون وخمسمية الف', 1500000],
  ['مليون ونص', 1500000],
  ['مليون ونصف', 1500000],
  ['مليون', 1000000],
  ['مليونين', 2000000],
  ['مليونين ونص', 2500000],
  ['ثلاث ملايين ونص', 3500000],
  ['مية الف', 100000],
  ['ميتين الف', 200000],
  ['ميتين وخمسين الف', 250000],
  ['خمسين الف', 50000],
  ['سددت 150000 عند بقالة النور اليوم', 150000],
  ['دين مليون وخمسمية الف عند احمد', 1500000],
  ['سددت 150 ألف البارح', 150000],
  ['كاش 1.500.000 دج', 1500000],
  ['مليون وربعمائة الف', 1400000],
  ['ألفين وخمسمية', 2500],
  ['ألف', 1000],
  ['خمسمية', 500],
];

let passed = 0;
for (const [input, expected] of cases) {
  const actual = parseLocalAmount(input);
  assert.equal(actual, expected, `parseLocalAmount("${input}") expected ${expected} got ${actual}`);
  const tx = parseVoiceCommand(input, {
    stores: [{ key: 'store:1', name: 'بقالة النور' }],
    payables: [],
    todayKey: '2026-12-23',
    fallback: 'store_debt',
  });
  assert.equal(tx.amount, expected, `parseVoiceCommand("${input}") expected ${expected} got ${tx.amount}`);
  const darija = parseDarija(input, { storeNames: ['بقالة النور'], today: '2026-12-23' });
  assert.equal(darija.amount, expected, `parseDarija("${input}") expected ${expected} got ${darija.amount}`);
  passed++;
}

console.log(`PASS: ALL ${passed} VOICE AMOUNT CASES MATCHED LITERAL VALUES EXACTLY (incl. 150000 & 1500000).`);
