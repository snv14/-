import type {
  AccountingAuditIssue,
  AccountingAuditReport,
  DailyPurchase,
  DebtCard,
  DebtPaymentRecord,
  ExternalDebt,
  FundingSource,
  LedgerEntry,
  MonthlyBudget,
  MonthlyDebt,
  OtherIncomeEntry,
  RolloverLog,
  Store,
  Transaction,
} from '../types/finance';

export function roundAmount(amount: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

function monthKeyFromDate(date?: string): string {
  if (!date || date.length < 7) return '';
  const mk = date.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(mk) ? mk : '';
}

function resolveFundingSource(source?: FundingSource): FundingSource {
  return source === 'external' ? 'external' : 'salary';
}

function sumPaymentHistory(history?: DebtPaymentRecord[]): number {
  if (!Array.isArray(history) || history.length === 0) return 0;
  return roundAmount(history.reduce((s, p) => s + (Number(p.amount) || 0), 0));
}

export interface AccountingEngineInput {
  activeMonthKey: string;
  salary: number;
  savingsGoal?: number;
  openingCashBalance?: number;
  stores: Store[];
  debts: DebtCard[];
  transactions: Transaction[];
  dailyPurchases?: DailyPurchase[];
  externalDebts?: ExternalDebt[];
  monthlyDebts?: MonthlyDebt[];
  otherIncomes?: OtherIncomeEntry[];
  budgets?: MonthlyBudget[];
  rollovers?: RolloverLog[];
}

export interface SalaryAllocationItem {
  key: 'monthly_debts' | 'store_debts' | 'external_debts' | 'savings_goal';
  label: string;
  amount: number;
  /** Advisory allocations never deduct automatically from actual cash. */
  isAdvisory: true;
  /** Whether this obligation normally draws from monthly salary. */
  includedInSalaryPlan: boolean;
}

export interface SmartSalaryPlan {
  grossSalary: number;
  otherIncome: number;
  openingCashBalance: number;
  totalInflows: number;
  totalActualPaidFromSalary: number;
  /** Actual cash available right now before any advisory reservation. */
  availableCashBeforeAllocations: number;
  /** Actual cash including carried-over surplus/deficit from previous month. */
  availableCashWithCarryover: number;
  /** Remaining unpaid obligations expected from salary (store debts + monthly debts). */
  unpaidObligationsForSalary: number;
  /** Independent unpaid external debt obligations shown separately. */
  unpaidExternalObligations: number;
  recommendedAllocations: {
    monthlyDebts: number;
    storeDebts: number;
    externalDebts: number;
    savingsGoal: number;
    totalForSalaryObligations: number;
    totalIncludingSavings: number;
  };
  /** Projected end-of-month balance after reserving upcoming salary obligations. */
  projectedBalanceAfterObligations: number;
  /** Projected end-of-month balance after reserving obligations + savings goal. */
  projectedBalanceAfterSavings: number;
  /** True when available cash is below unpaid salary obligations. */
  hasCashGap: boolean;
  cashGapAmount: number;
  items: SalaryAllocationItem[];
}

export interface MonthlyFinancials {
  monthKey: string;
  salary: number;
  otherIncome: number;
  openingCashBalance: number;
  /** Actual cash inflows for the month (salary + other income). */
  totalCashInflows: number;
  /** Actual cash expenses (not debts) recorded in the month. */
  cashExpenses: number;
  /** Daily purchases recorded in the month (independent of stores). */
  monthDailyPurchasesTotal: number;
  dailyPurchasesTotalAll: number;
  /** Actual payments made against store debts in the month. */
  storePayments: number;
  /** Actual dated payments made against monthly debts in the month. */
  monthlyDebtPayments: number;
  /** Actual dated payments made against external debts funded from salary. */
  externalDebtPaymentsFromSalary: number;
  /** Actual dated payments made against external debts funded externally. */
  externalDebtPaymentsFromExternal: number;
  /** Total actual dated external debt payments (salary + external). */
  externalDebtPaymentsTotal: number;
  /** Actual cash outflows funded by salary/cash in this month. */
  totalCashOutflowsFromSalary: number;
  /** Total actual cash outflows including externally funded external debt payments. */
  totalCashOutflowsAll: number;
  /**
   * Core period formula:
   * Salary + Other Income - Cash Expenses - Daily Purchases
   * - Store Payments - Monthly Debt Payments - External Debt Payments (all)
   */
  netCashFlowAll: number;
  /**
   * Period salary cash remaining:
   * Salary + Other Income - Cash Expenses - Daily Purchases
   * - Store Payments - Monthly Debt Payments - External Debt Payments (funded from salary)
   */
  salaryNetCashFlow: number;
  /** Closing cash balance = openingCashBalance + salaryNetCashFlow. */
  closingCashBalance: number;
  /** Closing cash balance deducting externally funded external payments as well. */
  closingCashBalanceAll: number;
  /** Non-negative cash deficit carried forward when closingCashBalance < 0. */
  cashDeficit: number;
  cashSurplus: number;
  /** Obligations recorded this month (NOT cash outflows). */
  monthNewStoreDebts: number;
  monthMonthlyDebtObligations: number;
  monthMonthlyDebtRemaining: number;
  storeDebtsTotalAll: number;
  storeDebtsPaidAll: number;
  storeDebtsRemainingAll: number;
  storeDebtsRolledOverRemaining: number;
  storeDebtsCurrentMonthRemaining: number;
  storesGrandTotal: number;
  /**
   * Store debts weighing on this month, paid or not: everything still owed when
   * the month started plus the month's new debts. Paying a debt never changes it.
   */
  storeCommitments: number;
  /** Same rule for the month's own monthly debts (plus late payments of older ones). */
  monthlyDebtCommitments: number;
  /** cashExpenses + purchases + store/monthly commitments + external debts paid from salary. */
  totalCommitments: number;
  /** Salary + other income - totalCommitments. */
  remainingAfterCommitments: number;
  externalDebtObligationsAll: number;
  externalDebtPaidAll: number;
  externalDebtsRemainingAll: number;
  /** Legacy paidAmount values that have no dated paymentHistory entry (never fabricated). */
  legacyUndatedMonthlyPaid: number;
  legacyUndatedExternalPaid: number;
  totalUnpaidObligationsForSalary: number;
  totalUnpaidObligationsAll: number;
  committedPercent: number;
  freePercent: number;
  nearCapStores: Store[];
  salaryPlan: SmartSalaryPlan;
}

/**
 * Builds a canonical, deduplicated unified financial ledger from all domain collections.
 * Preserves original source references, separates obligations from cash movements,
 * and flags legacy paidAmount values without inventing payment dates.
 */
export function buildUnifiedLedger(input: {
  monthKey?: string;
  salary?: number;
  transactions: Transaction[];
  dailyPurchases?: DailyPurchase[];
  debts: DebtCard[];
  monthlyDebts?: MonthlyDebt[];
  externalDebts?: ExternalDebt[];
  otherIncomes?: OtherIncomeEntry[];
  rollovers?: RolloverLog[];
}): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  const seen = new Set<string>();

  const pushUnique = (entry: LedgerEntry) => {
    if (seen.has(entry.dedupeKey)) return;
    seen.add(entry.dedupeKey);
    entries.push(entry);
  };

  if (input.monthKey && (input.salary ?? 0) > 0) {
    const amount = roundAmount(input.salary ?? 0);
    pushUnique({
      id: `ledger-salary-${input.monthKey}`,
      dedupeKey: `budget:salary:${input.monthKey}`,
      type: 'salary',
      source: 'budget',
      sourceId: input.monthKey,
      date: `${input.monthKey}-01`,
      monthKey: input.monthKey,
      amount,
      cashDelta: amount,
      affectsCash: true,
      isObligation: false,
      fundingSource: 'salary',
      entityName: 'الراتب الشهري',
      description: `راتب شهر ${input.monthKey}`,
    });
  }

  for (const inc of input.otherIncomes ?? []) {
    const mk = inc.monthKey || monthKeyFromDate(inc.date);
    const amount = roundAmount(inc.amount);
    pushUnique({
      id: `ledger-income-${inc.id}`,
      dedupeKey: inc.clientMutationId
        ? `other_income:${inc.clientMutationId}`
        : `other_income:${inc.id}`,
      type: 'other_income',
      source: 'other_income',
      sourceId: inc.id,
      date: inc.date || '',
      monthKey: mk,
      amount,
      cashDelta: amount,
      affectsCash: true,
      isObligation: false,
      fundingSource: 'salary',
      entityName: inc.source || inc.label,
      description: inc.label,
    });
  }

  for (const tx of input.transactions) {
    const mk = tx.monthKey || monthKeyFromDate(tx.date);
    const amount = roundAmount(tx.amount);
    const baseKey = tx.clientMutationId
      ? `tx:${tx.type}:${tx.clientMutationId}`
      : `tx:${tx.type}:${tx.id}`;

    if (tx.type === 'cash_expense') {
      pushUnique({
        id: `ledger-tx-${tx.id}`,
        dedupeKey: baseKey,
        type: 'cash_expense',
        source: 'transactions',
        sourceId: tx.id,
        date: tx.date || '',
        monthKey: mk,
        amount,
        cashDelta: -amount,
        affectsCash: true,
        isObligation: false,
        fundingSource: 'salary',
        entityName: tx.storeName || 'مصروف نقدي',
        description: tx.description || 'مصروف نقدي',
      });
    } else if (tx.type === 'payment') {
      pushUnique({
        id: `ledger-tx-${tx.id}`,
        dedupeKey: baseKey,
        type: 'store_debt_payment',
        source: 'transactions',
        sourceId: tx.id,
        date: tx.date || '',
        monthKey: mk,
        amount,
        cashDelta: -amount,
        affectsCash: true,
        isObligation: false,
        fundingSource: 'salary',
        entityName: tx.storeName || 'محل',
        description: tx.description || 'سداد دين محل',
      });
    } else {
      pushUnique({
        id: `ledger-tx-${tx.id}`,
        dedupeKey: baseKey,
        type: 'store_debt_obligation',
        source: 'transactions',
        sourceId: tx.id,
        date: tx.date || '',
        monthKey: mk,
        amount,
        cashDelta: 0,
        affectsCash: false,
        isObligation: true,
        entityName: tx.storeName || 'محل',
        description: tx.description || 'تسجيل دين محل',
      });
    }
  }

  for (const purchase of input.dailyPurchases ?? []) {
    const mk = monthKeyFromDate(purchase.date);
    const amount = roundAmount(purchase.amount);
    pushUnique({
      id: `ledger-purchase-${purchase.id}`,
      dedupeKey: `daily_purchase:${purchase.id}`,
      type: 'daily_purchase',
      source: 'daily_purchases',
      sourceId: purchase.id,
      date: purchase.date || '',
      monthKey: mk,
      amount,
      cashDelta: -amount,
      affectsCash: true,
      isObligation: false,
      fundingSource: 'salary',
      entityName: 'المشتريات اليومية',
      description: 'مشتريات يومية مستقلة عن المحلات',
    });
  }

  for (const md of input.monthlyDebts ?? []) {
    const dueDate = md.originalDueDate || md.paymentDate || '';
    const mk = md.monthKey || monthKeyFromDate(dueDate);
    const amount = roundAmount(md.amount);
    pushUnique({
      id: `ledger-md-ob-${md.id}`,
      dedupeKey: `monthly_debt:ob:${md.id}`,
      type: 'monthly_debt_obligation',
      source: 'monthly_debts',
      sourceId: md.id,
      date: dueDate,
      monthKey: mk,
      amount,
      cashDelta: 0,
      affectsCash: false,
      isObligation: true,
      entityName: md.name,
      description: `التزام دين شهري: ${md.name}`,
    });

    const history = Array.isArray(md.paymentHistory) ? md.paymentHistory : [];
    for (const p of history) {
      const pmAmount = roundAmount(p.amount);
      const pmMonth = p.monthKey || monthKeyFromDate(p.date);
      pushUnique({
        id: `ledger-md-pay-${md.id}-${p.id}`,
        dedupeKey: p.clientMutationId
          ? `monthly_debt:pay:${p.clientMutationId}`
          : `monthly_debt:pay:${md.id}:${p.id}`,
        type: 'monthly_debt_payment',
        source: 'monthly_debts',
        sourceId: p.id,
        date: p.date || '',
        monthKey: pmMonth,
        amount: pmAmount,
        cashDelta: -pmAmount,
        affectsCash: true,
        isObligation: false,
        fundingSource: resolveFundingSource(p.fundingSource),
        entityName: md.name,
        description: p.note || `سداد دين شهري: ${md.name}`,
      });
    }

    const legacyGap = roundAmount((Number(md.paidAmount) || 0) - sumPaymentHistory(history));
    if (legacyGap > 0) {
      pushUnique({
        id: `ledger-md-legacy-${md.id}`,
        dedupeKey: `monthly_debt:legacy_paid:${md.id}`,
        type: 'monthly_debt_payment',
        source: 'monthly_debts',
        sourceId: md.id,
        date: '',
        monthKey: '',
        amount: legacyGap,
        cashDelta: -legacyGap,
        affectsCash: true,
        isObligation: false,
        fundingSource: 'salary',
        entityName: md.name,
        description: `سداد تاريخي سابق غير مؤرخ: ${md.name}`,
        legacyUndated: true,
      });
    }
  }

  for (const ed of input.externalDebts ?? []) {
    const dueDate = ed.dueDate || '';
    const mk = monthKeyFromDate(dueDate);
    const amount = roundAmount(ed.amount);
    pushUnique({
      id: `ledger-ed-ob-${ed.id}`,
      dedupeKey: `external_debt:ob:${ed.id}`,
      type: 'external_debt_obligation',
      source: 'external_debts',
      sourceId: ed.id,
      date: dueDate,
      monthKey: mk,
      amount,
      cashDelta: 0,
      affectsCash: false,
      isObligation: true,
      entityName: ed.personName || ed.debtName,
      description: `التزام دين خارجي مستقل: ${ed.debtName || ed.personName}`,
    });

    const history = Array.isArray(ed.paymentHistory) ? ed.paymentHistory : [];
    for (const p of history) {
      const pmAmount = roundAmount(p.amount);
      const pmMonth = p.monthKey || monthKeyFromDate(p.date);
      const fundingSource = resolveFundingSource(p.fundingSource);
      pushUnique({
        id: `ledger-ed-pay-${ed.id}-${p.id}`,
        dedupeKey: p.clientMutationId
          ? `external_debt:pay:${p.clientMutationId}`
          : `external_debt:pay:${ed.id}:${p.id}`,
        type: 'external_debt_payment',
        source: 'external_debts',
        sourceId: p.id,
        date: p.date || '',
        monthKey: pmMonth,
        amount: pmAmount,
        cashDelta: -pmAmount,
        affectsCash: true,
        isObligation: false,
        fundingSource,
        entityName: ed.personName || ed.debtName,
        description: p.note || `سداد دين خارجي: ${ed.debtName || ed.personName}`,
      });
    }

    const legacyGap = roundAmount((Number(ed.paidAmount) || 0) - sumPaymentHistory(history));
    if (legacyGap > 0) {
      pushUnique({
        id: `ledger-ed-legacy-${ed.id}`,
        dedupeKey: `external_debt:legacy_paid:${ed.id}`,
        type: 'external_debt_payment',
        source: 'external_debts',
        sourceId: ed.id,
        date: '',
        monthKey: '',
        amount: legacyGap,
        cashDelta: -legacyGap,
        affectsCash: true,
        isObligation: false,
        fundingSource: 'external',
        entityName: ed.personName || ed.debtName,
        description: `سداد خارجي تاريخي سابق غير مؤرخ: ${ed.debtName || ed.personName}`,
        legacyUndated: true,
      });
    }
  }

  for (const r of input.rollovers ?? []) {
    if (typeof r.carriedCashBalance === 'number' && r.carriedCashBalance !== 0) {
      pushUnique({
        id: `ledger-rollover-cash-${r.id}`,
        dedupeKey: `rollover:cash:${r.fromMonth}:${r.toMonth}`,
        type: 'rollover_cash_balance',
        source: 'rollovers',
        sourceId: r.id,
        date: `${r.toMonth}-01`,
        monthKey: r.toMonth,
        amount: Math.abs(roundAmount(r.carriedCashBalance)),
        cashDelta: 0,
        affectsCash: false,
        isObligation: false,
        entityName: `ترحيل من ${r.fromMonth}`,
        description:
          r.carriedCashBalance < 0
            ? `عجز نقدي مرحّل من ${r.fromMonth} إلى ${r.toMonth}`
            : `فائض نقدي مرحّل من ${r.fromMonth} إلى ${r.toMonth}`,
      });
    }
    if (r.carriedAmount > 0) {
      pushUnique({
        id: `ledger-rollover-debt-${r.id}`,
        dedupeKey: `rollover:debt:${r.fromMonth}:${r.toMonth}`,
        type: 'rollover_debt_notice',
        source: 'rollovers',
        sourceId: r.id,
        date: `${r.toMonth}-01`,
        monthKey: r.toMonth,
        amount: roundAmount(r.carriedAmount),
        cashDelta: 0,
        affectsCash: false,
        isObligation: false,
        entityName: `ترحيل التزامات من ${r.fromMonth}`,
        description: `ترحيل ${r.carriedDebtsCount} دين محل غير مسدد`,
      });
    }
  }

  return entries.sort((a, b) => {
    const ad = a.date || '0000-00-00';
    const bd = b.date || '0000-00-00';
    return bd.localeCompare(ad) || b.id.localeCompare(a.id);
  });
}

