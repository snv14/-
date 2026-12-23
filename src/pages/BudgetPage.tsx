import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Info, Lock, PiggyBank, Save, ShoppingCart, Store, Users } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { computeDashboardSummary, formatDZD, formatMonthArabic, roundMoney } from '../lib/calculations';
import { updateBudgetSettingsLocal } from '../lib/localDb';
import { tr } from '../i18n';

export const BudgetPage: React.FC = () => {
  const {
    profile,
    budgets,
    stores,
    debts,
    externalDebts,
    monthlyDebts,
    dailyPurchases,
    otherIncomes,
    transactions,
    activeMonthKey,
    setActiveMonthKey,
    navigate,
    showToast,
  } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(activeMonthKey);
  useEffect(() => setSelectedMonth(activeMonthKey), [activeMonthKey]);

  const monthOptions = useMemo(() => {
    const keys = new Set<string>([activeMonthKey]);
    budgets.forEach((b) => keys.add(b.monthKey));
    transactions.forEach((t) => keys.add(t.monthKey));
    dailyPurchases.forEach((p) => {
      if (p.date) keys.add(p.date.slice(0, 7));
    });
    monthlyDebts.forEach((d) => {
      const mk = d.monthKey || (d.paymentDate ? d.paymentDate.slice(0, 7) : '');
      if (mk) keys.add(mk);
    });
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [activeMonthKey, budgets, transactions, dailyPurchases, monthlyDebts]);

  const currentBudget = useMemo(
    () => budgets.find((b) => b.monthKey === selectedMonth) ?? null,
    [budgets, selectedMonth]
  );

  const [salaryInput, setSalaryInput] = useState(String(currentBudget?.salary ?? profile?.monthlySalary ?? 0));
  const [savingsInput, setSavingsInput] = useState(String(currentBudget?.savingsTarget ?? profile?.savingsGoal ?? 0));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSalaryInput(String(currentBudget?.salary ?? profile?.monthlySalary ?? 0));
    setSavingsInput(String(currentBudget?.savingsTarget ?? profile?.savingsGoal ?? 0));
  }, [currentBudget, profile?.monthlySalary, profile?.savingsGoal, selectedMonth]);

  // Strictly scoped to the selected month (no double-counting with store debts)
  const stats = useMemo(() => {
    const salary = roundMoney(currentBudget?.salary ?? profile?.monthlySalary ?? 0);
    const savingsTarget = roundMoney(currentBudget?.savingsTarget ?? profile?.savingsGoal ?? 0);
    const month = computeDashboardSummary(
      salary,
      selectedMonth,
      stores,
      debts,
      transactions,
      dailyPurchases,
      externalDebts,
      monthlyDebts,
      { otherIncomes }
    );
    const otherIncome = month.otherIncome;
    const cashExpenses = month.cashExpenses;
    const dailyPurchasesMonth = month.monthDailyPurchasesTotal;
    const independentMonthlyDebts = month.monthlyDebtCommitments;
    const storeCommitments = month.storeCommitments;
    const externalPaidFromSalary = month.externalDebtPaymentsFromSalary;
    const totalMonthlyOutflow = month.totalFormulaDeductions;
    const monthlyNetRemaining = month.netAfterAllDebts;
    const afterSavings = roundMoney(monthlyNetRemaining - savingsTarget);

    // Separate all-time remaining debts (informational — not deducted from this month's salary)
    const storesRemainingAll = roundMoney(debts.reduce((s, d) => s + d.remainingAmount, 0));
    const externalRemainingAll = roundMoney(externalDebts.reduce((s, d) => s + d.remainingAmount, 0));
    const totalRemainingDebtsInfo = roundMoney(storesRemainingAll + externalRemainingAll);

    const committedPct = salary > 0 ? Math.min(100, Math.round((totalMonthlyOutflow / salary) * 100)) : 0;

    // Grand total for every single store (each shop on its own) — all months.
    const storeBreakdown = stores
      .filter((s) => !s.isArchived)
      .map((s) => ({
        id: s.id,
        name: s.name,
        totalDebts: roundMoney(s.totalDebts),
        totalPaid: roundMoney(s.totalPaid),
        remainingBalance: roundMoney(s.remainingBalance),
      }))
      .sort((a, b) => b.totalDebts - a.totalDebts);
    const storesGrandTotalAll = roundMoney(storeBreakdown.reduce((s, x) => s + x.totalDebts, 0));
    const storesPaidAll = roundMoney(storeBreakdown.reduce((s, x) => s + x.totalPaid, 0));
    const storesRemainingFromStores = roundMoney(
      storeBreakdown.reduce((s, x) => s + x.remainingBalance, 0)
    );

    // Purchases grand total (all periods) + this month's subtotal.
    const purchasesAllTotal = roundMoney(dailyPurchases.reduce((s, p) => s + p.amount, 0));
    const purchasesMonthCount = dailyPurchases.filter(
      (p) => (p.date || '').slice(0, 7) === selectedMonth
    ).length;

    return {
      salary,
      savingsTarget,
      cashExpenses,
      dailyPurchasesMonth,
      independentMonthlyDebts,
      otherIncome,
      storeCommitments,
      externalPaidFromSalary,
      totalMonthlyOutflow,
      monthlyNetRemaining,
      afterSavings,
      storesRemainingAll,
      externalRemainingAll,
      totalRemainingDebtsInfo,
      committedPct,
      storeBreakdown,
      storesGrandTotalAll,
      storesPaidAll,
      storesRemainingFromStores,
      purchasesAllTotal,
      purchasesMonthCount,
    };
  }, [
    currentBudget,
    profile,
    transactions,
    dailyPurchases,
    otherIncomes,
    monthlyDebts,
    debts,
    externalDebts,
    stores,
    selectedMonth,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentBudget?.status === 'closed') {
      showToast(tr('هذه الميزانية مغلقة ولا يمكن تعديلها.'), 'warning');
      return;
    }
    setSaving(true);
    try {
      updateBudgetSettingsLocal(selectedMonth, Number(salaryInput || 0), Number(savingsInput || 0));
      showToast(tr('تم تحديث إعدادات الميزانية بنجاح.'), 'success');
    } catch {
      showToast(tr('تعذّر حفظ تعديلات الميزانية.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Month Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="text-emerald-600" />
          <div>
            <h2 className="font-display text-[14px] sm:text-[16px] font-medium text-slate-900 dark:text-white">
              {tr('ميزانية شهر {0}', formatMonthArabic(selectedMonth))}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {currentBudget?.status === 'closed' ? tr('حالة الشهر: مغلق ومرحل') : tr('حالة الشهر: مفتوح ونشط')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setActiveMonthKey(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1E33] border border-slate-200 dark:border-slate-800 text-[12px] font-medium text-slate-900 dark:text-white"
          >
            {monthOptions.map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthArabic(mk)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => navigate('rollover')}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[12px] cursor-pointer whitespace-nowrap"
          >
            {tr('إغلاق وترحيل الشهر')}
          </button>
        </div>
      </div>

      {/* KPI Breakdown (Strictly for Selected Month) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="bg-salary-card text-white rounded-lg p-2.5 min-w-0">
          <div className="text-[11px] text-emerald-100 truncate">{tr('الراتب المعتمد')}</div>
          <div className="font-display text-[13px] sm:text-[15px] font-medium num-tabular mt-0.5 truncate">
            {formatDZD(stats.salary)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">{tr('مصاريف ومشتريات الشهر')}</div>
          <div className="font-display text-[13px] sm:text-[15px] font-medium text-sky-600 num-tabular mt-0.5 truncate">
            {formatDZD(stats.cashExpenses + stats.dailyPurchasesMonth)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">{tr('ديون الشهر المستقلة')}</div>
          <div className="font-display text-[13px] sm:text-[15px] font-medium text-indigo-600 dark:text-indigo-400 num-tabular mt-0.5 truncate">
            {formatDZD(stats.independentMonthlyDebts)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">{tr('الرصيد الباقي')}</div>
          <div
            className={`font-display text-[13px] sm:text-[15px] font-medium num-tabular mt-0.5 truncate ${
              stats.monthlyNetRemaining >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatDZD(stats.monthlyNetRemaining)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* Clean Selected-Month Balance Ledger */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
                {tr('ملخص التوازن المالي للشهر')}
              </h3>
              <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2] num-tabular">
                {stats.committedPct}% {tr('مستهلك')}
              </span>
            </div>

            {stats.salary > 0 && (
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    stats.monthlyNetRemaining < 0
                      ? 'bg-rose-500'
                      : stats.committedPct >= 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${stats.committedPct}%` }}
                />
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800/50 text-sm">
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">{tr('الراتب الشهري')}</span>
                <span className="font-bold num-tabular text-slate-900 dark:text-white">
                  +{formatDZD(stats.salary)}
                </span>
              </div>
              {stats.otherIncome > 0 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">{tr('الدخل الإضافي')}</span>
                  <span className="font-medium num-tabular text-emerald-600 dark:text-emerald-400">
                    +{formatDZD(stats.otherIncome)}
                  </span>
                </div>
              )}
              {stats.externalPaidFromSalary > 0 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">
                    {tr('ناقص: ديون خارجية مدفوعة من الراتب')}
                  </span>
                  <span className="font-medium num-tabular text-orange-600 dark:text-orange-400">
                    -{formatDZD(stats.externalPaidFromSalary)}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">{tr('ناقص: المصاريف النقدية')}</span>
                <span className="font-medium num-tabular text-sky-600">
                  -{formatDZD(stats.cashExpenses)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate('daily-log')}
                  className="text-slate-600 dark:text-slate-300 hover:text-[#0E8490] hover:underline cursor-pointer text-start"
                >
                  {tr('ناقص: المشتريات اليومية للشهر')}
                </button>
                <span className="font-medium num-tabular text-amber-600 dark:text-amber-400">
                  -{formatDZD(stats.dailyPurchasesMonth)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate('monthly-debts')}
                  className="text-slate-600 dark:text-slate-300 hover:text-[#0E8490] hover:underline cursor-pointer text-start"
                >
                  {tr('ناقص: ديون الشهر المستقلة')}
                </button>
                <span className="font-medium num-tabular text-indigo-600 dark:text-indigo-400">
                  -{formatDZD(stats.independentMonthlyDebts)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate('stores')}
                  className="text-slate-600 dark:text-slate-300 hover:text-[#0E8490] hover:underline cursor-pointer text-start"
                >
                  {tr('ناقص: المحلات (قبل السداد وبعده)')}
                </button>
                <span className="font-medium num-tabular text-rose-600 dark:text-rose-400">
                  -{formatDZD(stats.storeCommitments)}
                </span>
              </div>

              <div className="py-2.5 flex justify-between gap-2 bg-[#E6F8EE] dark:bg-[#0A2C22] px-3 rounded-xl">
                <span className="font-display font-bold text-[#0B5B3B] dark:text-[#A7F3D0]">
                  {tr('الرصيد الباقي')}
                </span>
                <span
                  className={`font-display font-extrabold text-base num-tabular ${
                    stats.monthlyNetRemaining >= 0
                      ? 'text-[#047857] dark:text-[#6EE7B7]'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatDZD(stats.monthlyNetRemaining)}
                </span>
              </div>

              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">{tr('هدف الادخار المخطط')}</span>
                <span className="font-medium num-tabular text-amber-600">
                  -{formatDZD(stats.savingsTarget)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="font-display font-bold text-slate-900 dark:text-white">
                  {tr('الصافي بعد الادخار')}
                </span>
                <span
                  className={`font-display font-extrabold text-base num-tabular ${
                    stats.afterSavings >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatDZD(stats.afterSavings)}
                </span>
              </div>
            </div>
          </div>

          {/* Separate Informational Card: Total Remaining Debts (All Months) */}
          <div className="bg-[#F4F9FB] dark:bg-[#0C222B] rounded-lg p-3 border border-[#CBE6EE] dark:border-[#1E4754] space-y-2">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white">
                  {tr('إجمالي الديون المتبقية (معلوماتي)')}
                </h3>
                <p className="text-[11px] text-[#4C7E8A] dark:text-[#98CAD2]">
                  {tr('متابعة للديون المتبقية عبر كل الأشهر دون خصمها مرتين من راتب هذا الشهر.')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => navigate('debts')}
                className="rounded-lg bg-white dark:bg-[#0F1E33] border border-[#D4EBF0] dark:border-[#1C414F] p-2 text-start hover:border-[#0E8490] transition cursor-pointer"
              >
                <div className="text-[11px] text-[#4C7E8A] dark:text-[#98CAD2] flex items-center gap-1 truncate">
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('المتبقي للمحلات')}</span>
                </div>
                <div className="font-display text-[13px] font-bold text-rose-600 dark:text-rose-400 num-tabular mt-0.5 truncate">
                  {formatDZD(stats.storesRemainingAll)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('external-debts')}
                className="rounded-lg bg-white dark:bg-[#0F1E33] border border-[#D4EBF0] dark:border-[#1C414F] p-2 text-start hover:border-[#0E8490] transition cursor-pointer"
              >
                <div className="text-[11px] text-[#4C7E8A] dark:text-[#98CAD2] flex items-center gap-1 truncate">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('المتبقي للديون الخارجية')}</span>
                </div>
                <div className="font-display text-[13px] font-bold text-amber-600 dark:text-amber-400 num-tabular mt-0.5 truncate">
                  {formatDZD(stats.externalRemainingAll)}
                </div>
              </button>

              <div className="rounded-lg bg-white dark:bg-[#0F1E33] border border-[#C5E4EC] dark:border-[#1F4A59] p-2 text-start">
                <div className="text-[11px] text-[#0B4D59] dark:text-[#CBEBF0] truncate">
                  {tr('إجمالي المتبقي')}
                </div>
                <div className="font-display text-[13px] font-extrabold text-[#0B3B46] dark:text-white num-tabular mt-0.5 truncate">
                  {formatDZD(stats.totalRemainingDebtsInfo)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Editable Settings */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0F1E33] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/60 h-fit">
          <div className="flex items-center gap-1.5 mb-2">
            <PiggyBank className="text-emerald-600" />
            <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
              {tr('ضبط الراتب وهدف الادخار')}
            </h3>
          </div>

          {currentBudget?.status === 'closed' ? (
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#0A1626] flex items-center gap-2 text-[12px] text-slate-600 dark:text-slate-300">
              <Lock className="shrink-0 text-slate-400" />
              <span>{tr('تم إغلاق هذا الشهر وترحيل أرصدته، لذا تم قفل أرقامه لحماية دقة التقارير التاريخية.')}</span>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-2.5">
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {tr('الراتب لهذا الشهر (DZD)')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={salaryInput}
                  onChange={(e) => setSalaryInput(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-start text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {tr('هدف الادخار الشهري (DZD)')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={savingsInput}
                  onChange={(e) => setSavingsInput(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-start text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? tr('جاري الحفظ...') : tr('حفظ إعدادات الميزانية')}
              </button>
            </form>
          )}
        </div>

        {/* Per-store grand totals */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0F1E33] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
                  {tr('المجموع الكلي لكل محل')}
                </h3>
                <p className="text-[11px] text-[#4C7E8A] dark:text-[#98CAD2]">
                  {tr('كل محل على حدة — مستقل عن ديون الشهر والمشتريات.')}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2] whitespace-nowrap num-tabular">
              {tr('{0} محل', stats.storeBreakdown.length)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                  <th className="py-2 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                    {tr('المحل')}
                  </th>
                  <th className="py-2 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                    {tr('مجموع الديون')}
                  </th>
                  <th className="py-2 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                    {tr('المسدد')}
                  </th>
                  <th className="py-2 px-2.5 border-b border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                    {tr('الباقي')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.storeBreakdown.length > 0 ? (
                  stats.storeBreakdown.map((store, idx) => (
                    <tr
                      key={store.id}
                      className={
                        idx % 2 === 1
                          ? 'bg-[#F5FBFD] dark:bg-[#0E2B35]'
                          : 'bg-white/80 dark:bg-[#0B232C]'
                      }
                    >
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-[#0B3B46] dark:text-white whitespace-nowrap">
                        {store.name}
                      </td>
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-rose-600 dark:text-rose-400 num-tabular whitespace-nowrap">
                        {formatDZD(store.totalDebts)}
                      </td>
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-emerald-700 dark:text-emerald-300 num-tabular whitespace-nowrap">
                        {formatDZD(store.totalPaid)}
                      </td>
                      <td className="py-2 px-2.5 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-[#0B3B46] dark:text-white num-tabular whitespace-nowrap">
                        {formatDZD(store.remainingBalance)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-6 px-3 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center text-[12px] text-slate-400 dark:text-slate-500"
                    >
                      {tr('لا توجد محلات مسجلة بعد.')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#E3F6EA] dark:bg-[#0F3328] font-medium text-[#0B3B46] dark:text-[#D1FAE5]">
                  <td className="py-2 px-2.5 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm whitespace-nowrap">
                    {tr('المجموع الكلي للمحلات')}
                  </td>
                  <td className="py-2 px-2.5 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-rose-700 dark:text-rose-300 num-tabular whitespace-nowrap">
                    {formatDZD(stats.storesGrandTotalAll)}
                  </td>
                  <td className="py-2 px-2.5 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-[#065F46] dark:text-emerald-300 num-tabular whitespace-nowrap">
                    {formatDZD(stats.storesPaidAll)}
                  </td>
                  <td className="py-2 px-2.5 border-t border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm num-tabular whitespace-nowrap">
                    {formatDZD(stats.storesRemainingFromStores)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Purchases grand total */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0F1E33] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/60 h-fit space-y-2">
          <div className="flex items-start gap-2 min-w-0">
            <ShoppingCart className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
                {tr('المجموع الكلي للمشتريات')}
              </h3>
              <p className="text-[11px] text-[#4C7E8A] dark:text-[#98CAD2]">
                {tr('سجل مستقل تماماً عن المحلات وديون الشهر.')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('daily-log')}
            className="w-full rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-2.5 text-center hover:border-amber-400 transition cursor-pointer"
          >
            <div className="text-[11px] text-amber-800 dark:text-amber-300">{tr('كل الفترات')}</div>
            <div className="font-display text-[16px] sm:text-[18px] font-medium num-tabular text-amber-700 dark:text-amber-300 mt-0.5">
              {formatDZD(stats.purchasesAllTotal)}
            </div>
          </button>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/50 text-[12px]">
            <div className="py-1.5 flex justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300">
                {tr('مشتريات {0}', formatMonthArabic(selectedMonth))}
              </span>
              <span className="font-medium num-tabular text-slate-900 dark:text-white whitespace-nowrap">
                {formatDZD(stats.dailyPurchasesMonth)}
              </span>
            </div>
            <div className="py-1.5 flex justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300">{tr('عدد المشتريات هذا الشهر')}</span>
              <span className="font-medium num-tabular text-slate-900 dark:text-white whitespace-nowrap">
                {stats.purchasesMonthCount}
              </span>
            </div>
            <div className="py-1.5 flex justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300">{tr('ديون الشهر المستقلة')}</span>
              <span className="font-medium text-indigo-600 dark:text-indigo-400 num-tabular whitespace-nowrap">
                {formatDZD(stats.independentMonthlyDebts)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
