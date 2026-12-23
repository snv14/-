import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, FileText, Printer, ShieldCheck } from 'lucide-react';
import { downloadExcel, recordsToRows } from '../lib/excel';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { formatDZD, formatMonthArabic, getPrevMonthKey, getTodayDateKey } from '../lib/calculations';
import { computeMonthlyFinancials } from '../lib/accountingEngine';
import { PdfExportModal, type PdfPreset } from '../components/PdfExportModal';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const ReportsPage: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    externalDebts,
    monthlyDebts,
    dailyPurchases,
    otherIncomes,
    budgets,
    rollovers,
    transactions,
    auditReport,
    activeMonthKey,
    showToast,
  } = useApp();
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfPreset, setPdfPreset] = useState<PdfPreset>('full');

  const today = getTodayDateKey();
  const currentYear = activeMonthKey.slice(0, 4);

  const scopedTransactions = useMemo(() => {
    const nowMs = Date.now();
    return transactions.filter((t) => {
      if (storeFilter !== 'all' && t.storeId !== storeFilter) return false;
      if (period === 'daily') return t.date === today;
      if (period === 'weekly') {
        const diffDays = (nowMs - new Date(t.date).getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= -1 && diffDays <= 7;
      }
      if (period === 'monthly') return t.monthKey === activeMonthKey;
      return t.date.startsWith(currentYear);
    });
  }, [transactions, storeFilter, period, today, activeMonthKey, currentYear]);

  const metrics = useMemo(() => {
    const totalDebts = scopedTransactions
      .filter((t) => t.type === 'debt')
      .reduce((s, t) => s + t.amount, 0);
    const totalPaid = scopedTransactions
      .filter((t) => t.type === 'payment')
      .reduce((s, t) => s + t.amount, 0);
    const totalCash = scopedTransactions
      .filter((t) => t.type === 'cash_expense')
      .reduce((s, t) => s + t.amount, 0);

    const rolledRemaining = debts
      .filter((d) => (storeFilter === 'all' ? true : d.storeId === storeFilter))
      .filter((d) => d.originMonthKey < activeMonthKey && d.remainingAmount > 0)
      .reduce((s, d) => s + d.remainingAmount, 0);

    const newRemaining = debts
      .filter((d) => (storeFilter === 'all' ? true : d.storeId === storeFilter))
      .filter((d) => d.originMonthKey === activeMonthKey && d.remainingAmount > 0)
      .reduce((s, d) => s + d.remainingAmount, 0);

    const externalRemaining =
      storeFilter === 'all'
        ? externalDebts.reduce((s, d) => s + d.remainingAmount, 0)
        : 0;

    return { totalDebts, totalPaid, totalCash, rolledRemaining, newRemaining, externalRemaining };
  }, [scopedTransactions, debts, externalDebts, storeFilter, activeMonthKey]);

  // Month-over-month cash flow & obligations series computed strictly by central accounting engine
  // (No longer mixes new debt obligations with actual cash expenses!)
  const monthlySeries = useMemo(() => {
    const keys: string[] = [];
    let cursor = activeMonthKey;
    for (let i = 0; i < 6; i++) {
      keys.unshift(cursor);
      cursor = getPrevMonthKey(cursor);
    }
    return keys.map((mk) => {
      const b = budgets.find((x) => x.monthKey === mk);
      const m = computeMonthlyFinancials({
        activeMonthKey: mk,
        salary: b?.salary ?? profile?.monthlySalary ?? 0,
        savingsGoal: b?.savingsTarget ?? profile?.savingsGoal ?? 0,
        openingCashBalance: b?.openingCashBalance ?? 0,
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
      return {
        monthKey: mk,
        name: formatMonthArabic(mk).split(' ')[0],
        fullLabel: formatMonthArabic(mk),
        inflows: m.totalCashInflows,
        actualOutflows: m.totalCashOutflowsFromSalary,
        netCash: m.salaryNetCashFlow,
        newDebts: m.monthNewStoreDebts + m.monthMonthlyDebtObligations,
        'المصروف النقدي': Math.round(m.cashExpenses + m.monthDailyPurchasesTotal),
        'السداد الفعلي': Math.round(
          m.storePayments + m.monthlyDebtPayments + m.externalDebtPaymentsFromSalary
        ),
        'ديون جديدة': Math.round(m.monthNewStoreDebts),
      };
    });
  }, [
    activeMonthKey,
    budgets,
    profile?.monthlySalary,
    profile?.savingsGoal,
    stores,
    debts,
    transactions,
    dailyPurchases,
    externalDebts,
    monthlyDebts,
    otherIncomes,
    rollovers,
  ]);
  const barChartData = monthlySeries;

  const donutData = useMemo(() => {
    const storesSpend = metrics.totalDebts;
    const otherSpend = metrics.totalCash;
    const list = [
      { name: 'ديون المحلات', value: storesSpend, color: '#123D73' },
      { name: 'مصاريف نقدية', value: otherSpend, color: '#F59E0B' },
      { name: 'السداد', value: metrics.totalPaid, color: '#10B981' },
    ].filter((i) => i.value > 0);
    return list;
  }, [metrics]);

  const storeBreakdown = useMemo(() => {
    const list = stores.filter((s) => (storeFilter === 'all' ? true : s.id === storeFilter));
    return list
      .map((s) => {
        const sTx = scopedTransactions.filter((t) => t.storeId === s.id);
        return {
          name: s.name,
          icon: s.icon,
          totalDebts: s.totalDebts,
          totalPaid: s.totalPaid,
          periodDebts: sTx.filter((t) => t.type === 'debt').reduce((a, b) => a + b.amount, 0),
          periodPaid: sTx.filter((t) => t.type === 'payment').reduce((a, b) => a + b.amount, 0),
          remaining: s.remainingBalance,
          cap: s.debtCap,
        };
      })
      .sort((a, b) => b.totalDebts - a.totalDebts);
  }, [stores, scopedTransactions, storeFilter]);

  const handleExportExcel = async () => {
    try {
      const txRows = scopedTransactions.map((t) => ({
        المعرف: t.id,
        التاريخ: t.date,
        الوقت: t.time,
        المحل: t.storeName,
        النوع: t.type === 'debt' ? 'دين جديد' : t.type === 'payment' ? 'سداد' : 'مصروف نقدي',
        'المبلغ (دج)': t.amount,
        الوصف: t.description,
        الملاحظات: t.notes,
        'طريقة الإدخال': t.entryMethod === 'voice' ? 'صوتي' : 'يدوي',
      }));

      const debtRows = debts
        .filter((d) => (storeFilter === 'all' ? true : d.storeId === storeFilter))
        .map((d) => ({
          'رقم الدين': `#${String(d.debtNumber).padStart(3, '0')}`,
          المحل: d.storeName,
          'التاريخ الأصلي': d.originalDate,
          'مرحل من شهر سابق': d.isRolledOver ? 'نعم' : 'لا',
          'المبلغ الأصلي': d.originalAmount,
          المسدد: d.paidAmount,
          المتبقي: d.remainingAmount,
          الحالة: d.status === 'paid' ? 'مسدد' : d.status === 'partial' ? 'سداد جزئي' : 'غير مسدد',
        }));

      const extRows = externalDebts.map((d) => ({
        'اسم الشخص': d.personName,
        'اسم الدين': d.debtName,
        'تاريخ السداد': d.dueDate,
        المبلغ: d.amount,
        المسدد: d.paidAmount,
        الباقي: d.remainingAmount,
        الحالة: d.status === 'paid' ? 'مسدد' : d.status === 'partial' ? 'سداد جزئي' : 'غير مسدد',
      }));

      const saved = await downloadExcel(
        [
          {
            name: 'العمليات',
            rows: recordsToRows(txRows.length > 0 ? txRows : [{ رسالة: 'لا توجد عمليات في هذه الفترة' }]),
          },
          {
            name: 'بطاقات الديون',
            rows: recordsToRows(debtRows.length > 0 ? debtRows : [{ رسالة: 'لا توجد ديون مسجلة' }]),
          },
          {
            name: 'الديون الخارجية',
            rows: recordsToRows(extRows.length > 0 ? extRows : [{ رسالة: 'لا توجد ديون خارجية مسجلة' }]),
          },
        ],
        `mizaniyati-report-${today}.xlsx`
      );
      if (saved) showToast('تم تصدير تقرير Excel بنجاح.', 'success');
    } catch (err) {
      console.error(err);
      showToast('تعذّر تصدير ملف Excel.', 'error');
    }
  };

  const openPdfExport = (preset: PdfPreset) => {
    setPdfPreset(preset);
    setPdfModalOpen(true);
  };

  const periodLabels: Record<ReportPeriod, string> = {
    daily: 'يومي',
    weekly: 'أسبوعي',
    monthly: 'شهري',
    yearly: 'سنوي',
  };

  return (
    <div className="space-y-2.5">
      {/* Print-Only Formal Header */}
      <div className="print-only border-b-2 border-teal-800 pb-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-teal-900">تقرير تطبيق ميزانيتي</h1>
            <p className="text-sm text-slate-600">
              المستخدم: {profile?.fullName} · الفترة: {periodLabels[period]} · تاريخ الإصدار: {today}
            </p>
          </div>
          <div className="text-left text-xs text-slate-500">العملة: دينار جزائري (DZD)</div>
        </div>
      </div>

      {/* Period & Store Controls */}
      <div className="no-print flex flex-col md:flex-row gap-2 md:items-center justify-between">
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-200/70 dark:bg-[#0F1E33] rounded-lg w-full md:w-auto">
          {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-[12px] font-display font-medium transition whitespace-nowrap cursor-pointer ${
                period === p
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {periodLabels[p]}
            </button>
          ))}
        </div>

        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1E33] border border-slate-200 dark:border-slate-800 text-[12px] text-slate-900 dark:text-white"
        >
          <option value="all">تقرير عام (كل المحلات)</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.icon} {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Cards separating Rolled-Over, New, and External Debts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <div className="print-card bg-white dark:bg-[#0F1E33] rounded-lg p-2 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">إجمالي الديون ({periodLabels[period]})</div>
          <div className="font-display text-[12px] font-medium text-rose-600 num-tabular mt-0.5 truncate">{formatDZD(metrics.totalDebts)}</div>
        </div>
        <div className="print-card bg-white dark:bg-[#0F1E33] rounded-lg p-2 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">المبالغ المسددة</div>
          <div className="font-display text-[12px] font-medium text-emerald-600 num-tabular mt-0.5 truncate">{formatDZD(metrics.totalPaid)}</div>
        </div>
        <div className="print-card bg-white dark:bg-[#0F1E33] rounded-lg p-2 border border-slate-200/80 dark:border-slate-800/60 min-w-0">
          <div className="text-[11px] text-slate-500 truncate">المصاريف النقدية</div>
          <div className="font-display text-[12px] font-medium text-sky-600 num-tabular mt-0.5 truncate">{formatDZD(metrics.totalCash)}</div>
        </div>
        <div className="print-card bg-indigo-50/70 dark:bg-indigo-950/35 rounded-lg p-2 border border-indigo-100 dark:border-indigo-900/50 min-w-0">
          <div className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">ديون مرحلة</div>
          <div className="font-display text-[12px] font-medium text-indigo-700 dark:text-indigo-300 num-tabular mt-0.5 truncate">{formatDZD(metrics.rolledRemaining)}</div>
        </div>
        <div className="print-card bg-amber-50/70 dark:bg-amber-950/35 rounded-lg p-2 border border-amber-100 dark:border-amber-900/50 min-w-0">
          <div className="text-[11px] text-amber-800 dark:text-amber-300 truncate">ديون جديدة</div>
          <div className="font-display text-[12px] font-medium text-amber-700 dark:text-amber-300 num-tabular mt-0.5 truncate">{formatDZD(metrics.newRemaining)}</div>
        </div>
        <div className="print-card bg-blue-50/70 dark:bg-blue-950/35 rounded-lg p-2 border border-blue-100 dark:border-blue-900/50 min-w-0">
          <div className="text-[11px] text-blue-800 dark:text-blue-300 truncate">ديون خارجية</div>
          <div className="font-display text-[12px] font-medium text-[#0D2B54] dark:text-blue-300 num-tabular mt-0.5 truncate">{formatDZD(metrics.externalRemaining)}</div>
        </div>
      </div>

      {/* Charts Row matching Mockup screen 7 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        <div className="print-card lg:col-span-7 bg-white dark:bg-[#0F1E33] rounded-lg p-2 sm:p-3 border border-slate-200/80 dark:border-slate-800/60">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white mb-2">
            تطور المصاريف والديون الشهرية
          </h3>
          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.35} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={52} />
                <Tooltip formatter={(value) => formatDZD(Number(value))} />
                <Bar dataKey="المصروف النقدي" fill="#0891B2" radius={[6, 6, 0, 0]} />
                <Bar dataKey="السداد الفعلي" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="ديون جديدة" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="print-card lg:col-span-5 bg-white dark:bg-[#0F1E33] rounded-lg p-2 sm:p-3 border border-slate-200/80 dark:border-slate-800/60 flex flex-col">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white mb-2">
            توزيع المصاريف ({periodLabels[period]})
          </h3>
          {donutData.length > 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <div className="w-44 h-44" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {donutData.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatDZD(Number(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full space-y-2 text-xs sm:text-sm">
                {donutData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-bold num-tabular text-slate-900 dark:text-white">
                      {formatDZD(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-8">
              لا توجد عمليات كافية لعرض الرسم الدائري في هذه الفترة.
            </div>
          )}
        </div>
      </div>

      {/* Grand Total Per Store Table */}
      <div className="print-card mockup-card rounded-lg overflow-hidden">
        <div className="px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5 truncate">
            <FileSpreadsheet className="text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            <span className="truncate">المجموع الكلي لكل محل</span>
          </h3>
          <button
            type="button"
            onClick={handleExportExcel}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F8EE] hover:bg-[#D1F2DF] text-[#047857] dark:bg-emerald-950/60 dark:text-emerald-300 text-[12px] font-display font-medium whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet />
            Excel
          </button>
        </div>

        {storeBreakdown.length > 0 ? (
          <div className="m-table-wrap overflow-x-auto">
            <table className="m-grid-table w-full sm:min-w-[540px] border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                  <th className="py-2.5 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-center w-10">
                    #
                  </th>
                  <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-right whitespace-nowrap">
                    المحل
                  </th>
                  <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-center whitespace-nowrap">
                    المجموع الكلي
                  </th>
                  <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-center whitespace-nowrap">
                    السداد الكلي
                  </th>
                  <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-center whitespace-nowrap">
                    الباقي
                  </th>
                  <th className="py-2.5 px-3 border-b border-[#C5E4EC] dark:border-[#1F4A59] font-display font-medium text-center whitespace-nowrap">
                    السقف
                  </th>
                </tr>
              </thead>
              <tbody>
                {storeBreakdown.map((row, idx) => (
                  <tr
                    key={row.name}
                    className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35] hover:bg-[#E5F6F9] dark:hover:bg-[#133846] transition-colors"
                  >
                    <td className="max-sm:col-start-1 max-sm:col-span-1 max-sm:row-start-1 py-2.5 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular text-[#0B5A68] dark:text-[#98CAD2]">
                      {idx + 1}
                    </td>
                    <td className="max-sm:col-start-2 max-sm:col-span-11 max-sm:row-start-1 max-sm:text-start py-2.5 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-xs sm:text-sm font-display font-medium text-[#0B3B46] dark:text-white sm:whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="max-sm:col-start-1 max-sm:col-span-6 max-sm:row-start-2 m-subcell py-2.5 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-xs sm:text-sm text-center num-tabular font-medium text-[#0B3B46] dark:text-white sm:whitespace-nowrap">
                      <span className="m-cell-label">المجموع الكلي</span>
                      {formatDZD(row.totalDebts)}
                    </td>
                    <td className="max-sm:col-start-7 max-sm:col-span-6 max-sm:row-start-2 m-subcell py-2.5 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-xs sm:text-sm text-center num-tabular text-emerald-700 dark:text-emerald-400 sm:whitespace-nowrap">
                      <span className="m-cell-label">السداد الكلي</span>
                      {formatDZD(row.totalPaid)}
                    </td>
                    <td className="max-sm:col-start-1 max-sm:col-span-6 max-sm:row-start-3 m-subcell py-2.5 px-3 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-xs sm:text-sm text-center num-tabular text-rose-600 dark:text-rose-400 sm:whitespace-nowrap">
                      <span className="m-cell-label">الباقي</span>
                      {formatDZD(row.remaining)}
                    </td>
                    <td className="max-sm:col-start-7 max-sm:col-span-6 max-sm:row-start-3 m-subcell py-2.5 px-3 border-b border-[#D4EBF0] dark:border-[#1C414F] text-xs sm:text-sm text-center num-tabular text-[#4C7E8A] dark:text-[#8FBCC4] sm:whitespace-nowrap">
                      <span className="m-cell-label">السقف</span>
                      {formatDZD(row.cap)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#E3F6EA] dark:bg-[#0F3328] font-medium text-[#0B3B46] dark:text-[#D1FAE5]">
                  <td
                    colSpan={2}
                    className="max-sm:col-start-1 max-sm:col-span-12 max-sm:row-start-1 max-sm:text-center py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-xs sm:text-sm font-display text-right"
                  >
                    المجموع الكلي لجميع المحلات ({storeBreakdown.length})
                  </td>
                  <td className="max-sm:col-start-1 max-sm:col-span-6 max-sm:row-start-2 m-total-subcell py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-xs sm:text-sm text-center num-tabular sm:whitespace-nowrap">
                    <span className="m-cell-label">المجموع الكلي</span>
                    {formatDZD(storeBreakdown.reduce((s, r) => s + r.totalDebts, 0))}
                  </td>
                  <td className="max-sm:col-start-7 max-sm:col-span-6 max-sm:row-start-2 m-total-subcell py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-xs sm:text-sm text-center num-tabular text-emerald-700 dark:text-emerald-300 sm:whitespace-nowrap">
                    <span className="m-cell-label">السداد الكلي</span>
                    {formatDZD(storeBreakdown.reduce((s, r) => s + r.totalPaid, 0))}
                  </td>
                  <td className="max-sm:col-start-1 max-sm:col-span-6 max-sm:row-start-3 m-total-subcell py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-xs sm:text-sm text-center num-tabular text-rose-700 dark:text-rose-300 sm:whitespace-nowrap">
                    <span className="m-cell-label">الباقي</span>
                    {formatDZD(storeBreakdown.reduce((s, r) => s + r.remaining, 0))}
                  </td>
                  <td className="max-sm:col-start-7 max-sm:col-span-6 max-sm:row-start-3 m-total-subcell py-2.5 px-3 border-t border-[#A6DEC0] dark:border-[#215C44] text-xs sm:text-sm text-center num-tabular sm:whitespace-nowrap">
                    <span className="m-cell-label">السقف</span>
                    {formatDZD(storeBreakdown.reduce((s, r) => s + r.cap, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[#4C7E8A] dark:text-[#8FBCC4] text-center py-8">
            لا توجد محلات لعرضها.
          </p>
        )}
      </div>

      {/* Month-over-Month Cash Flow & Obligations Comparison */}
      <div className="print-card mockup-card rounded-lg overflow-hidden">
        <div className="px-2.5 sm:px-3 py-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white">
            مقارنة الوضع المالي والتدفق النقدي بين الأشهر (آخر 6 أشهر)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px] sm:text-xs">
            <thead>
              <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                <th className="py-2 px-2.5 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-start font-medium">الشهر</th>
                <th className="py-2 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-medium">الدخل الفعلي</th>
                <th className="py-2 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-medium">المدفوع فعلياً</th>
                <th className="py-2 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-medium">الفائض / العجز</th>
                <th className="py-2 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] text-center font-medium">الالتزامات الجديدة</th>
              </tr>
            </thead>
            <tbody>
              {monthlySeries.map((row) => (
                <tr key={row.monthKey} className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35]">
                  <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] font-medium text-[#0B3B46] dark:text-white whitespace-nowrap">
                    {row.fullLabel}
                  </td>
                  <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular whitespace-nowrap">
                    {formatDZD(row.inflows)}
                  </td>
                  <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular text-sky-700 dark:text-sky-300 whitespace-nowrap">
                    {formatDZD(row.actualOutflows)}
                  </td>
                  <td
                    className={`py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular font-bold whitespace-nowrap ${
                      row.netCash >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatDZD(row.netCash)}
                  </td>
                  <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center num-tabular text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    {formatDZD(row.newDebts)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Automated Accounting Audit & Integrity Panel */}
      <div className="print-card bg-white dark:bg-[#0F1E33] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/60 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-[13px] font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB]" />
            فحص الرقابة المحاسبية والمطابقة التلقائية
          </h3>
          {auditReport.healthy && auditReport.warningsCount === 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              جميع الأرصدة متطابقة
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5" />
              أخطاء: {auditReport.errorsCount} · تنبيهات: {auditReport.warningsCount}
            </span>
          )}
        </div>
        {auditReport.issues.length > 0 ? (
          <ul className="space-y-1 text-[11.5px]">
            {auditReport.issues.slice(0, 12).map((issue) => (
              <li
                key={issue.id}
                className={`px-2.5 py-1.5 rounded-md ${
                  issue.severity === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300'
                    : 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
                }`}
              >
                {issue.message}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
            تم التحقق من تطابق أرصدة المحلات، عدم تكرار السدادات، عدم تجاوز المبالغ المتبقية، وسلامة البيانات المالية.
          </p>
        )}
      </div>

      {/* Export Buttons */}
      <div className="no-print grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleExportExcel}
          className="py-2 px-2.5 rounded-lg bg-[#107C41] hover:bg-[#0E6A37] text-white font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <FileSpreadsheet />
          <span className="truncate">Excel</span>
        </button>
        <button
          type="button"
          onClick={() => openPdfExport('full')}
          className="py-2 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <FileText />
          <span className="truncate">PDF شامل</span>
        </button>
        <button
          type="button"
          onClick={() => openPdfExport('debts')}
          className="py-2 px-2.5 rounded-lg bg-[#0D2B54] hover:bg-[#123D73] text-white font-display font-medium text-[12px] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Printer />
          <span className="truncate">طباعة الديون</span>
        </button>
      </div>

      <PdfExportModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        defaultPreset={pdfPreset}
        defaultPeriod={period}
        defaultStoreFilter={storeFilter}
      />
    </div>
  );
};