function computeStoreCommitments(
  debts: DebtCard[],
  transactions: Transaction[],
  monthKey: string
): number {
  const paidBefore = new Map<string, number>();
  const paidDated = new Map<string, number>();
  const seen = new Set<string>();
  const debtIds = new Set(debts.map((d) => d.id));
  let orphanPayments = 0;
  for (const tx of transactions) {
    if (tx.type !== 'payment') continue;
    const key = tx.clientMutationId || tx.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const amount = Number(tx.amount) || 0;
    if (!debtIds.has(tx.debtId)) {
      if (tx.monthKey === monthKey) orphanPayments += amount;
      continue;
    }
    paidDated.set(tx.debtId, (paidDated.get(tx.debtId) || 0) + amount);
    if (tx.monthKey < monthKey) {
      paidBefore.set(tx.debtId, (paidBefore.get(tx.debtId) || 0) + amount);
    }
  }
  return roundAmount(
    debts
      .filter((d) => d.originMonthKey <= monthKey)
      .reduce((sum, d) => {
        // Old paid amounts without a dated payment were settled before this month.
        const undated =
          d.originMonthKey < monthKey
            ? Math.max(0, (Number(d.paidAmount) || 0) - (paidDated.get(d.id) || 0))
            : 0;
        const before = (paidBefore.get(d.id) || 0) + undated;
        return sum + Math.max(0, (Number(d.originalAmount) || 0) - before);
      }, orphanPayments)
  );
}

