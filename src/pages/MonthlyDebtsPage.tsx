import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { PdfExportModal } from '../components/PdfExportModal';
import {
  formatDZD,
  formatMonthArabic,
  getNextMonthKey,
  getPrevMonthKey,
  getTodayDateKey,
} from '../lib/calculations';
import {
  createMonthlyDebtLocal,
  deleteMonthlyDebtLocal,
  recordMonthlyDebtPaymentLocal,
} from '../lib/localDb';
import type { MonthlyDebt } from '../types/finance';
import { tr } from '../i18n';

type MonthDebtFilter = 'all' | 'open' | 'paid';

function formatSlashDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const MonthlyDebtsPage: React.FC = () => {
  const { profile, budgets, monthlyDebts, activeMonthKey, showToast, dir } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(activeMonthKey);
  const [filter, setFilter] = useState<MonthDebtFilter>('all');
  const [pdfOpen, setPdfOpen] = useState(false);

  // Inline add row state
  const [addingRow, setAddingRow] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newDate, setNewDate] = useState(getTodayDateKey());
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Delete confirm state
  const [confirmId, setConfirmId] = useState<string | null>(null);

  // Payment modal state
  const [payingDebt, setPayingDebt] = useState<MonthlyDebt | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateKey());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (addingRow) {
      setTimeout(() => nameInputRef.current?.focus(), 30);
    }
  }, [addingRow]);

  const monthSalary = useMemo(() => {
    const budget = budgets.find((b) => b.monthKey === selectedMonth);
    return budget ? budget.salary : profile?.monthlySalary ?? 0;
  }, [budgets, selectedMonth, profile?.monthlySalary]);

  const monthDebts = useMemo(
    () =>
      monthlyDebts
        .filter((d) => (d.monthKey || d.paymentDate.slice(0, 7)) === selectedMonth)
        .sort((a, b) => (a.paymentDate || '').localeCompare(b.paymentDate || '')),
    [monthlyDebts, selectedMonth]
  );

  const filteredRows = useMemo(() => {
    if (filter === 'open') return monthDebts.filter((d) => d.remainingAmount > 0.01);
    if (filter === 'paid') return monthDebts.filter((d) => d.remainingAmount <= 0.01);
    return monthDebts;
  }, [monthDebts, filter]);

  const counts = useMemo(
    () => ({
      all: monthDebts.length,
      open: monthDebts.filter((d) => d.remainingAmount > 0.01).length,
      paid: monthDebts.filter((d) => d.remainingAmount <= 0.01).length,
    }),
    [monthDebts]
  );

  const totals = useMemo(() => {
    const allAmount = monthDebts.reduce((s, d) => s + d.amount, 0);
    const totalAmount = filteredRows.reduce((s, d) => s + d.amount, 0);
    const totalPaid = filteredRows.reduce((s, d) => s + d.paidAmount, 0);
    const totalRemaining = filteredRows.reduce((s, d) => s + d.remainingAmount, 0);
    const salaryRemaining = monthSalary - allAmount;
    return { allAmount, totalAmount, totalPaid, totalRemaining, salaryRemaining };
  }, [monthDebts, filteredRows, monthSalary]);

  const handleStartAdd = () => {
    setConfirmId(null);
    setNewName('');
    setNewNotes('');
    setNewAmount('');
    const today = getTodayDateKey();
    setNewDate(today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`);
    setAddingRow(true);
  };

  const handleSaveNew = () => {
    try {
      createMonthlyDebtLocal({
        name: newName,
        amount: Number(newAmount),
        paymentDate: newDate,
        monthKey: selectedMonth,
        notes: newNotes,
      });
      setAddingRow(false);
      setNewName('');
      setNewNotes('');
      setNewAmount('');
      showToast(tr('تمت إضافة الدين الشهري بنجاح.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr('تعذّر إضافة الدين الشهري.'), 'error');
    }
  };

  const handleDelete = (id: string) => {
    deleteMonthlyDebtLocal(id);
    setConfirmId(null);
    showToast(tr('تم حذف الدين الشهري.'), 'success');
  };

  const handleOpenPay = (debt: MonthlyDebt) => {
    if (debt.remainingAmount <= 0.01) return;
    setPayingDebt(debt);
    setPayAmount(String(Math.round(debt.remainingAmount)));
    setPayDate(getTodayDateKey());
  };

  const handleConfirmPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    setSubmitting(true);
    try {
      recordMonthlyDebtPaymentLocal(payingDebt.id, Number(payAmount), payDate);
      setPayingDebt(null);
      setPayAmount('');
      showToast(tr('تم تسجيل السداد وتحديث المتبقي بنجاح.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr('تعذّر تسجيل السداد.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-2">
      {/* Month Selector & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="inline-flex items-center justify-between sm:justify-start gap-2 bg-white/90 dark:bg-[#0B232C] border border-[#C5E4EC] dark:border-[#1F4A59] rounded-lg px-2 py-1 shadow-xs">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => getPrevMonthKey(m))}
            className="p-1.5 rounded-xl hover:bg-[#EBF6FA] dark:hover:bg-[#143744] text-[#0B5A68] dark:text-[#86E0E5] cursor-pointer"
            aria-label={tr('الشهر السابق')}
          >
            {dir === 'rtl' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <span className="inline-flex items-center gap-1.5 px-2 font-display font-extrabold text-sm text-[#0B3B46] dark:text-white whitespace-nowrap min-w-[130px] justify-center">
            <Calendar className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB]" />
            {formatMonthArabic(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => getNextMonthKey(m))}
            className="p-1.5 rounded-xl hover:bg-[#EBF6FA] dark:hover:bg-[#143744] text-[#0B5A68] dark:text-[#86E0E5] cursor-pointer"
            aria-label={tr('الشهر التالي')}
          >
            {dir === 'rtl' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleStartAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-active hover:opacity-95 text-white text-xs font-display font-bold whitespace-nowrap cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{tr('إضافة دين شهري')}</span>
          </button>
          <button
            type="button"
            onClick={() => setPdfOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-display font-bold whitespace-nowrap cursor-pointer shadow-xs"
          >
            <FileText className="w-4 h-4" />
            <span>{tr('تصدير PDF / طباعة')}</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 p-1 bg-white/75 dark:bg-[#0B232C] border border-[#D4EBF0] dark:border-[#1C414F] rounded-2xl w-fit">
          {(
            [
              { id: 'all', label: `${tr('الكل')} (${counts.all})` },
              { id: 'open', label: `${tr('متبقية')} (${counts.open})` },
              { id: 'paid', label: `${tr('مسددة')} (${counts.paid})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-display font-bold transition whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-teal-active text-white shadow-xs'
                  : 'text-[#0B4D59] dark:text-[#CBEBF0] hover:bg-[#EBF6FA] dark:hover:bg-[#143744]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2]">
          {tr('قسم مستقل للديون التي تُسدّد من الراتب الشهري')}
        </span>
      </div>

      {/* Salary & Monthly Debts Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="mockup-card rounded-lg p-2 flex flex-col sm:flex-row items-center gap-1 sm:gap-2 text-center sm:text-right min-w-0">
          <Banknote className="text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
          <div className="min-w-0 w-full">
            <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate">
              {tr('الراتب الشهري')}
            </div>
            <div className="font-display text-[12px] font-medium text-[#0B3B46] dark:text-white num-tabular truncate">
              {formatDZD(monthSalary)}
            </div>
          </div>
        </div>

        <div className="mockup-card rounded-lg p-2 flex flex-col sm:flex-row items-center gap-1 sm:gap-2 text-center sm:text-start min-w-0">
          <Wallet className="text-indigo-600 dark:text-indigo-300 shrink-0" />
          <div className="min-w-0 w-full">
            <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate">
              {tr('مجموع ديون الشهر')}
            </div>
            <div className="font-display text-[12px] font-medium text-[#0B3B46] dark:text-white num-tabular truncate">
              {formatDZD(totals.totalAmount)}
            </div>
          </div>
        </div>

        <div className="mockup-card rounded-lg p-2 flex flex-col sm:flex-row items-center gap-1 sm:gap-2 text-center sm:text-start min-w-0">
          <CheckCircle2 className="text-emerald-700 dark:text-emerald-300 shrink-0" />
          <div className="min-w-0 w-full">
            <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate">
              {tr('المسدد')}
            </div>
            <div className="font-display text-[12px] font-medium text-emerald-700 dark:text-emerald-300 num-tabular truncate">
              {formatDZD(totals.totalPaid)}
            </div>
          </div>
        </div>

        <div className="mockup-card rounded-lg p-2 flex flex-col sm:flex-row items-center gap-1 sm:gap-2 text-center sm:text-start min-w-0">
          <CreditCard
            className={`shrink-0 ${
              totals.salaryRemaining >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-600 dark:text-rose-300'
            }`}
          />
          <div className="min-w-0 w-full">
            <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate">
              {tr('المتبقي من الراتب')}
            </div>
            <div
              className={`font-display text-[12px] font-medium num-tabular truncate ${
                totals.salaryRemaining >= 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-600 dark:text-rose-300'
              }`}
            >
              {formatDZD(totals.salaryRemaining)}
            </div>
          </div>
        </div>
      </div>

      {/* Independent Monthly Debts Table */}
      <div className="mockup-card rounded-lg overflow-hidden">
        <div className="px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5 truncate">
            <Wallet className="text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            <span className="truncate">
              {tr('ديون شهر {0}', formatMonthArabic(selectedMonth))}
            </span>
          </h2>
          <span className="text-[11px] font-normal text-[#4C7E8A] dark:text-[#98CAD2] shrink-0 whitespace-nowrap num-tabular">
            {tr('{0} دين', filteredRows.length)}
          </span>
        </div>

        <div className="m-table-wrap overflow-x-auto">
          <table className="m-debt-table w-full sm:min-w-[600px] border-collapse text-xs sm:text-sm">
            <colgroup>
              <col className="w-[24%] sm:w-[26%]" />
              <col className="w-[16%] sm:w-[16%]" />
              <col className="w-[20%] sm:w-[18%]" />
              <col className="w-[16%] sm:w-[16%]" />
              <col className="w-[16%] sm:w-[16%]" />
              <col className="w-[8%] sm:w-[8%]" />
            </colgroup>
            <thead>
              <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('الاسم')}
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('المبلغ')}
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('تاريخ السداد')}
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('السداد')}
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('الباقي')}
                </th>
                <th className="py-2.5 px-2.5 border-b border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                  {tr('حذف')}
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredRows.length > 0 ? (
                filteredRows.map((row) => {
                  const isPaid = row.remainingAmount <= 0.01;
                  const isConfirming = confirmId === row.id;

                  return (
                    <tr
                      key={row.id}
                      className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35] hover:bg-[#E5F6F9] dark:hover:bg-[#133846] transition-colors"
                    >
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-start sm:text-center font-display text-xs sm:text-sm font-bold text-[#0B3B46] dark:text-white">
                        <div>{row.name}</div>
                        {row.notes && (
                          <div className="m-debt-sub text-[10px] sm:text-[11px] font-normal text-[#4C7E8A] dark:text-[#98CAD2] leading-tight mt-0.5">
                            {row.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white num-tabular sm:whitespace-nowrap">
                        {formatDZD(row.amount)}
                      </td>
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap font-display text-xs sm:text-sm font-normal text-slate-700 dark:text-slate-200 num-tabular">
                        <span dir="ltr" className="m-debt-date">
                          {formatSlashDate(row.paymentDate)}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isPaid ? (
                          <span className="m-table-pill inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px]">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                            {formatDZD(row.paidAmount)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPay(row)}
                            title={tr('اضغط لتسجيل دفعة سداد')}
                            className={`m-table-pill inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px] cursor-pointer transition hover:brightness-95 ${
                              row.paidAmount > 0
                                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800'
                                : 'bg-sky-50 dark:bg-sky-950/70 text-[#0B5A68] dark:text-sky-200 border border-sky-200 dark:border-sky-800'
                            }`}
                          >
                            {formatDZD(row.paidAmount)}
                          </button>
                        )}
                      </td>
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display text-xs sm:text-sm font-bold num-tabular sm:whitespace-nowrap">
                        <span
                          className={
                            isPaid
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-600 dark:text-rose-300'
                          }
                        >
                          {formatDZD(row.remainingAmount)}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 w-full">
                            <button
                              type="button"
                              onClick={() => handleDelete(row.id)}
                              className="m-table-confirm-btn px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] sm:text-xs font-display font-bold cursor-pointer"
                            >
                              {tr('تأكيد')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="m-table-confirm-btn px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] sm:text-xs font-display font-bold cursor-pointer"
                            >
                              {tr('إلغاء')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmId(row.id)}
                            className="m-table-btn inline-flex items-center justify-center w-8 h-7 sm:w-9 sm:h-8 rounded bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white dark:bg-rose-950/50 dark:hover:bg-rose-600 dark:text-rose-300 transition cursor-pointer"
                            aria-label={tr('حذف')}
                            title={tr('حذف')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                !addingRow && (
                  <tr className="bg-white/80 dark:bg-[#0B232C]">
                    <td
                      colSpan={6}
                      className="py-10 px-4 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center text-xs sm:text-sm font-display font-normal text-slate-400 dark:text-slate-500"
                    >
                      {tr('لا توجد ديون مسددة من الراتب مسجلة في شهر {0}.', formatMonthArabic(selectedMonth))}
                    </td>
                  </tr>
                )
              )}

              {/* Inline Add Row (full-width colSpan container so inputs stay comfortable on mobile & desktop) */}
              {addingRow && (
                <tr className="bg-[#EAF8FA] dark:bg-[#0F313D]">
                  <td colSpan={6} className="p-2 border-b border-[#D4EBF0] dark:border-[#1C414F]">
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <div className="col-span-12 sm:col-span-4 space-y-1">
                        <input
                          ref={nameInputRef}
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNew();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('مثال: كراء / كهرباء / قرض')}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490] text-xs font-bold text-slate-900 dark:text-white text-center"
                        />
                        <input
                          type="text"
                          value={newNotes}
                          onChange={(e) => setNewNotes(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNew();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('ملاحظة (اختياري)')}
                          className="w-full px-2.5 py-1 rounded-lg bg-white/85 dark:bg-[#0A1626] border border-[#0E8490]/40 text-[11px] text-slate-700 dark:text-slate-200 text-center"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          inputMode="decimal"
                          value={newAmount}
                          onChange={(e) => setNewAmount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNew();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('المبلغ')}
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490] text-xs font-extrabold text-slate-900 dark:text-white text-center num-tabular"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <input
                          type="date"
                          value={newDate}
                          onChange={(e) => setNewDate(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNew();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490]/70 text-xs font-bold text-slate-900 dark:text-white text-center"
                        />
                      </div>
                      <div className="col-span-12 sm:col-span-2 flex items-center justify-end sm:justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveNew}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 sm:w-8 sm:h-8 sm:p-0 rounded-lg bg-[#0E8490] hover:bg-[#0B6F7A] text-white text-xs font-display font-bold cursor-pointer"
                          aria-label={tr('حفظ')}
                          title={tr('حفظ')}
                        >
                          <Check className="w-4 h-4" />
                          <span className="sm:hidden">{tr('حفظ')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingRow(false)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 sm:w-8 sm:h-8 sm:p-0 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-display font-bold cursor-pointer"
                          aria-label={tr('إلغاء')}
                          title={tr('إلغاء')}
                        >
                          <X className="w-4 h-4" />
                          <span className="sm:hidden">{tr('إلغاء')}</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="bg-[#E3F6EA] dark:bg-[#0F3328] font-bold text-[#0B3B46] dark:text-[#D1FAE5]">
                <td className="py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-start sm:text-center font-display text-xs sm:text-sm sm:whitespace-nowrap">
                  {tr('الإجمالي ({0})', filteredRows.length)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalAmount)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center text-xs text-slate-500 dark:text-slate-400">
                  —
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-[#0B5A68] dark:text-sky-300 num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalPaid)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-[#065F46] dark:text-emerald-300 num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalRemaining)}
                </td>
                <td className="py-2.5 px-1 border-t border-[#A6DEC0] dark:border-[#215C44] text-center text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  DZD
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Bottom Quick Add Button */}
        <div className="p-2 bg-white/80 dark:bg-[#0B232C] border-t border-[#DCEFF3] dark:border-[#1B4250]">
          <button
            type="button"
            onClick={handleStartAdd}
            className="w-full py-2 rounded-lg bg-teal-active hover:opacity-95 active:scale-[0.99] text-white font-display text-[12px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr('إضافة دين شهري جديد')}
          </button>
        </div>
      </div>

      {/* Payment Modal */}
      {payingDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleConfirmPay}
            className="w-full max-w-sm bg-white dark:bg-[#0F1E33] rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                {tr('تسجيل سداد')} — {payingDebt.name}
              </h3>
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={tr('إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-[#EBF6FA] dark:bg-slate-800 text-xs flex items-center justify-between gap-2">
              <span className="font-bold text-[#0B4D59] dark:text-sky-200 truncate">
                {payingDebt.notes || tr('دين من الراتب الشهري')}
              </span>
              <span className="font-extrabold text-[#0B3B46] dark:text-white num-tabular whitespace-nowrap">
                {tr('المتبقي: {0}', formatDZD(payingDebt.remainingAmount))}
              </span>
            </div>
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {tr('مبلغ السداد (دج)')}
              </label>
              <input
                type="number"
                required
                min="1"
                max={payingDebt.remainingAmount}
                step="any"
                autoFocus
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-base font-extrabold text-slate-900 dark:text-white text-center num-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {tr('تاريخ السداد')}
              </label>
              <input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white text-center"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-teal-active hover:opacity-95 text-white font-display font-bold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? tr('جاري الحفظ...') : tr('تأكيد السداد')}
              </button>
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
              >
                {tr('إلغاء')}
              </button>
            </div>
          </form>
        </div>
      )}

      <PdfExportModal
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        defaultPreset="debts"
        defaultPeriod="monthly"
      />
    </div>
  );
};
