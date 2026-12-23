import React from 'react';
import { Wallet } from 'lucide-react';
import {
  formatDZD,
  formatMonthArabic,
  getCurrentTimeString,
  getTodayDateKey,
} from '../lib/calculations';
import { computeMonthlyFinancials } from '../lib/accountingEngine';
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
  UserProfile,
} from '../types/finance';
import { getDir, tr } from '../i18n';

export type PdfReportPeriod = 'all' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface PdfReportOptions {
  title: string;
  period: PdfReportPeriod;
  storeFilter: string; // 'all' or storeId
  onlyUnpaidDebts: boolean;
  includeSummary: boolean;
  includeStores: boolean;
  includeStoreDebts: boolean;
  includeExternalDebts: boolean;
  includeTransactions: boolean;
  note: string;
}

interface PrintableReportDocumentProps {
  profile: UserProfile | null;
  stores: Store[];
  debts: DebtCard[];
  externalDebts: ExternalDebt[];
  monthlyDebts?: MonthlyDebt[];
  dailyPurchases?: DailyPurchase[];
  otherIncomes?: OtherIncomeEntry[];
  budgets?: MonthlyBudget[];
  rollovers?: RolloverLog[];
  transactions: Transaction[];
  activeMonthKey: string;
  salary: number;
  options: PdfReportOptions;
}

const PERIOD_LABELS: Record<PdfReportPeriod, string> = {
  all: 'كل الفترات',
  daily: 'اليوم',
  weekly: 'آخر 7 أيام',
  monthly: 'شهري',
  yearly: 'سنوي',
};

function formatSlashDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDebtStatusLabel(status: 'paid' | 'partial' | 'unpaid'): {
  label: string;
  cls: string;
} {
  if (status === 'paid') {
    return {
      label: tr('مسدد'),
      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    };
  }
  if (status === 'partial') {
    return {
      label: tr('سداد جزئي'),
      cls: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  return {
    label: tr('غير مسدد'),
    cls: 'bg-rose-50 text-rose-700 border border-rose-200',
  };
}

function matchesPeriod(dateStr: string, monthKey: string | undefined, period: PdfReportPeriod, activeMonthKey: string, today: string, currentYear: string): boolean {
  if (period === 'all') return true;
  if (!dateStr) return false;
  if (period === 'daily') return dateStr === today;
  if (period === 'weekly') {
    const diffDays = (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= -1 && diffDays <= 7;
  }
  if (period === 'monthly') {
    return monthKey ? monthKey === activeMonthKey : dateStr.startsWith(activeMonthKey);
  }
  return dateStr.startsWith(currentYear);
}

export const PrintableReportDocument: React.FC<PrintableReportDocumentProps> = ({
  profile,
  stores,
  debts,
  externalDebts,
  monthlyDebts = [],
  dailyPurchases = [],
  otherIncomes = [],
  budgets = [],
  rollovers = [],
  transactions,
  activeMonthKey,
  salary,
  options,
}) => {
  const today = getTodayDateKey();
  const timeNow = getCurrentTimeString();
  const currentYear = activeMonthKey.slice(0, 4);

  const selectedStore =
    options.storeFilter !== 'all' ? stores.find((s) => s.id === options.storeFilter) : null;

  const periodText =
    options.period === 'monthly'
      ? tr('شهري — {0}', formatMonthArabic(activeMonthKey))
      : options.period === 'yearly'
        ? tr('سنوي — {0}', currentYear)
        : tr(PERIOD_LABELS[options.period]);

  const scopedTransactions = transactions
    .filter((t) => (options.storeFilter === 'all' ? true : t.storeId === options.storeFilter))
    .filter((t) =>
      matchesPeriod(t.date, t.monthKey, options.period, activeMonthKey, today, currentYear)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const scopedStores = stores
    .filter((s) => !s.isArchived)
    .filter((s) => (options.storeFilter === 'all' ? true : s.id === options.storeFilter))
    .sort((a, b) => b.remainingBalance - a.remainingBalance);

  const scopedStoreDebts = debts
    .filter((d) => (options.storeFilter === 'all' ? true : d.storeId === options.storeFilter))
    .filter((d) => (options.onlyUnpaidDebts ? d.remainingAmount > 0.01 : true))
    .filter((d) =>
      options.period === 'all'
        ? true
        : matchesPeriod(
            d.originalDate,
            d.originMonthKey,
            options.period,
            activeMonthKey,
            today,
            currentYear
          ) || (options.period === 'monthly' && d.isRolledOver && d.remainingAmount > 0.01)
    )
    .sort((a, b) => b.originalDate.localeCompare(a.originalDate));

  const scopedExternalDebts = externalDebts
    .filter(() => options.storeFilter === 'all')
    .filter((d) => (options.onlyUnpaidDebts ? d.remainingAmount > 0.01 : true))
    .filter((d) =>
      options.period === 'all'
        ? true
        : matchesPeriod(d.dueDate, undefined, options.period, activeMonthKey, today, currentYear)
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Financial Summary Totals driven by Central Accounting Engine (Single Source of Truth)
  const monthFinancials = computeMonthlyFinancials({
    activeMonthKey,
    salary,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    otherIncomes,
    budgets,
    rollovers,
  });

  const cashExpenses =
    options.period === 'monthly' && options.storeFilter === 'all'
      ? monthFinancials.cashExpenses
      : scopedTransactions
          .filter((t) => t.type === 'cash_expense')
          .reduce((sum, t) => sum + t.amount, 0);

  const storeDebtTotals = scopedStoreDebts.reduce(
    (acc, d) => ({
      original: acc.original + d.originalAmount,
      paid: acc.paid + d.paidAmount,
      remaining: acc.remaining + d.remainingAmount,
      rolledRemaining:
        acc.rolledRemaining + (d.originMonthKey < activeMonthKey ? d.remainingAmount : 0),
    }),
    { original: 0, paid: 0, remaining: 0, rolledRemaining: 0 }
  );

  const externalDebtTotals = scopedExternalDebts.reduce(
    (acc, d) => ({
      original: acc.original + d.amount,
      paid: acc.paid + d.paidAmount,
      remaining: acc.remaining + d.remainingAmount,
    }),
    { original: 0, paid: 0, remaining: 0 }
  );

  const grandTotalDebts = storeDebtTotals.original + externalDebtTotals.original;
  const grandTotalPaid = storeDebtTotals.paid + externalDebtTotals.paid;
  const grandTotalRemaining = storeDebtTotals.remaining + externalDebtTotals.remaining;
  const availableFromSalary = monthFinancials.closingCashBalance;

  const storeTableTotals = scopedStores.reduce(
    (acc, s) => ({
      cap: acc.cap + s.debtCap,
      debts: acc.debts + s.totalDebts,
      paid: acc.paid + s.totalPaid,
      remaining: acc.remaining + s.remainingBalance,
    }),
    { cap: 0, debts: 0, paid: 0, remaining: 0 }
  );

  const hasAnySection =
    options.includeSummary ||
    options.includeStores ||
    options.includeStoreDebts ||
    options.includeExternalDebts ||
    options.includeTransactions;

  return (
    <article
      dir={getDir()}
      className="pdf-report-doc bg-white text-slate-900 w-full font-sans leading-relaxed"
    >
      {/* Branded Report Header */}
      <header className="border-b-2 border-[#126466] pb-4 mb-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 print:flex-row">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#126466] text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium tracking-wide text-[#127E7F] mb-0.5">
              {tr('تطبيق ميزانيتي — تقرير مالي رسمي')}
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-medium text-[#0A3335] leading-tight">
              {options.title.trim() || tr('التقرير المالي وتقرير الديون')}
            </h1>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                <strong className="text-slate-800">{tr('المستخدم:')}</strong>{' '}
                {profile?.fullName || tr('مستخدم ميزانيتي')}
              </span>
              <span>
                <strong className="text-slate-800">{tr('النطاق الزمني:')}</strong> {periodText}
              </span>
              <span>
                <strong className="text-slate-800">{tr('المحل:')}</strong>{' '}
                {selectedStore ? `${selectedStore.icon} ${selectedStore.name}` : tr('جميع المحلات')}
              </span>
              {options.onlyUnpaidDebts && (
                <span className="font-medium text-rose-700">{tr('تصفية: الديون غير المسددة فقط')}</span>
              )}
            </div>
          </div>
        </div>

        <div className="text-start sm:text-end print:text-end text-[11px] text-slate-500 shrink-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex sm:block items-center justify-between gap-2">
          <div>
            <div className="font-medium text-slate-800">{tr('تاريخ الإصدار')}</div>
            <div className="num-tabular text-slate-700 mt-0.5">{formatSlashDate(today)} · {timeNow}</div>
          </div>
          <div className="sm:mt-1 sm:pt-1 sm:border-t sm:border-slate-200 text-[11px] font-medium text-[#127E7F]">
            {tr('العملة: دج (DZD)')}
          </div>
        </div>
      </header>

      {!hasAnySection && (
        <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
          {tr('يرجى اختيار قسم واحد على الأقل لعرضه في التقرير.')}
        </div>
      )}

      {/* Section 1: Financial Summary & Budget */}
      {options.includeSummary && (
        <section className="pdf-section mb-6">
          <h2 className="font-display text-sm font-medium text-[#126466] border-s-4 border-[#16A36A] ps-2.5 mb-3">
            {tr('أولاً: الملخص المالي والميزانية')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 sm:gap-2.5 mb-2.5 sm:mb-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500 font-medium">{tr('الراتب الشهري')}</div>
              <div className="font-display text-base font-medium text-slate-900 num-tabular mt-0.5">
                {formatDZD(salary)}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <div className="text-[11px] text-sky-800 font-medium">{tr('المصاريف النقدية')}</div>
              <div className="font-display text-base font-medium text-sky-900 num-tabular mt-0.5">
                {formatDZD(cashExpenses)}
              </div>
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
              <div className="text-[11px] text-teal-800 font-medium">
                {availableFromSalary < 0
                  ? tr('العجز النقدي الصافي')
                  : tr('صافي الرصيد النقدي')}
              </div>
              <div
                className={`font-display text-base font-medium num-tabular mt-0.5 ${
                  availableFromSalary < 0 ? 'text-rose-700' : 'text-[#126466]'
                }`}
              >
                {formatDZD(availableFromSalary)}
              </div>
              <div className="text-[10.5px] text-teal-700 mt-0.5 num-tabular">
                {tr('المشتريات')}: {formatDZD(monthFinancials.monthDailyPurchasesTotal)} ·{' '}
                {tr('المدفوع فعلياً')}: {formatDZD(monthFinancials.totalCashOutflowsFromSalary)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 sm:gap-2.5">
            <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
              <div className="text-[11px] text-purple-800 font-medium">
                {tr('مجموع الديون (المحلات + الخارجية)')}
              </div>
              <div className="font-display text-base font-medium text-purple-900 num-tabular mt-0.5">
                {formatDZD(grandTotalDebts)}
              </div>
              <div className="text-[11px] text-purple-700 mt-1 flex justify-between gap-2">
                <span>{tr('المحلات:')}{' '} {formatDZD(storeDebtTotals.original)}</span>
                <span>{tr('الخارجية:')}{' '} {formatDZD(externalDebtTotals.original)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="text-[11px] text-emerald-800 font-medium">{tr('إجمالي المبالغ المسددة')}</div>
              <div className="font-display text-base font-medium text-emerald-900 num-tabular mt-0.5">
                {formatDZD(grandTotalPaid)}
              </div>
              <div className="text-[11px] text-emerald-700 mt-1 flex justify-between gap-2">
                <span>{tr('المحلات:')}{' '} {formatDZD(storeDebtTotals.paid)}</span>
                <span>{tr('الخارجية:')}{' '} {formatDZD(externalDebtTotals.paid)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
              <div className="text-[11px] text-rose-800 font-medium">{tr('إجمالي الباقي غير المسدد')}</div>
              <div className="font-display text-base font-medium text-rose-900 num-tabular mt-0.5">
                {formatDZD(grandTotalRemaining)}
              </div>
              <div className="text-[11px] text-rose-700 mt-1 flex justify-between gap-2">
                <span>{tr('مرحّل:')}{' '} {formatDZD(storeDebtTotals.rolledRemaining)}</span>
                <span>{tr('خارجي:')}{' '} {formatDZD(externalDebtTotals.remaining)}</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Stores & Cap Breakdown */}
      {options.includeStores && (
        <section className="pdf-section mb-6">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-display text-sm font-medium text-[#126466] border-s-4 border-[#28658A] ps-2.5">
              {tr('ثانياً: جدول المحلات وأرصدة السقف (')}{scopedStores.length})
            </h2>
          </div>

          {scopedStores.length > 0 ? (
            <div className="m-table-wrap overflow-x-auto print:overflow-visible">
              <table className="pdf-table m-pdf-table w-full sm:min-w-[540px] print:min-w-0 border-collapse text-xs">
              <thead>
                <tr className="bg-[#126466] text-white">
                  <th className="py-2 px-2.5 text-start font-medium border border-[#126466]">{tr('المحل')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#126466]">{tr('السقف')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#126466]">
                    {tr('إجمالي الديون')}
                  </th>
                  <th className="py-2 px-2 text-center font-medium border border-[#126466]">{tr('المسدد')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#126466]">{tr('الباقي')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#126466] w-28">
                    {tr('نسبة الاستهلاك')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {scopedStores.map((store, idx) => {
                  const pct =
                    store.debtCap > 0
                      ? Math.min(100, Math.round((store.remainingBalance / store.debtCap) * 100))
                      : 0;
                  const barColor =
                    pct >= 100
                      ? 'bg-rose-600'
                      : pct >= 85
                        ? 'bg-orange-500'
                        : pct >= 70
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';
                  return (
                    <tr key={store.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="py-2 px-2.5 font-medium text-slate-900 border border-slate-200">
                        {store.icon} {store.name}
                      </td>
                      <td className="py-2 px-2 text-center num-tabular text-slate-600 border border-slate-200">
                        {store.debtCap > 0 ? formatDZD(store.debtCap) : '—'}
                      </td>
                      <td className="py-2 px-2 text-center num-tabular text-slate-800 border border-slate-200">
                        {formatDZD(store.totalDebts)}
                      </td>
                      <td className="py-2 px-2 text-center num-tabular text-emerald-700 font-medium border border-slate-200">
                        {formatDZD(store.totalPaid)}
                      </td>
                      <td className="py-2 px-2 text-center num-tabular font-medium text-rose-700 border border-slate-200">
                        {formatDZD(store.remainingBalance)}
                      </td>
                      <td className="py-2 px-2 border border-slate-200">
                        {store.debtCap > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="num-tabular text-[11px] font-medium text-slate-700 w-8 text-end">
                              {pct}%
                            </span>
                          </div>
                        ) : (
                          <div className="text-center text-[11px] text-slate-400">{tr('غير محدد')}</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-teal-50 font-medium text-slate-900">
                  <td className="py-2 px-2.5 border border-slate-300">{tr('الإجمالي')}</td>
                  <td className="py-2 px-2 text-center num-tabular border border-slate-300">
                    {formatDZD(storeTableTotals.cap)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular border border-slate-300">
                    {formatDZD(storeTableTotals.debts)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular text-emerald-800 border border-slate-300">
                    {formatDZD(storeTableTotals.paid)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular text-rose-800 border border-slate-300">
                    {formatDZD(storeTableTotals.remaining)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular text-[11px] border border-slate-300">
                    {storeTableTotals.cap > 0
                      ? `${Math.round((storeTableTotals.remaining / storeTableTotals.cap) * 100)}%`
                      : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
              {tr('لا توجد محلات مسجلة ضمن نطاق التقرير.')}
            </div>
          )}
        </section>
      )}

      {/* Section 3: Store Debt Cards */}
      {options.includeStoreDebts && (
        <section className="pdf-section mb-6">
          <h2 className="font-display text-sm font-medium text-[#126466] border-s-4 border-rose-500 ps-2.5 mb-2.5">
            {tr('ثالثاً: تفاصيل ديون المحلات (')}{scopedStoreDebts.length})
          </h2>

          {scopedStoreDebts.length > 0 ? (
            <div className="m-table-wrap overflow-x-auto print:overflow-visible">
              <table className="pdf-table m-pdf-table w-full sm:min-w-[560px] print:min-w-0 border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="py-2 px-2 text-start font-medium border border-slate-800 w-[30%]">{tr('الاسم')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-800 w-[17%]">{tr('المبلغ')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-800 w-[19%]">{tr('تاريخ السداد')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-800 w-[17%]">{tr('السداد')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-800 w-[17%]">{tr('الباقي')}</th>
                </tr>
              </thead>
              <tbody>
                {scopedStoreDebts.map((debt, idx) => {
                  const st = getDebtStatusLabel(debt.status);
                  return (
                    <tr key={debt.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="py-1.5 px-2 font-medium text-slate-900 border border-slate-200">
                        <div className="flex flex-wrap items-center gap-1">
                          <span>{debt.storeName}</span>
                          <span className="text-[10px] font-normal text-slate-500 num-tabular">
                            #{String(debt.debtNumber).padStart(3, '0')}
                          </span>
                          {debt.isRolledOver && (
                            <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-1 py-0.5 rounded">
                              {tr('مرحّل')}
                            </span>
                          )}
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-medium whitespace-nowrap ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        {debt.description && (
                          <div className="text-[10px] font-normal text-slate-600 mt-0.5">
                            {debt.description}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular text-slate-900 font-medium border border-slate-200">
                        {formatDZD(debt.originalAmount)}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular text-slate-600 border border-slate-200">
                        <span dir="ltr">{formatSlashDate(debt.originalDate)}</span>
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular text-emerald-700 font-medium border border-slate-200">
                        {formatDZD(debt.paidAmount)}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular text-rose-700 font-medium border border-slate-200">
                        {formatDZD(debt.remainingAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-medium text-slate-900">
                  <td className="py-2 px-2.5 text-start border border-slate-300">
                    {tr('مجموع ديون المحلات (')}{scopedStoreDebts.length} {' '}{tr('بطاقة)')}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular border border-slate-300">
                    {formatDZD(storeDebtTotals.original)}
                  </td>
                  <td className="py-2 px-2 text-center text-slate-500 border border-slate-300">—</td>
                  <td className="py-2 px-2 text-center num-tabular text-emerald-800 border border-slate-300">
                    {formatDZD(storeDebtTotals.paid)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular text-rose-800 border border-slate-300">
                    {formatDZD(storeDebtTotals.remaining)}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
              {tr('لا توجد ديون محلات مطابقة لمعايير التقرير.')}
            </div>
          )}
        </section>
      )}

      {/* Section 4: External Debts */}
      {options.includeExternalDebts && (
        <section className="pdf-section mb-6">
          <h2 className="font-display text-sm font-medium text-[#28658A] border-s-4 border-[#28658A] ps-2.5 mb-2.5">
            {tr('رابعاً: سجل الديون الخارجية (')}{scopedExternalDebts.length})
          </h2>

          {options.storeFilter !== 'all' ? (
            <div className="border border-slate-200 rounded-lg p-3 text-xs text-slate-500">
              {tr('الديون الخارجية غير مرتبطة بمحل محدد — اختر «جميع المحلات» لإظهارها في التقرير.')}
            </div>
          ) : scopedExternalDebts.length > 0 ? (
            <div className="m-table-wrap overflow-x-auto print:overflow-visible">
              <table className="pdf-table m-pdf-table w-full sm:min-w-[560px] print:min-w-0 border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#28658A] text-white">
                  <th className="py-2 px-2 text-start font-medium border border-[#28658A] w-[30%]">{tr('الاسم')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#28658A] w-[17%]">{tr('المبلغ')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#28658A] w-[19%]">{tr('تاريخ السداد')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#28658A] w-[17%]">{tr('السداد')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-[#28658A] w-[17%]">{tr('الباقي')}</th>
                </tr>
              </thead>
              <tbody>
                {scopedExternalDebts.map((debt, idx) => {
                  const st = getDebtStatusLabel(debt.status);
                  return (
                    <tr key={debt.id} className={idx % 2 === 1 ? 'bg-blue-50/35' : 'bg-white'}>
                      <td className="py-1.5 px-2 font-medium text-slate-900 border border-slate-200">
                        <div className="flex flex-wrap items-center gap-1">
                          <span>{debt.personName}</span>
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-medium whitespace-nowrap ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        {debt.debtName && debt.debtName.trim() !== 'دين خارجي' && (
                          <div className="text-[10px] font-normal text-slate-600 mt-0.5">
                            {debt.debtName}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular font-medium text-slate-900 border border-slate-200">
                        {formatDZD(debt.amount)}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular text-slate-600 border border-slate-200">
                        <span dir="ltr">{formatSlashDate(debt.dueDate)}</span>
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular font-medium text-emerald-700 border border-slate-200">
                        {formatDZD(debt.paidAmount)}
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular font-medium text-rose-700 border border-slate-200">
                        {formatDZD(debt.remainingAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-blue-50 font-medium text-slate-900">
                  <td className="py-2 px-2.5 text-start border border-slate-300">
                    {tr('مجموع الديون الخارجية (')}{scopedExternalDebts.length} {' '}{tr('سجل)')}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular border border-slate-300">
                    {formatDZD(externalDebtTotals.original)}
                  </td>
                  <td className="py-2 px-2 text-center text-slate-500 border border-slate-300">—</td>
                  <td className="py-2 px-2 text-center num-tabular text-emerald-800 border border-slate-300">
                    {formatDZD(externalDebtTotals.paid)}
                  </td>
                  <td className="py-2 px-2 text-center num-tabular text-rose-800 border border-slate-300">
                    {formatDZD(externalDebtTotals.remaining)}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
              {tr('لا توجد ديون خارجية مطابقة لمعايير التقرير.')}
            </div>
          )}
        </section>
      )}

      {/* Section 5: Transactions Log */}
      {options.includeTransactions && (
        <section className="pdf-section mb-6">
          <h2 className="font-display text-sm font-medium text-[#126466] border-s-4 border-amber-500 ps-2.5 mb-2.5">
            {tr('خامساً: سجل العمليات (')}{scopedTransactions.length})
          </h2>

          {scopedTransactions.length > 0 ? (
            <div className="m-table-wrap overflow-x-auto print:overflow-visible">
              <table className="pdf-table m-pdf-table w-full sm:min-w-[500px] print:min-w-0 border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-700 text-white">
                  <th className="py-2 px-2 text-center font-medium border border-slate-700">{tr('التاريخ')}</th>
                  <th className="py-2 px-2 text-start font-medium border border-slate-700">{tr('الجهة / المحل')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-700">{tr('النوع')}</th>
                  <th className="py-2 px-2 text-center font-medium border border-slate-700">{tr('المبلغ')}</th>
                  <th className="py-2 px-2 text-start font-medium border border-slate-700">{tr('الوصف')}</th>
                </tr>
              </thead>
              <tbody>
                {scopedTransactions.map((tx, idx) => {
                  const typeMeta =
                    tx.type === 'debt'
                      ? { label: tr('دين جديد'), cls: 'text-rose-700 bg-rose-50 border-rose-200' }
                      : tx.type === 'payment'
                        ? { label: tr('سداد'), cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' }
                        : { label: tr('مصروف نقدي'), cls: 'text-sky-700 bg-sky-50 border-sky-200' };
                  return (
                    <tr key={tx.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="py-1.5 px-2 text-center num-tabular text-slate-600 border border-slate-200 whitespace-nowrap">
                        {formatSlashDate(tx.date)}
                      </td>
                      <td className="py-1.5 px-2 font-medium text-slate-900 border border-slate-200">
                        {tx.storeName || tr('مصروف عام')}
                      </td>
                      <td className="py-1.5 px-2 text-center border border-slate-200">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${typeMeta.cls}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-center num-tabular font-medium text-slate-900 border border-slate-200 whitespace-nowrap">
                        {formatDZD(tx.amount)}
                      </td>
                      <td className="py-1.5 px-2 text-slate-700 border border-slate-200">
                        {tx.description || tx.notes || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
              {tr('لا توجد عمليات مسجلة في هذه الفترة.')}
            </div>
          )}
        </section>
      )}

      {/* Optional User Note */}
      {options.note.trim() && (
        <section className="pdf-section mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="text-xs font-medium text-slate-800 mb-1">{tr('ملاحظات:')}</div>
          <p className="text-xs text-slate-700 whitespace-pre-wrap">{options.note.trim()}</p>
        </section>
      )}

      {/* Footer */}
      <footer className="mt-6 pt-3 border-t border-slate-300 flex items-center justify-between text-[11px] text-slate-500">
        <span>{tr('تطبيق ميزانيتي — نظام الإدارة المالية الشخصية ومتابعة الديون')}</span>
        <span className="num-tabular">
          {formatSlashDate(today)} · {timeNow}
        </span>
      </footer>
    </article>
  );
};