/**
 * Single Source of Truth financial engine for the entire Mizaniyati app.
 * Strictly separates recorded obligations from actual cash outflows and
 * produces advisory salary allocations without auto-deducting cash.
 */
export function computeMonthlyFinancials(input: AccountingEngineInput): MonthlyFinancials {
  const monthKey = input.activeMonthKey;
  const salary = roundAmount(input.salary);
  const savingsGoal = roundAmount(input.savingsGoal ?? 0);
  const dailyPurchases = input.dailyPurchases ?? [];
  const externalDebts = input.externalDebts ?? [];
  const monthlyDebts = input.monthlyDebts ?? [];
  const otherIncomes = input.otherIncomes ?? [];

  const matchedBudget = input.budgets?.find((b) => b.monthKey === monthKey);
  const openingCashBalance = roundAmount(
    input.openingCashBalance ?? matchedBudget?.openingCashBalance ?? 0
  );

  const ledger = buildUnifiedLedger({
    monthKey,
    salary,
    transactions: input.transactions,
    dailyPurchases,
    debts: input.debts,
    monthlyDebts,
    externalDebts,
    otherIncomes,
    rollovers: input.rollovers,
  });

  const monthLedger = ledger.filter((e) => e.monthKey === monthKey);

  const otherIncome = roundAmount(
    monthLedger
      .filter((e) => e.type === 'other_income')
      .reduce((s, e) => s + e.amount, 0)
  );
  const cashExpenses = roundAmount(
    monthLedger
      .filter((e) => e.type === 'cash_expense')
      .reduce((s, e) => s + e.amount, 0)
  );
  const monthDailyPurchasesTotal = roundAmount(
    monthLedger
      .filter((e) => e.type === 'daily_purchase')
      .reduce((s, e) => s + e.amount, 0)
  );
  const dailyPurchasesTotalAll = roundAmount(
    dailyPurchases.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  );
  const storePayments = roundAmount(
    monthLedger
      .filter((e) => e.type === 'store_debt_payment')
      .reduce((s, e) => s + e.amount, 0)
  );
  const monthlyDebtPayments = roundAmount(
    monthLedger
      .filter((e) => e.type === 'monthly_debt_payment' && !e.legacyUndated)
      .reduce((s, e) => s + e.amount, 0)
  );
  const externalDebtPaymentsFromSalary = roundAmount(
    monthLedger
      .filter(
        (e) =>
          e.type === 'external_debt_payment' &&
          !e.legacyUndated &&
          e.fundingSource === 'salary'
      )
      .reduce((s, e) => s + e.amount, 0)
  );
  const externalDebtPaymentsFromExternal = roundAmount(
    monthLedger
      .filter(
        (e) =>
          e.type === 'external_debt_payment' &&
          !e.legacyUndated &&
          e.fundingSource === 'external'
      )
      .reduce((s, e) => s + e.amount, 0)
  );
  const externalDebtPaymentsTotal = roundAmount(
    externalDebtPaymentsFromSalary + externalDebtPaymentsFromExternal
  );

  const legacyUndatedMonthlyPaid = roundAmount(
    ledger
      .filter((e) => e.type === 'monthly_debt_payment' && e.legacyUndated)
      .reduce((s, e) => s + e.amount, 0)
  );
  const legacyUndatedExternalPaid = roundAmount(
    ledger
      .filter((e) => e.type === 'external_debt_payment' && e.legacyUndated)
      .reduce((s, e) => s + e.amount, 0)
  );

  const totalCashInflows = roundAmount(salary + otherIncome);
  const totalCashOutflowsFromSalary = roundAmount(
    cashExpenses +
      monthDailyPurchasesTotal +
      storePayments +
      monthlyDebtPayments +
      externalDebtPaymentsFromSalary
  );
  const totalCashOutflowsAll = roundAmount(
    cashExpenses +
      monthDailyPurchasesTotal +
      storePayments +
      monthlyDebtPayments +
      externalDebtPaymentsTotal
  );

  const salaryNetCashFlow = roundAmount(totalCashInflows - totalCashOutflowsFromSalary);
  const netCashFlowAll = roundAmount(totalCashInflows - totalCashOutflowsAll);
  const closingCashBalance = roundAmount(openingCashBalance + salaryNetCashFlow);
  const closingCashBalanceAll = roundAmount(openingCashBalance + netCashFlowAll);
  const cashDeficit = closingCashBalance < 0 ? roundAmount(Math.abs(closingCashBalance)) : 0;
  const cashSurplus = closingCashBalance > 0 ? closingCashBalance : 0;

  // Obligations (tracked strictly separately from cash outflows)
  const monthNewStoreDebts = roundAmount(
    input.debts
      .filter((d) => d.originMonthKey === monthKey)
      .reduce((s, d) => s + (Number(d.originalAmount) || 0), 0)
  );
  const storeDebtsTotalAll = roundAmount(
    input.debts.reduce((s, d) => s + (Number(d.originalAmount) || 0), 0)
  );
  const storeDebtsPaidAll = roundAmount(
    input.debts.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0)
  );
  const storeDebtsRemainingAll = roundAmount(
    input.debts.reduce((s, d) => s + (Number(d.remainingAmount) || 0), 0)
  );
  const storeDebtsRolledOverRemaining = roundAmount(
    input.debts
      .filter((d) => d.originMonthKey < monthKey && d.remainingAmount > 0)
      .reduce((s, d) => s + (Number(d.remainingAmount) || 0), 0)
  );
  const storeDebtsCurrentMonthRemaining = roundAmount(
    input.debts
      .filter((d) => d.originMonthKey === monthKey && d.remainingAmount > 0)
      .reduce((s, d) => s + (Number(d.remainingAmount) || 0), 0)
  );
  const storesGrandTotal = roundAmount(
    input.stores.filter((s) => !s.isArchived).reduce((s, x) => s + (Number(x.totalDebts) || 0), 0)
  );

  const monthMonthlyDebts = monthlyDebts.filter(
    (d) => (d.monthKey || monthKeyFromDate(d.originalDueDate || d.paymentDate)) === monthKey
  );
  const monthMonthlyDebtObligations = roundAmount(
    monthMonthlyDebts.reduce((s, d) => s + (Number(d.amount) || 0), 0)
  );
  const monthMonthlyDebtRemaining = roundAmount(
    monthMonthlyDebts.reduce((s, d) => s + Math.max(0, Number(d.remainingAmount) || 0), 0)
  );

  const storeCommitments = computeStoreCommitments(input.debts, input.transactions, monthKey);
  const monthlyDebtCommitments = roundAmount(
    monthlyDebts.reduce((sum, d) => {
      const ownMonth = d.monthKey || monthKeyFromDate(d.originalDueDate || d.paymentDate);
      const history = Array.isArray(d.paymentHistory) ? d.paymentHistory : [];
      const paidIn = (match: (key: string) => boolean) =>
        sumPaymentHistory(history.filter((p) => match(p.monthKey || monthKeyFromDate(p.date))));
      if (ownMonth === monthKey) {
        return sum + Math.max(0, (Number(d.amount) || 0) - paidIn((key) => key < monthKey));
      }
      return sum + paidIn((key) => key === monthKey);
    }, 0)
  );
  const totalCommitments = roundAmount(
    cashExpenses +
      monthDailyPurchasesTotal +
      storeCommitments +
      monthlyDebtCommitments +
      externalDebtPaymentsFromSalary
  );
  const remainingAfterCommitments = roundAmount(totalCashInflows - totalCommitments);

  const externalDebtObligationsAll = roundAmount(
    externalDebts.reduce((s, d) => s + (Number(d.amount) || 0), 0)
  );
  const externalDebtPaidAll = roundAmount(
    externalDebts.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0)
  );
  const externalDebtsRemainingAll = roundAmount(
    externalDebts.reduce((s, d) => s + Math.max(0, Number(d.remainingAmount) || 0), 0)
  );

  const totalUnpaidObligationsForSalary = roundAmount(
    storeDebtsRemainingAll + monthMonthlyDebtRemaining
  );
  const totalUnpaidObligationsAll = roundAmount(
    totalUnpaidObligationsForSalary + externalDebtsRemainingAll
  );

  const committedPercent =
    totalCashInflows > 0
      ? Math.min(100, Math.round((totalCashOutflowsFromSalary / totalCashInflows) * 100))
      : 0;
  const freePercent = Math.max(0, 100 - committedPercent);

  const nearCapStores = input.stores
    .filter((s) => !s.isArchived && s.debtCap > 0 && (s.remainingBalance / s.debtCap) * 100 >= 70)
    .sort((a, b) => b.remainingBalance / b.debtCap - a.remainingBalance / a.debtCap);

  const totalForSalaryObligations = totalUnpaidObligationsForSalary;
  const totalIncludingSavings = roundAmount(totalForSalaryObligations + savingsGoal);
  const projectedBalanceAfterObligations = roundAmount(
    closingCashBalance - totalForSalaryObligations
  );
  const projectedBalanceAfterSavings = roundAmount(
    closingCashBalance - totalIncludingSavings
  );
  const hasCashGap = closingCashBalance < totalForSalaryObligations;
  const cashGapAmount = hasCashGap
    ? roundAmount(totalForSalaryObligations - closingCashBalance)
    : 0;

  const salaryPlan: SmartSalaryPlan = {
    grossSalary: salary,
    otherIncome,
    openingCashBalance,
    totalInflows: totalCashInflows,
    totalActualPaidFromSalary: totalCashOutflowsFromSalary,
    availableCashBeforeAllocations: salaryNetCashFlow,
    availableCashWithCarryover: closingCashBalance,
    unpaidObligationsForSalary: totalUnpaidObligationsForSalary,
    unpaidExternalObligations: externalDebtsRemainingAll,
    recommendedAllocations: {
      monthlyDebts: monthMonthlyDebtRemaining,
      storeDebts: storeDebtsRemainingAll,
      externalDebts: externalDebtsRemainingAll,
      savingsGoal,
      totalForSalaryObligations,
      totalIncludingSavings,
    },
    projectedBalanceAfterObligations,
    projectedBalanceAfterSavings,
    hasCashGap,
    cashGapAmount,
    items: [
      {
        key: 'monthly_debts',
        label: 'ديون الشهر المتبقية',
        amount: monthMonthlyDebtRemaining,
        isAdvisory: true,
        includedInSalaryPlan: true,
      },
      {
        key: 'store_debts',
        label: 'ديون المحلات المتبقية',
        amount: storeDebtsRemainingAll,
        isAdvisory: true,
        includedInSalaryPlan: true,
      },
      {
        key: 'external_debts',
        label: 'ديون خارجية متبقية (مستقلة)',
        amount: externalDebtsRemainingAll,
        isAdvisory: true,
        includedInSalaryPlan: false,
      },
      {
        key: 'savings_goal',
        label: 'هدف الادخار الشهري',
        amount: savingsGoal,
        isAdvisory: true,
        includedInSalaryPlan: false,
      },
    ],
  };

  return {
    monthKey,
    salary,
    otherIncome,
    openingCashBalance,
    totalCashInflows,
    cashExpenses,
    monthDailyPurchasesTotal,
    dailyPurchasesTotalAll,
    storePayments,
    monthlyDebtPayments,
    externalDebtPaymentsFromSalary,
    externalDebtPaymentsFromExternal,
    externalDebtPaymentsTotal,
    totalCashOutflowsFromSalary,
    totalCashOutflowsAll,
    netCashFlowAll,
    salaryNetCashFlow,
    closingCashBalance,
    closingCashBalanceAll,
    cashDeficit,
    cashSurplus,
    monthNewStoreDebts,
    monthMonthlyDebtObligations,
    monthMonthlyDebtRemaining,
    storeDebtsTotalAll,
    storeDebtsPaidAll,
    storeDebtsRemainingAll,
    storeDebtsRolledOverRemaining,
    storeDebtsCurrentMonthRemaining,
    storesGrandTotal,
    storeCommitments,
    monthlyDebtCommitments,
    totalCommitments,
    remainingAfterCommitments,
    externalDebtObligationsAll,
    externalDebtPaidAll,
    externalDebtsRemainingAll,
    legacyUndatedMonthlyPaid,
    legacyUndatedExternalPaid,
    totalUnpaidObligationsForSalary,
    totalUnpaidObligationsAll,
    committedPercent,
    freePercent,
    nearCapStores,
    salaryPlan,
  };
}

