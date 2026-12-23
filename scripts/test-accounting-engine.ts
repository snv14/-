import assert from 'node:assert/strict';
import {
  buildUnifiedLedger,
  computeMonthlyFinancials,
  runAccountingAudit,
} from '../src/lib/accountingEngine';
import {
  createLocalDbBackup,
  ensurePreMigrationBackup,
  listLocalDbBackups,
  LOCAL_DB_STORAGE_KEY,
  restoreLocalDbBackup,
  type StorageAdapter,
} from '../src/lib/backup';
import type {
  DailyPurchase,
  DebtCard,
  ExternalDebt,
  MonthlyBudget,
  MonthlyDebt,
  OtherIncomeEntry,
  RolloverLog,
  Store,
  Transaction,
} from '../src/types/finance';

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const monthKey = '2026-12';
const stores: Store[] = [
  {
    id: 'store-1',
    ownerId: 'local-user',
    name: 'بقالة النور',
    category: 'groceries',
    icon: 'store',
    imageUrl: '',
    ownerName: 'أحمد',
    phone: '',
    address: '',
    debtCap: 20000,
    totalDebts: 15000,
    totalPaid: 5000,
    remainingBalance: 10000,
    isArchived: false,
    lastTransactionAt: '2026-12-05T10:00:00Z',
  },
];

const debts: DebtCard[] = [
  {
    id: 'debt-1',
    ownerId: 'local-user',
    debtNumber: 1,
    storeId: 'store-1',
    storeName: 'بقالة النور',
    originalDate: '2026-12-01',
    originMonthKey: monthKey,
    currentMonthKey: monthKey,
    isRolledOver: false,
    rolledFromMonth: '',
    originalAmount: 15000,
    paidAmount: 5000,
    remainingAmount: 10000,
    status: 'partial',
    description: 'مواد غذائية',
    notes: '',
    dueDate: '2026-12-25',
    entryMethod: 'manual',
  },
];

const transactions: Transaction[] = [
  {
    id: 'tx-debt-1',
    ownerId: 'local-user',
    clientMutationId: 'mut-debt-1',
    storeId: 'store-1',
    storeName: 'بقالة النور',
    debtId: 'debt-1',
    type: 'debt',
    amount: 15000,
    monthKey,
    date: '2026-12-01',
    time: '09:00',
    description: 'تسجيل دين',
    notes: '',
    entryMethod: 'manual',
  },
  {
    id: 'tx-pay-1',
    ownerId: 'local-user',
    clientMutationId: 'mut-pay-1',
    storeId: 'store-1',
    storeName: 'بقالة النور',
    debtId: 'debt-1',
    type: 'payment',
    amount: 5000,
    monthKey,
    date: '2026-12-05',
    time: '10:00',
    description: 'دفعة جزئية',
    notes: '',
    entryMethod: 'manual',
  },
  {
    id: 'tx-cash-1',
    ownerId: 'local-user',
    clientMutationId: 'mut-cash-1',
    storeId: '',
    storeName: 'نقل',
    debtId: '',
    type: 'cash_expense',
    amount: 3000,
    monthKey,
    date: '2026-12-06',
    time: '11:00',
    description: 'مواصلات',
    notes: '',
    entryMethod: 'manual',
  },
];

const dailyPurchases: DailyPurchase[] = [
  {
    id: 'dp-1',
    date: '2026-12-07',
    amount: 4000,
    entryMethod: 'manual',
    createdAt: '2026-12-07T08:00:00Z',
    updatedAt: '2026-12-07T08:00:00Z',
  },
];

const monthlyDebts: MonthlyDebt[] = [
  {
    id: 'md-1',
    name: 'إيجار',
    amount: 20000,
    paidAmount: 8000,
    remainingAmount: 12000,
    paymentDate: '2026-12-10',
    originalDueDate: '2026-12-01',
    monthKey,
    status: 'partial',
    notes: '',
    paymentHistory: [
      {
        id: 'mdp-1',
        clientMutationId: 'mut-mdp-1',
        amount: 8000,
        date: '2026-12-10',
        monthKey,
        fundingSource: 'salary',
        createdAt: '2026-12-10T12:00:00Z',
      },
    ],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-10T12:00:00Z',
  },
];

const externalDebts: ExternalDebt[] = [
  {
    id: 'ed-1',
    personName: 'كريم',
    debtName: 'سلفة سيارة',
    amount: 30000,
    paidAmount: 10000,
    remainingAmount: 20000,
    dueDate: '2026-12-28',
    status: 'partial',
    paymentHistory: [
      {
        id: 'edp-1',
        clientMutationId: 'mut-edp-1',
        amount: 6000,
        date: '2026-12-12',
        monthKey,
        fundingSource: 'salary',
        createdAt: '2026-12-12T10:00:00Z',
      },
      {
        id: 'edp-2',
        clientMutationId: 'mut-edp-2',
        amount: 4000,
        date: '2026-12-14',
        monthKey,
        fundingSource: 'external',
        createdAt: '2026-12-14T10:00:00Z',
      },
    ],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-14T10:00:00Z',
  },
];

