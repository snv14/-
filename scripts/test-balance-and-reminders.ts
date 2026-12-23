import assert from 'node:assert/strict';
import { computeDashboardSummary } from '../src/lib/calculations';
import { buildDueReminders, getDueStage, listOpenDues } from '../src/lib/dueReminders';
import type { DailyPurchase, DebtCard, ExternalDebt, MonthlyDebt, Store, Transaction } from '../src/types/finance';
import { parseLocalDate } from '../src/lib/localVoiceParser';

const debt = (o: Partial<DebtCard>) =>
  ({ id: 'd1', storeId: 's1', storeName: 'الخضر', originMonthKey: '2026-12', originalAmount: 10000, paidAmount: 0, remainingAmount: 10000, dueDate: '', ...o }) as DebtCard;
const pay = (id: string, debtId: string, amount: number, monthKey: string) =>
  ({ id, clientMutationId: id, debtId, storeId: 's1', type: 'payment', amount, monthKey, date: `${monthKey}-10` }) as Transaction;
const monthly = (o: Partial<MonthlyDebt>) =>
  ({ id: 'm1', name: 'كراء', amount: 20000, paidAmount: 0, remainingAmount: 20000, monthKey: '2026-12', paymentDate: '2026-12-25', ...o }) as MonthlyDebt;
const purchases = [{ id: 'p1', date: '2026-12-05', amount: 5000 }] as DailyPurchase[];
const cash = { id: 'c1', clientMutationId: 'c1', type: 'cash_expense', amount: 1000, monthKey: '2026-12', date: '2026-12-02' } as Transaction;
const income = [{ id: 'i1', clientMutationId: 'i1', label: 'x', amount: 2000, date: '2026-12-03', monthKey: '2026-12' }] as never;
const sum = (debts: DebtCard[], tx: Transaction[], md: MonthlyDebt[], month = '2026-12') =>
  computeDashboardSummary(60000, month, [] as Store[], debts, tx, purchases, [], md, { otherIncomes: income });

// 60000 + 2000 - 1000 - 5000 - 10000 - 20000
const unpaid = sum([debt({})], [cash], [monthly({})]);
assert.equal(unpaid.netAfterAllDebts, 26000);
assert.equal(unpaid.totalFormulaDeductions, 36000);
console.log('PASS: 1. Unpaid store and monthly debts are deducted from the salary');

const paid = sum(
  [debt({ paidAmount: 10000, remainingAmount: 0 })],
  [cash, pay('t1', 'd1', 10000, '2026-12')],
  [monthly({ paidAmount: 5000, remainingAmount: 15000, paymentHistory: [{ id: 'h', clientMutationId: 'h', amount: 5000, date: '2026-12-20', monthKey: '2026-12', fundingSource: 'salary', createdAt: '' }] })]
);
assert.equal(paid.netAfterAllDebts, 26000);
console.log('PASS: 2. Paying a debt does not deduct it a second time');

const carried = debt({ originMonthKey: '2026-11', paidAmount: 7000, remainingAmount: 3000 });
const txs = [pay('a', 'd1', 4000, '2026-11'), pay('b', 'd1', 3000, '2026-12')];
assert.equal(sum([carried], txs, []).storeCommitments, 6000);
assert.equal(sum([carried], txs, [], '2026-11').storeCommitments, 10000);
assert.equal(sum([carried], txs, [], '2026-10').storeCommitments, 0);
console.log('PASS: 3. A debt carried from an older month only counts what was still owed');

const sources = {
  debts: [debt({ dueDate: '2026-12-25' }), debt({ id: 'done', dueDate: '2026-12-25', remainingAmount: 0 })],
  monthlyDebts: [monthly({ paymentDate: '2026-12-24' })],
  externalDebts: [{ id: 'e1', personName: 'يوسف', remainingAmount: 100, dueDate: '2026-12-20' }] as ExternalDebt[],
};
const now = new Date(2026, 11, 23, 14, 0);
const reminders = buildDueReminders(sources, now);
assert.deepEqual(
  reminders.map((r) => [r.at.getDate(), r.at.getHours(), r.title]),
  [
    [24, 9, 'موعد السداد اليوم: كراء'],
    [24, 12, 'موعد السداد غداً: الخضر'],
    [25, 9, 'موعد السداد اليوم: الخضر'],
  ]
);
assert.equal(new Set(reminders.map((r) => r.id)).size, 3);
assert.deepEqual(reminders, buildDueReminders(sources, now).map((r) => r));
console.log('PASS: 4. Reminders fire 24h and 3h before noon of the due date, never for paid debts');

const stage = (i: number) => getDueStage(listOpenDues(sources)[i], now);
assert.deepEqual([stage(0), stage(1), stage(2)], [null, 'due_soon', 'overdue']);
console.log('PASS: 5. In-app alerts cover store, monthly and external debts');

for (const [text, day] of [
  ['شريت البارح خبز', '2026-12-22'], ['دفعت أمس 500', '2026-12-22'], ['بالأمس 500', '2026-12-22'], ['hier 500', '2026-12-22'],
  ['غدوة نخلص', '2026-12-24'], ['غداً 500', '2026-12-24'], ['أول أمس 500', '2026-12-21'],
  ['الغداء 500 دينار', '2026-12-23'], ['الخامس 500', '2026-12-23'], ['تغديت 500', '2026-12-23'],
]) {
  assert.equal(parseLocalDate(text, '2026-12-23'), day, text);
}
console.log('PASS: 6. Day words are matched as whole words');