/**
 * Automated accounting integrity & reconciliation scanner.
 * Detects drifted store totals, duplicate mutation IDs, overpayments,
 * arithmetic mismatches, legacy undated payments, and invalid negative amounts.
 */
export function runAccountingAudit(input: {
  stores: Store[];
  debts: DebtCard[];
  transactions: Transaction[];
  dailyPurchases?: DailyPurchase[];
  monthlyDebts?: MonthlyDebt[];
  externalDebts?: ExternalDebt[];
  budgets?: MonthlyBudget[];
}): AccountingAuditReport {
  const issues: AccountingAuditIssue[] = [];
  const push = (issue: Omit<AccountingAuditIssue, 'id'>) => {
    issues.push({ id: `audit-${issues.length + 1}-${issue.code}-${issue.entityId}`, ...issue });
  };

  // 1. Check store denormalized totals vs underlying debts
  for (const store of input.stores) {
    const storeDebts = input.debts.filter((d) => d.storeId === store.id);
    const expectedTotal = roundAmount(
      storeDebts.reduce((s, d) => s + (Number(d.originalAmount) || 0), 0)
    );
    const expectedPaid = roundAmount(
      storeDebts.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0)
    );
    const expectedRemaining = roundAmount(Math.max(0, expectedTotal - expectedPaid));

    if (
      Math.abs(roundAmount(store.totalDebts) - expectedTotal) > 0.01 ||
      Math.abs(roundAmount(store.totalPaid) - expectedPaid) > 0.01 ||
      Math.abs(roundAmount(store.remainingBalance) - expectedRemaining) > 0.01
    ) {
      push({
        code: 'store_totals_mismatch',
        severity: 'error',
        entityType: 'store',
        entityId: store.id,
        message: `عدم تطابق أرصدة المحل "${store.name}" مع مجموع البطاقات.`,
        expected: expectedRemaining,
        actual: roundAmount(store.remainingBalance),
      });
    }
  }

  // 2. Duplicate clientMutationId check across transactions
  const seenMutations = new Map<string, string>();
  for (const tx of input.transactions) {
    if (tx.amount < 0) {
      push({
        code: 'negative_amount_detected',
        severity: 'error',
        entityType: 'transaction',
        entityId: tx.id,
        message: `مبلغ سالب غير صالح في العملية ${tx.id}.`,
        expected: 0,
        actual: tx.amount,
      });
    }
    if (tx.clientMutationId) {
      if (seenMutations.has(tx.clientMutationId)) {
        push({
          code: 'duplicate_mutation_id',
          severity: 'error',
          entityType: 'transaction',
          entityId: tx.id,
          message: `تكرار معرف العملية (${tx.clientMutationId}) بين حركتين.`,
        });
      } else {
        seenMutations.set(tx.clientMutationId, tx.id);
      }
    }
  }

  // 3. Store debts overpayment & arithmetic checks
  for (const d of input.debts) {
    const expectedRemaining = roundAmount(
      Math.max(0, (Number(d.originalAmount) || 0) - (Number(d.paidAmount) || 0))
    );
    if (roundAmount(d.paidAmount) > roundAmount(d.originalAmount) + 0.01) {
      push({
        code: 'debt_overpayment',
        severity: 'error',
        entityType: 'debt',
        entityId: d.id,
        message: `تجاوز قيمة السداد لأصل الدين #${d.debtNumber} (${d.storeName}).`,
        expected: roundAmount(d.originalAmount),
        actual: roundAmount(d.paidAmount),
      });
    }
    if (Math.abs(roundAmount(d.remainingAmount) - expectedRemaining) > 0.01) {
      push({
        code: 'debt_remaining_mismatch',
        severity: 'error',
        entityType: 'debt',
        entityId: d.id,
        message: `عدم تطابق الباقي في الدين #${d.debtNumber} (${d.storeName}).`,
        expected: expectedRemaining,
        actual: roundAmount(d.remainingAmount),
      });
    }
  }

  // 4. Monthly debts checks + undated legacy paid warning
  for (const md of input.monthlyDebts ?? []) {
    const expectedRemaining = roundAmount(
      Math.max(0, (Number(md.amount) || 0) - (Number(md.paidAmount) || 0))
    );
    if (roundAmount(md.paidAmount) > roundAmount(md.amount) + 0.01) {
      push({
        code: 'monthly_debt_overpayment',
        severity: 'error',
        entityType: 'monthly_debt',
        entityId: md.id,
        message: `تجاوز سداد الدين الشهري "${md.name}" لقيمة الالتزام.`,
        expected: roundAmount(md.amount),
        actual: roundAmount(md.paidAmount),
      });
    }
    if (Math.abs(roundAmount(md.remainingAmount) - expectedRemaining) > 0.01) {
      push({
        code: 'monthly_debt_remaining_mismatch',
        severity: 'error',
        entityType: 'monthly_debt',
        entityId: md.id,
        message: `عدم تطابق الباقي في الدين الشهري "${md.name}".`,
        expected: expectedRemaining,
        actual: roundAmount(md.remainingAmount),
      });
    }
    const legacyGap = roundAmount((Number(md.paidAmount) || 0) - sumPaymentHistory(md.paymentHistory));
    if (legacyGap > 0.01) {
      push({
        code: 'legacy_undated_payment',
        severity: 'warning',
        entityType: 'monthly_debt',
        entityId: md.id,
        message: `الدين الشهري "${md.name}" يحتوي على سداد سابق غير مؤرخ بقيمة ${legacyGap}.`,
        actual: legacyGap,
      });
    }
  }

  // 5. External debts checks + undated legacy paid warning
  for (const ed of input.externalDebts ?? []) {
    const expectedRemaining = roundAmount(
      Math.max(0, (Number(ed.amount) || 0) - (Number(ed.paidAmount) || 0))
    );
    if (roundAmount(ed.paidAmount) > roundAmount(ed.amount) + 0.01) {
      push({
        code: 'external_debt_overpayment',
        severity: 'error',
        entityType: 'external_debt',
        entityId: ed.id,
        message: `تجاوز سداد الدين الخارجي "${ed.debtName || ed.personName}" لقيمة الالتزام.`,
        expected: roundAmount(ed.amount),
        actual: roundAmount(ed.paidAmount),
      });
    }
    if (Math.abs(roundAmount(ed.remainingAmount) - expectedRemaining) > 0.01) {
      push({
        code: 'external_debt_remaining_mismatch',
        severity: 'error',
        entityType: 'external_debt',
        entityId: ed.id,
        message: `عدم تطابق الباقي في الدين الخارجي "${ed.debtName || ed.personName}".`,
        expected: expectedRemaining,
        actual: roundAmount(ed.remainingAmount),
      });
    }
    const legacyGap = roundAmount((Number(ed.paidAmount) || 0) - sumPaymentHistory(ed.paymentHistory));
    if (legacyGap > 0.01) {
      push({
        code: 'legacy_undated_payment',
        severity: 'warning',
        entityType: 'external_debt',
        entityId: ed.id,
        message: `الدين الخارجي "${ed.debtName || ed.personName}" يحتوي على سداد سابق غير مؤرخ بقيمة ${legacyGap}.`,
        actual: legacyGap,
      });
    }
  }

  // 6. Daily purchases negative amount check
  for (const p of input.dailyPurchases ?? []) {
    if (p.amount <= 0) {
      push({
        code: 'negative_amount_detected',
        severity: 'error',
        entityType: 'daily_purchase',
        entityId: p.id,
        message: `قيمة غير صالحة في المشتريات اليومية (${p.date}).`,
        expected: 1,
        actual: p.amount,
      });
    }
  }

  const errorsCount = issues.filter((i) => i.severity === 'error').length;
  const warningsCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    healthy: errorsCount === 0,
    checkedAt: new Date().toISOString(),
    errorsCount,
    warningsCount,
    issues,
  };
}
