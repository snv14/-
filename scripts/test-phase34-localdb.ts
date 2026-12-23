import assert from 'node:assert/strict';

// Mock minimal browser window + localStorage before importing localDb
const store = new Map<string, string>();
const fakeLocalStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => {
    store.clear();
  },
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
};

Object.defineProperty(globalThis, 'window', {
  value: { localStorage: fakeLocalStorage },
  configurable: true,
});

import {
  createDailyPurchaseLocal,
  createExternalDebtLocal,
  createMonthlyDebtLocal,
  createOtherIncomeLocal,
  deleteDailyPurchaseLocal,
  deleteMonthlyDebtLocal,
  deleteOtherIncomeLocal,
  executeSafeMonthlyRolloverLocal,
  loadLocalDb,
  recordExternalDebtPaymentLocal,
  recordMonthlyDebtPaymentLocal,
  reopenClosedMonthLocal,
  restoreTrashItemLocal,
  updateBudgetSettingsLocal,
  updateDailyPurchaseLocal,
  updateOtherIncomeLocal,
} from '../src/lib/localDb';
import { computeMonthlyFinancials, runAccountingAudit } from '../src/lib/accountingEngine';
import { LOCAL_DB_STORAGE_KEY } from '../src/lib/backup';
import type { UserProfile } from '../src/types/finance';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const profile: UserProfile = {
  uid: 'local-user',
  fullName: 'مختبر',
  email: 'test@example.com',
  avatarId: '1',
  monthlySalary: 50000,
  payday: 25,
  currency: 'DZD',
  savingsGoal: 5000,
  onboardingComplete: true,
  notificationsEnabled: true,
  browserNotifications: false,
  theme: 'light',
  securityPinHash: '',
  activeMonthKey: '2026-11',
};

// Seed profile directly into localStorage
fakeLocalStorage.setItem(
  LOCAL_DB_STORAGE_KEY,
  JSON.stringify({
    profile,
    stores: [],
    debts: [],
    transactions: [],
    budgets: [],
    rollovers: [],
    notifications: [],
    contactMessages: [],
    externalDebts: [],
    monthlyDebts: [],
    dailyPurchases: [],
    trash: [],
    receipts: [],
  })
);

test('1. Pre-migration backup is automatically created once on first load of existing DB', () => {
  const state = loadLocalDb();
  assert.ok(state.profile);
  const backupKeys = Array.from(store.keys()).filter((k) =>
    k.startsWith(`${LOCAL_DB_STORAGE_KEY}_backup_`)
  );
  assert.equal(backupKeys.length, 1);
});

test('2. Other income CRUD + idempotency + trash restore works cleanly', () => {
  const inc1 = createOtherIncomeLocal({
    label: 'مكافأة',
    amount: 12000,
    date: '2026-11-05',
    source: 'عمل',
    clientMutationId: 'mut-inc-001',
  });
  const incDup = createOtherIncomeLocal({
    label: 'مكافأة',
    amount: 12000,
    date: '2026-11-05',
    clientMutationId: 'mut-inc-001',
  });
  assert.equal(inc1.id, incDup.id);
  assert.equal(loadLocalDb().otherIncomes.length, 1);

  updateOtherIncomeLocal(inc1.id, { label: 'مكافأة محدثة', amount: 15000, date: '2026-11-06' });
  assert.equal(loadLocalDb().otherIncomes[0].amount, 15000);

  deleteOtherIncomeLocal(inc1.id);
  assert.equal(loadLocalDb().otherIncomes.length, 0);
  const trashItem = loadLocalDb().trash.find((t) => t.entityType === 'other_income');
  assert.ok(trashItem);

  restoreTrashItemLocal(trashItem.id);
  assert.equal(loadLocalDb().otherIncomes.length, 1);
  assert.equal(loadLocalDb().otherIncomes[0].amount, 15000);
});

