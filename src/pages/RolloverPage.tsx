import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck, Unlock } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  formatDateArabic,
  formatDZD,
  formatMonthArabic,
  getNextMonthKey,
} from '../lib/calculations';
import { computeMonthlyFinancials } from '../lib/accountingEngine';
import { executeSafeMonthlyRolloverLocal, reopenClosedMonthLocal } from '../lib/localDb';

export const RolloverPage: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    otherIncomes,
    budgets,
    rollovers,
    activeMonthKey,
    showToast,
  } = useApp();

  const fromMonth = activeMonthKey;
  const toMonth = getNextMonthKey(fromMonth);

  const [newSalary, setNewSalary] = useState(String(profile?.monthlySalary ?? 0));
  const [newSavings, setNewSavings] = useState(String(profile?.savingsGoal ?? 0));
  const [updateProfileSalary, setUpdateProfileSalary] = useState(false);
  const [approved, setApproved] = useState(false);
  const [running, setRunning] = useState(false);

  const [reopenMonthKey, setReopenMonthKey] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const unpaidToCarry = useMemo(
    () =>
      debts.filter(
        (d) => d.status !== 'paid' && d.remainingAmount > 0 && d.currentMonthKey <= fromMonth
      ),
    [debts, fromMonth]
  );

  const totalCarryAmount = useMemo(
    () => unpaidToCarry.reduce((s, d) => s + d.remainingAmount, 0),
    [unpaidToCarry]
  );

  const fromBudget = useMemo(
    () => budgets.find((b) => b.monthKey === fromMonth) ?? null,
    [budgets, fromMonth]
  );

  const fromFinancials = useMemo(
    () =>
      computeMonthlyFinancials({
        activeMonthKey: fromMonth,
        salary: fromBudget?.salary ?? profile?.monthlySalary ?? 0,
        savingsGoal: fromBudget?.savingsTarget ?? profile?.savingsGoal ?? 0,
        openingCashBalance: fromBudget?.openingCashBalance ?? 0,
        stores,
        debts,
        transactions,
        dailyPurchases,
        externalDebts,
        monthlyDebts,
        otherIncomes,
        budgets,
        rollovers,
      }),
    [
      fromMonth,
      fromBudget,
      profile?.monthlySalary,
      profile?.savingsGoal,
      stores,
      debts,
      transactions,
      dailyPurchases,
      externalDebts,
      monthlyDebts,
      otherIncomes,
      budgets,
      rollovers,
    ]
  );

  const alreadyRolled = useMemo(
    () => rollovers.some((r) => r.fromMonth === fromMonth && r.toMonth === toMonth),
    [rollovers, fromMonth, toMonth]
  );

  const handleRollover = async () => {
    if (!profile || !approved) return;
    setRunning(true);
    try {
      const res = executeSafeMonthlyRolloverLocal(
        profile,
        fromMonth,
        toMonth,
        Number(newSalary || 0),
        Number(newSavings || 0),
        { updateProfileSalary }
      );
      if (res.alreadyCompleted) {
        showToast('هذا الترحيل نُفّذ مسبقاً — لم يتم إنشاء أي دين مكرر.', 'info');
      } else {
        const cashNote =
          res.carriedCashDeficit > 0
            ? ` وعجز نقدي مرحّل ${formatDZD(res.carriedCashDeficit)}`
            : res.carriedCashBalance > 0
            ? ` وفائض نقدي مرحّل ${formatDZD(res.carriedCashBalance)}`
            : '';
        showToast(
          `تم إغلاق ${formatMonthArabic(fromMonth)} وترحيل ${res.carriedCount} دين بقيمة ${formatDZD(res.carriedAmount)}${cashNote} إلى ${formatMonthArabic(toMonth)}.`,
          'success'
        );
      }
      setApproved(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر إتمام الترحيل الشهري.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleReopenSubmit = (monthKey: string) => {
    try {
      reopenClosedMonthLocal(monthKey, reopenReason);
      showToast(`تمت إعادة فتح شهر ${formatMonthArabic(monthKey)} مع توثيق السبب.`, 'success');
      setReopenMonthKey(null);
      setReopenReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر إعادة فتح الشهر.', 'error');
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Rollover Hero Card */}
      <div className="bg-brand-hero text-white rounded-lg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15px] font-medium mb-0.5">
              نظام الترحيل الشهري الآمن
            </h2>
            <p className="text-[11.5px] text-emerald-100/85 max-w-xl leading-snug">
              عند إغلاق الشهر الحالي يُرحّل الرصيد النقدي (فائض أو عجز) بشكل مستقل عن الديون غير المسددة لتجنّب الاحتساب المزدوج، مع حفظ التاريخ الأصلي وسجل السداد كاملاً.
            </p>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15">
            <div className="text-center">
              <div className="text-[10.5px] text-emerald-200">من</div>
              <div className="font-display font-medium text-[12px]">{formatMonthArabic(fromMonth)}</div>
            </div>
            <ArrowLeft className="text-emerald-300" />
            <div className="text-center">
              <div className="text-[10.5px] text-emerald-200">إلى</div>
              <div className="font-display font-medium text-[12px]">{formatMonthArabic(toMonth)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Cash Carryover vs Unpaid Obligations Separation Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60">
          <div className="text-[11px] text-slate-500">
            {fromFinancials.closingCashBalance < 0
              ? 'العجز النقدي الذي سيُرحّل (مستقل)'
              : 'الفائض النقدي الذي سيُرحّل (مستقل)'}
          </div>
          <div
            className={`font-display text-[15px] font-bold num-tabular mt-0.5 ${
              fromFinancials.closingCashBalance < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatDZD(fromFinancials.closingCashBalance)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60">
          <div className="text-[11px] text-slate-500">ديون المحلات المرحلة ({unpaidToCarry.length})</div>
          <div className="font-display text-[15px] font-bold text-indigo-600 dark:text-indigo-400 num-tabular mt-0.5">
            {formatDZD(totalCarryAmount)}
          </div>
        </div>
        <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2.5 border border-slate-200/80 dark:border-slate-800/60">
          <div className="text-[11px] text-slate-500">الديون الخارجية المتبقية (متابعة مستقلة)</div>
          <div className="font-display text-[15px] font-bold text-amber-600 dark:text-amber-400 num-tabular mt-0.5">
            {formatDZD(fromFinancials.externalDebtsRemainingAll)}
          </div>
        </div>
      </div>

      {/* Preview & Approval */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        <div className="lg:col-span-7 bg-white dark:bg-[#0F1E33] rounded-lg p-2 sm:p-3 border border-slate-200/80 dark:border-slate-800/60">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white">
              معاينة الديون التي ستُرحّل ({unpaidToCarry.length})
            </h3>
            <span className="font-display font-extrabold text-sm text-indigo-600 dark:text-indigo-400 num-tabular">
              {formatDZD(totalCarryAmount)}
            </span>
          </div>

          {unpaidToCarry.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {unpaidToCarry.map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-display font-bold text-slate-900 dark:text-white">
                      دين #{String(d.debtNumber).padStart(3, '0')} — {d.storeName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      التاريخ الأصلي المحفوظ: {formatDateArabic(d.originalDate)} · المسدد: {formatDZD(d.paidAmount)}
                    </div>
                  </div>
                  <div className="font-extrabold num-tabular text-rose-600 dark:text-rose-400">
                    {formatDZD(d.remainingAmount)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2" />
              لا توجد ديون غير مسددة للترحيل — يمكنك فتح ميزانية الشهر الجديد مباشرة.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#0F1E33] rounded-lg p-2 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 h-fit space-y-2.5">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="text-emerald-600" />
            مراجعة واعتماد إغلاق الشهر
          </h3>

          <ul className="text-[11.5px] text-slate-600 dark:text-slate-300 space-y-1 bg-slate-50 dark:bg-[#0A1626] p-2 rounded-lg">
            <li>• لن يتم إنشاء أي دين مكرر (حماية idempotency).</li>
            <li>• يُرحّل العجز أو الفائض النقدي مستقلاً عن الديون دون احتساب مزدوج.</li>
            <li>• تُقفل ميزانية {formatMonthArabic(fromMonth)} وتُمنع التعديلات دون إعادة فتح موثّقة.</li>
            <li>• يُحفظ التاريخ الأصلي وسجل السداد كاملاً.</li>
          </ul>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                راتب {formatMonthArabic(toMonth)}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={newSalary}
                onChange={(e) => setNewSalary(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-right text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                هدف الادخار
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={newSavings}
                onChange={(e) => setNewSavings(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-right text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-[11.5px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={updateProfileSalary}
              onChange={(e) => setUpdateProfileSalary(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-600"
            />
            <span>اعتماد الراتب الجديد أيضاً كراتب افتراضي في الملف الشخصي.</span>
          </label>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-600"
            />
            <span>
              راجعت الأرصدة أعلاه وأوافق على إغلاق شهر {formatMonthArabic(fromMonth)} وترحيل الديون والرصيد النقدي إلى {formatMonthArabic(toMonth)}.
            </span>
          </label>

          <button
            type="button"
            disabled={!approved || running || alreadyRolled}
            onClick={handleRollover}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-display font-medium text-[12.5px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={running ? 'animate-spin' : ''} />
            {alreadyRolled
              ? 'تم تنفيذ هذا الترحيل مسبقاً'
              : running
              ? 'جاري تنفيذ الترحيل الآمن...'
              : `اعتماد وترحيل إلى ${formatMonthArabic(toMonth)}`}
          </button>
        </div>
      </div>

      {/* Rollover History + Audited Reopen */}
      <div className="bg-white dark:bg-[#0F1E33] rounded-lg p-2 sm:p-3 border border-slate-200/80 dark:border-slate-800/60">
        <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white mb-2">
          سجل عمليات الترحيل السابقة ({rollovers.length})
        </h3>
        {rollovers.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
            {rollovers.map((r) => {
              const fromBudgetRow = budgets.find((b) => b.monthKey === r.fromMonth);
              const isFromClosed = fromBudgetRow?.status === 'closed';
              return (
                <div key={r.id} className="py-3 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-bold text-slate-900 dark:text-white">
                      {formatMonthArabic(r.fromMonth)} ← {formatMonthArabic(r.toMonth)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        الديون المرحلة: <strong>{r.carriedDebtsCount}</strong> (
                        <strong className="num-tabular text-indigo-600 dark:text-indigo-400">
                          {formatDZD(r.carriedAmount)}
                        </strong>
                        )
                      </span>
                      {typeof r.carriedCashBalance === 'number' && r.carriedCashBalance !== 0 && (
                        <span>
                          · {r.carriedCashBalance < 0 ? 'عجز نقدي مرحّل' : 'فائض نقدي مرحّل'}:{' '}
                          <strong
                            className={`num-tabular ${
                              r.carriedCashBalance < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatDZD(r.carriedCashBalance)}
                          </strong>
                        </span>
                      )}
                      {isFromClosed && (
                        <button
                          type="button"
                          onClick={() =>
                            setReopenMonthKey(reopenMonthKey === r.fromMonth ? null : r.fromMonth)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-medium cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" />
                          إعادة فتح موثّقة
                        </button>
                      )}
                    </div>
                  </div>
                  {r.reopenReason && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 px-2 py-1 rounded-md">
                      أُعيد فتحه سابقاً للسبب: {r.reopenReason}
                    </div>
                  )}
                  {reopenMonthKey === r.fromMonth && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="text"
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="اذكر سبب إعادة فتح الشهر (إلزامي للتدقيق)..."
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleReopenSubmit(r.fromMonth)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium cursor-pointer"
                      >
                        تأكيد إعادة الفتح
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
            لم يتم إجراء أي عملية ترحيل شهري بعد.
          </p>
        )}
      </div>
    </div>
  );
};