const otherIncomes: OtherIncomeEntry[] = [
  {
    id: 'inc-1',
    clientMutationId: 'mut-inc-1',
    label: 'عمل إضافي',
    amount: 10000,
    date: '2026-12-03',
    monthKey,
    createdAt: '2026-12-03T18:00:00Z',
    updatedAt: '2026-12-03T18:00:00Z',
  },
];

test('1. Backup creates immutable snapshot once and safely restores with pre-restore backup', () => {
  const originalRaw = JSON.stringify({
    profile: { uid: 'local-user', monthlySalary: 60000 },
    stores,
    debts,
    transactions,
  });
  const storage = createMemoryStorage({ [LOCAL_DB_STORAGE_KEY]: originalRaw });

  const first = ensurePreMigrationBackup('pre_accounting_engine_v2', storage);
  assert.ok(first, 'expected backup snapshot to be created');
  assert.equal(first.counts.stores, 1);
  assert.equal(first.counts.debts, 1);
  assert.equal(first.counts.transactions, 3);

  // Calling again with same reason must NOT create a duplicate
  const second = ensurePreMigrationBackup('pre_accounting_engine_v2', storage);
  assert.equal(second?.key, first.key);
  assert.equal(listLocalDbBackups(storage).length, 1);

  // Mutate live DB and restore
  storage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify({ stores: [] }));
  const restored = restoreLocalDbBackup(first.key, storage);
  assert.equal(restored.restored, true);
  assert.ok(restored.safetyBackupKey);
  assert.equal(JSON.parse(storage.getItem(LOCAL_DB_STORAGE_KEY)!).stores.length, 1);
  assert.equal(listLocalDbBackups(storage).length, 2);

  // Extra manual backup never overwrites original key
  const manual = createLocalDbBackup('manual_test', storage);
  assert.ok(manual);
  assert.equal(listLocalDbBackups(storage).length, 3);
});

test('2. Central formula separates recorded obligations from actual cash outflows and funding sources', () => {
  const result = computeMonthlyFinancials({
    activeMonthKey: monthKey,
    salary: 60000,
    savingsGoal: 5000,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    otherIncomes,
  });

  // Inflows = 60,000 + 10,000 = 70,000
  assert.equal(result.totalCashInflows, 70000);
  // Outflows from salary = cash(3k) + purchases(4k) + storePay(5k) + monthlyPay(8k) + extFromSalary(6k) = 26,000
  assert.equal(result.totalCashOutflowsFromSalary, 26000);
  // All outflows (incl. extFromExternal 4k) = 30,000
  assert.equal(result.totalCashOutflowsAll, 30000);
  // Unpaid store debt (10k), unpaid monthly debt (12k), unpaid external debt (20k) are NOT subtracted as cash!
  assert.equal(result.salaryNetCashFlow, 44000);
  assert.equal(result.netCashFlowAll, 40000);
  assert.equal(result.externalDebtPaymentsFromSalary, 6000);
  assert.equal(result.externalDebtPaymentsFromExternal, 4000);
  assert.equal(result.externalDebtPaymentsTotal, 10000);

  // Obligations tracked separately
  assert.equal(result.monthMonthlyDebtObligations, 20000);
  assert.equal(result.monthMonthlyDebtRemaining, 12000);
  assert.equal(result.storeDebtsRemainingAll, 10000);
  assert.equal(result.externalDebtsRemainingAll, 20000);
  assert.equal(result.totalUnpaidObligationsForSalary, 22000);
  assert.equal(result.totalUnpaidObligationsAll, 42000);
});

test('3. Smart salary plan recommends allocations without auto-deducting actual cash', () => {
  const result = computeMonthlyFinancials({
    activeMonthKey: monthKey,
    salary: 30000,
    savingsGoal: 5000,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
  });

  // Inflows = 30,000; actual outflows from salary = 26,000 => actual cash = 4,000
  assert.equal(result.salaryPlan.availableCashBeforeAllocations, 4000);
  // Unpaid salary obligations = monthly remaining (12k) + store remaining (10k) = 22,000
  assert.equal(result.salaryPlan.recommendedAllocations.totalForSalaryObligations, 22000);
  // Cash gap = 22,000 - 4,000 = 18,000
  assert.equal(result.salaryPlan.hasCashGap, true);
  assert.equal(result.salaryPlan.cashGapAmount, 18000);
  assert.equal(result.salaryPlan.projectedBalanceAfterObligations, -18000);
  assert.equal(result.salaryPlan.projectedBalanceAfterSavings, -23000);
  // Ensure actual cash wasn't mutated by advisory allocations
  assert.equal(result.closingCashBalance, 4000);
});