test('3. Monthly debt preserves original due date and records dated paymentHistory with duplicate/overpay guards', () => {
  const md = createMonthlyDebtLocal({
    name: 'إيجار نوفمبر',
    amount: 30000,
    paymentDate: '2026-11-01',
    monthKey: '2026-11',
  });
  assert.equal(md.originalDueDate, '2026-11-01');

  recordMonthlyDebtPaymentLocal(md.id, 10000, '2026-11-10', {
    clientMutationId: 'mut-md-1',
    fundingSource: 'salary',
  });
  // Idempotent retry
  recordMonthlyDebtPaymentLocal(md.id, 10000, '2026-11-10', {
    clientMutationId: 'mut-md-1',
    fundingSource: 'salary',
  });
  // Second partial payment on later date
  recordMonthlyDebtPaymentLocal(md.id, 20000, '2026-11-20', {
    clientMutationId: 'mut-md-2',
    fundingSource: 'salary',
  });

  const saved = loadLocalDb().monthlyDebts.find((d) => d.id === md.id)!;
  assert.equal(saved.originalDueDate, '2026-11-01');
  assert.equal(saved.paymentDate, '2026-11-01'); // NOT overwritten!
  assert.equal(saved.paidAmount, 30000);
  assert.equal(saved.remainingAmount, 0);
  assert.equal(saved.status, 'paid');
  assert.equal(saved.paymentHistory?.length, 2);

  // Overpay rejected
  assert.throws(() => recordMonthlyDebtPaymentLocal(md.id, 500, '2026-11-21'));
});

test('4. External debt records dated payments with salary vs external funding source and prevents overpayment', () => {
  const ed = createExternalDebtLocal({
    personName: 'يوسف',
    debtName: 'سلفة صيانة',
    amount: 40000,
    dueDate: '2026-11-28',
  });

  recordExternalDebtPaymentLocal(ed.id, 25000, {
    paymentDate: '2026-11-15',
    fundingSource: 'salary',
    clientMutationId: 'mut-ext-1',
  });
  // Duplicate ignored
  recordExternalDebtPaymentLocal(ed.id, 25000, {
    paymentDate: '2026-11-15',
    fundingSource: 'salary',
    clientMutationId: 'mut-ext-1',
  });
  recordExternalDebtPaymentLocal(ed.id, 5000, {
    paymentDate: '2026-11-18',
    fundingSource: 'external',
    clientMutationId: 'mut-ext-2',
  });

  assert.throws(() =>
    recordExternalDebtPaymentLocal(ed.id, 15000, { paymentDate: '2026-11-19' })
  );

  const saved = loadLocalDb().externalDebts.find((d) => d.id === ed.id)!;
  assert.equal(saved.paidAmount, 30000);
  assert.equal(saved.remainingAmount, 10000);
  assert.equal(saved.paymentHistory?.length, 2);
});

test('5. Daily purchases stay independent of stores and roll up into central cash-basis deficit', () => {
  const dp = createDailyPurchaseLocal({ date: '2026-11-08', amount: 25000 });
  assert.equal(loadLocalDb().stores.length, 0);

  // Nov inflows = salary(50k) + otherIncome(15k) = 65k
  // Nov salary outflows = monthlyDebtPay(30k) + extPayFromSalary(25k) + dailyPurchase(25k) = 80k
  // Nov closing cash balance = -15,000 (cash deficit!)
  const state = loadLocalDb();
  const nov = computeMonthlyFinancials({
    activeMonthKey: '2026-11',
    salary: 50000,
    stores: state.stores,
    debts: state.debts,
    transactions: state.transactions,
    dailyPurchases: state.dailyPurchases,
    externalDebts: state.externalDebts,
    monthlyDebts: state.monthlyDebts,
    otherIncomes: state.otherIncomes,
    budgets: state.budgets,
  });
  assert.equal(nov.closingCashBalance, -15000);
  assert.equal(nov.cashDeficit, 15000);
  assert.equal(nov.externalDebtPaymentsFromExternal, 5000);
  assert.equal(dp.amount, 25000);
});

