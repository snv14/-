import { ARABIC_MONTHS } from './constants';
import { getLang, getLocale } from '../i18n';
import { computeMonthlyFinancials } from './accountingEngine';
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
} from '../types/finance';

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getCurrentTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getNextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function getPrevMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function formatMonthArabic(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const lang = getLang();
  if (lang !== 'ar' && Number.isFinite(year) && monthIdx >= 0 && monthIdx <= 11) {
    try {
      const formatted = new Intl.DateTimeFormat(getLocale(), {
        month: 'long',
        year: 'numeric',
      }).format(new Date(year, monthIdx, 1));
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    } catch {
      // Fallback below
    }
  }
  const name = ARABIC_MONTHS[monthIdx] ?? monthKey;
  return `${name} ${year}`;
}

export function formatDateArabic(dateKey: string): string {
  if (!dateKey) return '—';
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const lang = getLang();
  if (lang !== 'ar' && Number.isFinite(year) && monthIdx >= 0 && monthIdx <= 11 && Number.isFinite(day)) {
    try {
      return new Intl.DateTimeFormat(getLocale(), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(year, monthIdx, day));
    } catch {
      // Fallback below
    }
  }
  const name = ARABIC_MONTHS[monthIdx] ?? parts[1];
  return `${day} ${name} ${year}`;
}

export function formatDZD(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const lang = getLang();
  const unit = lang === 'fr' ? 'DA' : lang === 'en' ? 'DZD' : 'دج';
  return `${safe.toLocaleString('en-US')} ${unit}`;
}

export function roundMoney(amount: number): number {
  return Math.round((Number(amount) || 0) * 100) / 100;
}

export function getCapPercentage(remainingOrDebt: number, cap: number): number {
  if (!cap || cap <= 0) return 0;
  return roundMoney((remainingOrDebt / cap) * 100);
}

export function getCapStatus(remaining: number, cap: number): {
  level: 'safe' | 'warn_70' | 'warn_85' | 'limit_100' | 'exceeded';
  label: string;
  colorClass: string;
  barClass: string;
  textClass: string;
} {
  if (cap <= 0) {
    return {
      level: 'safe',
      label: 'بدون سقف محدد',
      colorClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      barClass: 'bg-emerald-500',
      textClass: 'text-slate-600 dark:text-slate-400',
    };
  }
  const pct = (remaining / cap) * 100;
  if (pct > 100) {
    return {
      level: 'exceeded',
      label: 'تجاوز السقف',
      colorClass: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
      barClass: 'bg-red-600',
      textClass: 'text-red-600 dark:text-red-400',
    };
  }
  if (pct >= 100) {
    return {
      level: 'limit_100',
      label: 'بلغ السقف 100%',
      colorClass: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
      barClass: 'bg-red-500',
      textClass: 'text-red-600 dark:text-red-400',
    };
  }
  if (pct >= 85) {
    return {
      level: 'warn_85',
      label: 'حرج (85%+)',
      colorClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
      barClass: 'bg-orange-500',
      textClass: 'text-orange-600 dark:text-orange-400',
    };
  }
  if (pct >= 70) {
    return {
      level: 'warn_70',
      label: 'قريب من السقف',
      colorClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    level: 'safe',
    label: 'ضمن السقف الآمن',
    colorClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  };
}

export function computeDashboardSummary(
  salary: number,
  activeMonthKey: string,
  stores: Store[],
  debts: DebtCard[],
  transactions: Transaction[],
  dailyPurchases: DailyPurchase[] = [],
  externalDebts: ExternalDebt[] = [],
  monthlyDebts: MonthlyDebt[] = [],
  options?: {
    otherIncomes?: OtherIncomeEntry[];
    budgets?: MonthlyBudget[];
    rollovers?: RolloverLog[];
    savingsGoal?: number;
    openingCashBalance?: number;
  }
) {
  const m = computeMonthlyFinancials({
    activeMonthKey,
    salary,
    savingsGoal: options?.savingsGoal,
    openingCashBalance: options?.openingCashBalance,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    otherIncomes: options?.otherIncomes,
    budgets: options?.budgets,
    rollovers: options?.rollovers,
  });

  // Backwards-compatible summary shape backed 100% by the central accounting engine.
  // netAfterAllDebts deducts unpaid debts too; closingCashBalance stays cash-only.
  return {
    salary: m.salary,
    otherIncome: m.otherIncome,
    openingCashBalance: m.openingCashBalance,
    closingCashBalance: m.closingCashBalance,
    cashDeficit: m.cashDeficit,
    cashSurplus: m.cashSurplus,
    cashExpenses: m.cashExpenses,
    monthPayments: m.storePayments,
    monthNewDebts: m.monthNewStoreDebts,
    totalDebtsAll: m.storeDebtsTotalAll,
    totalPaidAll: m.storeDebtsPaidAll,
    totalRemainingAll: m.storeDebtsRemainingAll,
    externalRemainingAll: m.externalDebtsRemainingAll,
    rolledOverRemaining: m.storeDebtsRolledOverRemaining,
    currentMonthRemaining: m.storeDebtsCurrentMonthRemaining,
    storesGrandTotal: m.storesGrandTotal,
    dailyPurchasesTotal: m.dailyPurchasesTotalAll,
    monthDailyPurchasesTotal: m.monthDailyPurchasesTotal,
    /** Recorded monthly debt obligations for the month (not cash outflow). */
    monthlyDebtsTotal: m.monthMonthlyDebtObligations,
    /** Actual dated cash payments against monthly debts in the active month. */
    monthlyDebtPayments: m.monthlyDebtPayments,
    monthlyDebtRemaining: m.monthMonthlyDebtRemaining,
    externalDebtPaymentsFromSalary: m.externalDebtPaymentsFromSalary,
    externalDebtPaymentsFromExternal: m.externalDebtPaymentsFromExternal,
    externalDebtPaymentsTotal: m.externalDebtPaymentsTotal,
    /** Store debts deducted from this month's salary, whether already paid or not. */
    storeCommitments: m.storeCommitments,
    monthlyDebtCommitments: m.monthlyDebtCommitments,
    /** Everything deducted from the salary: expenses, purchases, stores and monthly debts (paid or not). */
    totalFormulaDeductions: m.totalCommitments,
    totalCashOutflowsAll: m.totalCashOutflowsAll,
    availableFromSalary: roundMoney(
      m.totalCashInflows - m.cashExpenses - m.storePayments
    ),
    netAfterAllDebts: m.remainingAfterCommitments,
    netCashFlowAll: m.netCashFlowAll,
    unpaidObligationsForSalary: m.totalUnpaidObligationsForSalary,
    unpaidObligationsAll: m.totalUnpaidObligationsAll,
    legacyUndatedMonthlyPaid: m.legacyUndatedMonthlyPaid,
    legacyUndatedExternalPaid: m.legacyUndatedExternalPaid,
    committedPercent: m.committedPercent,
    freePercent: m.freePercent,
    nearCapStores: m.nearCapStores,
    salaryPlan: m.salaryPlan,
  };
}

export function makeSafeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${random}`;
}

export function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export async function sha256Hex(text: string): Promise<string> {
  if (!text) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', encoder.encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}