test('4. Cash deficit persists across opening/closing balances without double-counting unpaid debts', () => {
  const budgets: MonthlyBudget[] = [
    {
      id: 'budget-2026-12',
      ownerId: 'local-user',
      monthKey,
      salary: 20000,
      cashExpenses: 0,
      newDebts: 0,
      rolledOverDebts: 0,
      totalPaid: 0,
      savingsTarget: 0,
      status: 'open',
      closedAt: '',
      rolloverFromMonth: '2026-11',
      openingCashBalance: -5000,
    },
  ];
  const rollovers: RolloverLog[] = [
    {
      id: 'roll-1',
      ownerId: 'local-user',
      fromMonth: '2026-11',
      toMonth: monthKey,
      carriedDebtsCount: 1,
      carriedAmount: 10000,
      carriedCashBalance: -5000,
      carriedCashDeficit: 5000,
      status: 'completed',
    },
  ];
  const result = computeMonthlyFinancials({
    activeMonthKey: monthKey,
    salary: 20000,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    budgets,
    rollovers,
  });

  // Period flow = 20,000 - 26,000 = -6,000
  assert.equal(result.salaryNetCashFlow, -6000);
  // Closing = opening (-5,000) + period (-6,000) = -11,000 (deficit carried and visible!)
  assert.equal(result.closingCashBalance, -11000);
  assert.equal(result.cashDeficit, 11000);
  assert.equal(result.cashSurplus, 0);
  // Unpaid store debts remain separate (10,000), NOT added into cashDeficit
  assert.equal(result.storeDebtsRemainingAll, 10000);
});

test('5. Unified ledger deduplicates entries, keeps purchases independent of stores, and flags legacy undated payments', () => {
  const legacyExternal: ExternalDebt = {
    id: 'ed-legacy',
    personName: 'سامي',
    debtName: 'قرض قديم',
    amount: 10000,
    paidAmount: 4000,
    remainingAmount: 6000,
    dueDate: '2026-10-01',
    status: 'partial',
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  };
  const dupTx: Transaction = { ...transactions[1], id: 'tx-pay-dup' };

  const ledger = buildUnifiedLedger({
    monthKey,
    salary: 60000,
    transactions: [...transactions, dupTx],
    dailyPurchases,
    debts,
    monthlyDebts,
    externalDebts: [...externalDebts, legacyExternal],
    otherIncomes,
  });

  // Duplicate clientMutationId tx-pay-dup must be deduplicated
  const storePayments = ledger.filter((e) => e.type === 'store_debt_payment');
  assert.equal(storePayments.length, 1);

  // Daily purchase stays independent of stores
  const purchaseEntries = ledger.filter((e) => e.type === 'daily_purchase');
  assert.equal(purchaseEntries.length, 1);
  assert.equal(purchaseEntries[0].source, 'daily_purchases');

  // Legacy undated payment has NO fabricated date or monthKey
  const legacyEntry = ledger.find((e) => e.legacyUndated);
  assert.ok(legacyEntry);
  assert.equal(legacyEntry.date, '');
  assert.equal(legacyEntry.monthKey, '');
  assert.equal(legacyEntry.amount, 4000);
});

test('6. Accounting audit scanner catches drift, duplicates, overpayment, arithmetic mismatch, and legacy undated paid', () => {
  const cleanReport = runAccountingAudit({
    stores,
    debts,
    transactions,
    dailyPurchases,
    monthlyDebts,
    externalDebts,
  });
  assert.equal(cleanReport.healthy, true);
  assert.equal(cleanReport.errorsCount, 0);
  assert.equal(cleanReport.warningsCount, 0);

  const badStores: Store[] = [{ ...stores[0], remainingBalance: 9999 }];
  const badDebts: DebtCard[] = [{ ...debts[0], paidAmount: 20000, remainingAmount: 500 }];
  const dupTx: Transaction[] = [...transactions, { ...transactions[1], id: 'tx-dup-2' }];
  const legacyMonthly: MonthlyDebt[] = [
    { ...monthlyDebts[0], paymentHistory: [] },
  ];

  const badReport = runAccountingAudit({
    stores: badStores,
    debts: badDebts,
    transactions: dupTx,
    dailyPurchases: [{ ...dailyPurchases[0], amount: -100 }],
    monthlyDebts: legacyMonthly,
    externalDebts,
  });

  assert.equal(badReport.healthy, false);
  const codes = new Set(badReport.issues.map((i) => i.code));
  assert.ok(codes.has('store_totals_mismatch'));
  assert.ok(codes.has('debt_overpayment'));
  assert.ok(codes.has('debt_remaining_mismatch'));
  assert.ok(codes.has('duplicate_mutation_id'));
  assert.ok(codes.has('negative_amount_detected'));
  assert.ok(codes.has('legacy_undated_payment'));
});

console.log(`\nALL ${passed} ACCOUNTING ENGINE TESTS PASSED.`);
