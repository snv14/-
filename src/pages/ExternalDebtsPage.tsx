import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeDollarSign,
  Calculator,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Handshake,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { PdfExportModal } from '../components/PdfExportModal';
import { formatDZD, getTodayDateKey } from '../lib/calculations';
import {
  createExternalDebtLocal,
  deleteExternalDebtLocal,
  recordExternalDebtPaymentLocal,
} from '../lib/localDb';
import type { ExternalDebt } from '../types/finance';
import { tr } from '../i18n';

function formatSlashDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const ExternalDebtsPage: React.FC = () => {
  const { externalDebts, showToast } = useApp();

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [payingDebt, setPayingDebt] = useState<ExternalDebt | null>(null);
  const [paymentInput, setPaymentInput] = useState('');
  const [pdfOpen, setPdfOpen] = useState(false);

  // Inline add-row state
  const [addingRow, setAddingRow] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [newDebtName, setNewDebtName] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newDueDate, setNewDueDate] = useState(getTodayDateKey());
  const personInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (addingRow) {
      setTimeout(() => personInputRef.current?.focus(), 30);
    }
  }, [addingRow]);

  const totals = useMemo(() => {
    const totalDebts = externalDebts.reduce((sum, d) => sum + d.amount, 0);
    const totalPaid = externalDebts.reduce((sum, d) => sum + d.paidAmount, 0);
    const totalRemaining = externalDebts.reduce((sum, d) => sum + d.remainingAmount, 0);
    return { totalDebts, totalPaid, totalRemaining };
  }, [externalDebts]);

  const handleStartAddRow = () => {
    setConfirmId(null);
    setNewPersonName('');
    setNewDebtName('');
    setNewAmount('');
    setNewDueDate(getTodayDateKey());
    setAddingRow(true);
  };

  const handleSaveNewRow = () => {
    try {
      createExternalDebtLocal({
        personName: newPersonName,
        debtName: newDebtName,
        amount: Number(newAmount),
        dueDate: newDueDate,
      });
      setAddingRow(false);
      setNewPersonName('');
      setNewDebtName('');
      setNewAmount('');
      showToast(tr('تمت إضافة الدين الخارجي بنجاح.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr('تعذّر إضافة الدين.'), 'error');
    }
  };

  const handleDelete = (id: string) => {
    deleteExternalDebtLocal(id);
    setConfirmId(null);
    showToast(tr('تم حذف الدين الخارجي.'), 'success');
  };

  const handleOpenPayment = (debt: ExternalDebt) => {
    setPayingDebt(debt);
    setPaymentInput(String(debt.remainingAmount));
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt) return;
    try {
      recordExternalDebtPaymentLocal(payingDebt.id, Number(paymentInput));
      setPayingDebt(null);
      setPaymentInput('');
      showToast(tr('تم تسجيل السداد وتحديث المتبقي بنجاح.'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr('تعذّر تسجيل السداد.'), 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-2">
      <div className="no-print flex justify-end">
        <button
          type="button"
          onClick={() => setPdfOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-display font-medium whitespace-nowrap cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{tr('تصدير PDF / طباعة')}</span>
        </button>
      </div>

      <div className="mockup-card rounded-lg overflow-hidden">
        {/* Clean Card Header */}
        <div className="px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5 truncate">
            <Handshake className="w-3.5 h-3.5 text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            <span className="truncate">{tr('سجل الديون الخارجية')}</span>
          </h2>
          <span className="text-[11px] font-normal text-[#4C7E8A] dark:text-[#98CAD2] shrink-0 whitespace-nowrap num-tabular">
            {tr('{0} دين', externalDebts.length)}
          </span>
        </div>

        {/* Clean Table */}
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
              {externalDebts.length > 0 ? (
                externalDebts.map((debt) => {
                  const isPaid = debt.status === 'paid' || debt.remainingAmount <= 0.01;
                  const isPartial = !isPaid && debt.paidAmount > 0;
                  const isConfirming = confirmId === debt.id;
                  const showSubtitle =
                    Boolean(debt.debtName?.trim()) && debt.debtName.trim() !== 'دين خارجي';

                  return (
                    <tr
                      key={debt.id}
                      className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35] hover:bg-[#E5F6F9] dark:hover:bg-[#133846] transition-colors"
                    >
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-start sm:text-center font-display text-xs sm:text-sm font-bold text-[#0B3B46] dark:text-white">
                        <div>{debt.personName}</div>
                        {showSubtitle && (
                          <div className="m-debt-sub text-[10px] sm:text-[11px] font-normal text-[#4C7E8A] dark:text-[#98CAD2] leading-tight mt-0.5">
                            {debt.debtName}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white num-tabular sm:whitespace-nowrap">
                        {formatDZD(debt.amount)}
                      </td>
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap font-display text-xs sm:text-sm font-normal text-slate-700 dark:text-slate-200 num-tabular">
                        <span dir="ltr" className="m-debt-date">
                          {formatSlashDate(debt.dueDate)}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isPaid ? (
                          <span className="m-table-pill inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline" />
                            {formatDZD(debt.paidAmount)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPayment(debt)}
                            title={tr('اضغط لتسجيل دفعة سداد')}
                            className={`m-table-pill inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px] transition hover:brightness-95 cursor-pointer ${
                              isPartial
                                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800'
                                : 'bg-sky-50 dark:bg-sky-950/70 text-[#0B5A68] dark:text-sky-200 border border-sky-200 dark:border-sky-800'
                            }`}
                          >
                            {formatDZD(debt.paidAmount)}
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
                          {formatDZD(debt.remainingAmount)}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 w-full">
                            <button
                              type="button"
                              onClick={() => handleDelete(debt.id)}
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
                            onClick={() => setConfirmId(debt.id)}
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
                      {tr('لا توجد ديون خارجية مسجلة حالياً.')}
                    </td>
                  </tr>
                )
              )}

              {/* Inline New Row (full-width colSpan container so inputs stay comfortable on mobile & desktop) */}
              {addingRow && (
                <tr className="bg-[#EAF8FA] dark:bg-[#0F313D]">
                  <td colSpan={6} className="p-2 border-b border-[#D4EBF0] dark:border-[#1C414F]">
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <div className="col-span-12 sm:col-span-4 space-y-1">
                        <input
                          ref={personInputRef}
                          type="text"
                          value={newPersonName}
                          onChange={(e) => setNewPersonName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNewRow();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('الاسم')}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490] text-xs font-bold text-slate-900 dark:text-white text-center"
                        />
                        <input
                          type="text"
                          value={newDebtName}
                          onChange={(e) => setNewDebtName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNewRow();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('وصف (اختياري)')}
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
                            if (e.key === 'Enter') handleSaveNewRow();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          placeholder={tr('المبلغ')}
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490] text-xs font-extrabold text-slate-900 dark:text-white text-center num-tabular"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <input
                          type="date"
                          value={newDueDate}
                          onChange={(e) => setNewDueDate(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNewRow();
                            if (e.key === 'Escape') setAddingRow(false);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1626] border border-[#0E8490]/70 text-xs font-bold text-slate-900 dark:text-white text-center"
                        />
                      </div>
                      <div className="col-span-12 sm:col-span-2 flex items-center justify-end sm:justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveNewRow}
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
                  {tr('الإجمالي ({0})', externalDebts.length)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalDebts)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center text-xs text-slate-500 dark:text-slate-400">
                  —
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-[#0B5A68] dark:text-sky-300 num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalPaid)}
                </td>
                <td className="py-2.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-xs sm:text-sm text-[#065F46] dark:text-[#6EE7B7] num-tabular sm:whitespace-nowrap">
                  {formatDZD(totals.totalRemaining)}
                </td>
                <td className="py-2.5 px-1 border-t border-[#A6DEC0] dark:border-[#215C44] text-center text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  DZD
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 3 Summary Cards */}
        <div className="p-2 bg-[#F8FAFC] dark:bg-[#0B1726] border-t border-[#CBD5E1] dark:border-[#26364C] grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#0D2B54] text-white p-2 text-center">
            <div className="font-display text-[11px] font-medium text-slate-200 flex items-center justify-center gap-1 truncate">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('الديون')}</span>
            </div>
            <div className="font-display text-[12px] font-medium num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalDebts)}
            </div>
          </div>

          <div className="rounded-lg bg-white dark:bg-[#0F1E33] border border-[#CBD5E1] dark:border-[#2A3B52] p-2 text-center">
            <div className="font-display text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1 truncate">
              <CreditCard className="w-3.5 h-3.5 text-[#107C41] dark:text-emerald-300 shrink-0" />
              <span className="truncate">{tr('المسدد')}</span>
            </div>
            <div className="font-display text-[12px] font-medium text-emerald-700 dark:text-emerald-300 num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalPaid)}
            </div>
          </div>

          <div className="rounded-lg bg-white dark:bg-[#0F1E33] border border-[#CBD5E1] dark:border-[#2A3B52] p-2 text-center">
            <div className="font-display text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1 truncate">
              <Calculator className="w-3.5 h-3.5 text-[#0D2B54] dark:text-sky-300 shrink-0" />
              <span className="truncate">{tr('المتبقي')}</span>
            </div>
            <div className="font-display text-[12px] font-medium text-[#0D2B54] dark:text-white num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalRemaining)}
            </div>
          </div>
        </div>

        {/* Bottom Full-Width Button */}
        <div className="p-2 bg-white/80 dark:bg-[#0B232C] border-t border-[#DCEFF3] dark:border-[#1B4250]">
          <button
            type="button"
            onClick={handleStartAddRow}
            className="w-full py-2 rounded-lg bg-teal-active hover:opacity-95 active:scale-[0.99] text-white font-display text-[12px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr('إضافة دين جديد')}
          </button>
        </div>
      </div>

      {/* Partial / Full Payment Modal */}
      {payingDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-sm bg-white dark:bg-[#0F1E33] rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {tr('تسجيل سداد')} — {payingDebt.personName}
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
            <div className="p-3 rounded-2xl bg-[#E5EFFD] dark:bg-slate-800 text-sm flex items-center justify-between">
              <span className="font-semibold text-[#0D2B54] dark:text-sky-200">{payingDebt.debtName}</span>
              <span className="font-extrabold text-[#062C6B] dark:text-white num-tabular">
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
                value={paymentInput}
                onChange={(e) => setPaymentInput(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-base font-extrabold text-slate-900 dark:text-white text-center num-tabular"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white font-display font-bold text-sm cursor-pointer"
              >
                {tr('تأكيد السداد')}
              </button>
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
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
        defaultPreset="external"
        defaultPeriod="all"
      />
    </div>
  );
};