test('6. Rollover persists cash deficit separately, locks closed month across ALL mutations, and preserves profile salary unless requested', () => {
  const stateBefore = loadLocalDb();
  const res = executeSafeMonthlyRolloverLocal(
    stateBefore.profile!,
    '2026-11',
    '2026-12',
    55000,
    7000
  );

  assert.equal(res.alreadyCompleted, false);
  assert.equal(res.carriedCashBalance, -15000);
  assert.equal(res.carriedCashDeficit, 15000);

  const after = loadLocalDb();
  // Default profile salary must NOT be silently overwritten
  assert.equal(after.profile?.monthlySalary, 50000);
  assert.equal(after.profile?.activeMonthKey, '2026-12');

  const novBudget = after.budgets.find((b) => b.monthKey === '2026-11')!;
  const decBudget = after.budgets.find((b) => b.monthKey === '2026-12')!;
  assert.equal(novBudget.status, 'closed');
  assert.equal(novBudget.closingCashBalance, -15000);
  assert.equal(novBudget.cashDeficit, 15000);
  assert.equal(decBudget.openingCashBalance, -15000);

  // All edits inside closed November MUST throw
  assert.throws(() => updateBudgetSettingsLocal('2026-11', 60000, 0));
  assert.throws(() => createDailyPurchaseLocal({ date: '2026-11-22', amount: 1000 }));
  assert.throws(() =>
    updateDailyPurchaseLocal(after.dailyPurchases[0].id, { date: '2026-11-22', amount: 1000 })
  );
  assert.throws(() => deleteDailyPurchaseLocal(after.dailyPurchases[0].id));
  assert.throws(() =>
    createOtherIncomeLocal({ label: 'متأخر', amount: 500, date: '2026-11-25' })
  );
  assert.throws(() =>
    createMonthlyDebtLocal({ name: 'دين متأخر', amount: 1000, paymentDate: '2026-11-25' })
  );
  assert.throws(() => deleteMonthlyDebtLocal(after.monthlyDebts[0].id));
  assert.throws(() =>
    recordExternalDebtPaymentLocal(after.externalDebts[0].id, 1000, {
      paymentDate: '2026-11-25',
    })
  );

  // Deficit stays visible in December!
  const dec = computeMonthlyFinancials({
    activeMonthKey: '2026-12',
    salary: decBudget.salary,
    openingCashBalance: decBudget.openingCashBalance,
    stores: after.stores,
    debts: after.debts,
    transactions: after.transactions,
    dailyPurchases: after.dailyPurchases,
    externalDebts: after.externalDebts,
    monthlyDebts: after.monthlyDebts,
    otherIncomes: after.otherIncomes,
    budgets: after.budgets,
    rollovers: after.rollovers,
  });
  assert.equal(dec.openingCashBalance, -15000);
  assert.equal(dec.closingCashBalance, 40000); // 55,000 - 15,000 carried deficit!
  assert.equal(dec.externalDebtsRemainingAll, 10000); // separate from cash deficit
});

test('7. Audited reopen requires explicit reason and unlocks month with audit log', () => {
  assert.throws(() => reopenClosedMonthLocal('2026-11', '   '));
  reopenClosedMonthLocal('2026-11', 'تصحيح فاتورة مشتريات يومية');

  const after = loadLocalDb();
  const novBudget = after.budgets.find((b) => b.monthKey === '2026-11')!;
  assert.equal(novBudget.status, 'open');
  assert.equal(novBudget.reopenReason, 'تصحيح فاتورة مشتريات يومية');
  assert.ok(novBudget.reopenedAt);

  // Now December/November audit passes cleanly
  const report = runAccountingAudit({
    stores: after.stores,
    debts: after.debts,
    transactions: after.transactions,
    dailyPurchases: after.dailyPurchases,
    monthlyDebts: after.monthlyDebts,
    externalDebts: after.externalDebts,
    budgets: after.budgets,
  });
  assert.equal(report.healthy, true);
  assert.equal(report.errorsCount, 0);
  assert.equal(report.warningsCount, 0);
});

console.log(`\nALL ${passed} PHASE 3 & 4 LOCALDB TESTS PASSED.`);
