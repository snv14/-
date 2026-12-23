import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Info,
  Plus,
  Scale,
  ShoppingCart,
  Store,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { PdfExportModal } from '../components/PdfExportModal';
import { formatDZD, getTodayDateKey, makeSafeId } from '../lib/calculations';
import {
  deleteDebtLocal,
  deleteExternalDebtLocal,
  recordDebtPaymentLocal,
  recordExternalDebtPaymentLocal,
} from '../lib/localDb';
import type { DebtCard, ExternalDebt } from '../types/finance';
import { tr } from '../i18n';

type SourceFilter = 'all' | 'store' | 'external';

interface PaymentRow {
  id: string;
  source: 'store' | 'external';
  date: string;
  title: string;
  subtitle: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  storeDebt?: DebtCard;
  externalDebt?: ExternalDebt;
}

function formatSlashDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const PaymentsPage: React.FC = () => {
  const { profile, stores, debts, externalDebts, dailyPurchases, navigate, showToast, dir } = useApp();

  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);

  // Payment modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedRowKey, setSelectedRowKey] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateKey());
  const [payNotes, setPayNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Combine store debts + external debts automatically into unified rows
  const allRows = useMemo<PaymentRow[]>(() => {
    const storeRows: PaymentRow[] = debts.map((d) => ({
      id: `store:${d.id}`,
      source: 'store',
      date: d.originalDate,
      title: d.description || d.storeName,
      subtitle: d.storeName,
      amount: d.originalAmount,
      paidAmount: d.paidAmount,
      remainingAmount: d.remainingAmount,
      storeDebt: d,
    }));

    const extRows: PaymentRow[] = externalDebts.map((d) => ({
      id: `ext:${d.id}`,
      source: 'external',
      date: d.dueDate,
      title: d.debtName || d.personName,
      subtitle: `${d.personName} (خارجي)`,
      amount: d.amount,
      paidAmount: d.paidAmount,
      remainingAmount: d.remainingAmount,
      externalDebt: d,
    }));

    return [...storeRows, ...extRows].sort((a, b) => a.date.localeCompare(b.date));
  }, [debts, externalDebts]);

  const rows = useMemo(() => {
    if (sourceFilter === 'store') return allRows.filter((r) => r.source === 'store');
    if (sourceFilter === 'external') return allRows.filter((r) => r.source === 'external');
    return allRows;
  }, [allRows, sourceFilter]);

  const openRows = useMemo(
    () => rows.filter((r) => r.remainingAmount > 0.01),
    [rows]
  );

  const totals = useMemo(() => {
    const totalDebts = rows.reduce((s, r) => s + r.amount, 0);
    const totalPaid = rows.reduce((s, r) => s + r.paidAmount, 0);
    const totalRemaining = rows.reduce((s, r) => s + r.remainingAmount, 0);
    return { totalDebts, totalPaid, totalRemaining };
  }, [rows]);

  const dailyPurchasesTotal = useMemo(
    () => dailyPurchases.reduce((s, p) => s + p.amount, 0),
    [dailyPurchases]
  );

  // Grand total for every single store (each shop on its own).
  const storeTotals = useMemo(
    () =>
      stores
        .filter((s) => !s.isArchived)
        .map((s) => ({
          id: s.id,
          name: s.name,
          totalDebts: s.totalDebts,
          totalPaid: s.totalPaid,
          remainingBalance: s.remainingBalance,
        }))
        .sort((a, b) => b.totalDebts - a.totalDebts),
    [stores]
  );

  const storesGrandTotal = useMemo(
    () => ({
      debts: storeTotals.reduce((s, x) => s + x.totalDebts, 0),
      paid: storeTotals.reduce((s, x) => s + x.totalPaid, 0),
      remaining: storeTotals.reduce((s, x) => s + x.remainingBalance, 0),
    }),
    [storeTotals]
  );

  const activeRow =
    openRows.find((r) => r.id === selectedRowKey) ??
    allRows.find((r) => r.id === selectedRowKey) ??
    openRows[0] ??
    null;

  const handleOpenPaymentModal = (row?: PaymentRow) => {
    const target = row && row.remainingAmount > 0.01 ? row : openRows[0];
    if (!target) {
      showToast('جميع الديون المعروضة مسددة بالكامل.', 'info');
      return;
    }
    setSelectedRowKey(target.id);
    setPayAmount(String(Math.round(target.remainingAmount)));
    setPayDate(getTodayDateKey());
    setPayNotes('');
    setPayModalOpen(true);
  };

  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('يرجى إدخال مبلغ سداد صحيح.', 'warning');
      return;
    }
    if (amt > activeRow.remainingAmount + 0.01) {
      showToast(`المبلغ يتجاوز الباقي (${formatDZD(activeRow.remainingAmount)}).`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (activeRow.source === 'store' && activeRow.storeDebt) {
        if (!profile) throw new Error('يرجى إكمال الإعداد الأولي أولاً.');
        recordDebtPaymentLocal(profile, {
          debt: activeRow.storeDebt,
          amount: amt,
          date: payDate,
          notes: payNotes,
          entryMethod: 'manual',
          clientMutationId: makeSafeId('pay'),
        });
      } else if (activeRow.source === 'external' && activeRow.externalDebt) {
        recordExternalDebtPaymentLocal(activeRow.externalDebt.id, amt);
      }

      setPayModalOpen(false);
      setPayAmount('');
      setPayNotes('');
      showToast('تم تسجيل السداد وتحديث الأرصدة تلقائياً.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تسجيل السداد.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRow = (row: PaymentRow) => {
    try {
      if (row.source === 'store' && row.storeDebt) {
        deleteDebtLocal(row.storeDebt.id);
      } else if (row.source === 'external' && row.externalDebt) {
        deleteExternalDebtLocal(row.externalDebt.id);
      }
      setConfirmId(null);
      showToast('تم حذف السجل وتحديث المجاميع تلقائياً.', 'success');
    } catch (err) {
      setConfirmId(null);
      showToast(err instanceof Error ? err.message : 'تعذّر حذف السجل.', 'error');
    }
  };

  const allSettled = rows.length > 0 && totals.totalRemaining <= 0.01;

  return (
    <div className="max-w-5xl mx-auto space-y-2">
      {/* Compact Source Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex gap-1 p-1 bg-slate-200/70 dark:bg-[#0F1E33] rounded-lg">
          {(
            [
              { id: 'all', label: `${tr('الكل')} (${allRows.length})` },
              { id: 'store', label: `${tr('المحلات')} (${allRows.filter((r) => r.source === 'store').length})` },
              { id: 'external', label: `${tr('خارجية')} (${allRows.filter((r) => r.source === 'external').length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSourceFilter(tab.id);
                setConfirmId(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-[12px] font-display font-medium transition whitespace-nowrap cursor-pointer ${
                sourceFilter === tab.id
                  ? 'bg-[#0D2B54] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPdfOpen(true)}
          className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-display font-medium whitespace-nowrap cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{tr('تصدير PDF / طباعة')}</span>
        </button>
      </div>

      <PdfExportModal
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        defaultPreset={sourceFilter === 'external' ? 'external' : 'debts'}
        defaultPeriod="all"
      />

      {/* Simple Payments Table */}
      <div className="mockup-card rounded-lg overflow-hidden">
        {/* Clean Card Header */}
        <div className="px-2.5 py-2 flex items-center justify-between gap-2 border-b border-[#DCEFF3] dark:border-[#1B4250]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF6FA] hover:bg-[#D9F0F6] dark:bg-[#10323F] text-[#0B5A68] dark:text-[#CBEBF0] font-display text-[12px] font-medium transition cursor-pointer shrink-0"
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
              <span className="hidden sm:inline">{tr('رجوع')}</span>
            </button>
            <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white truncate">
              {tr('جدول السداد والعمليات')}
            </h2>
          </div>
          <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2] shrink-0 whitespace-nowrap num-tabular">
            {rows.length} {tr('عملية')}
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
              {rows.length > 0 ? (
                rows.map((row) => {
                  const isPaid = row.remainingAmount <= 0.01;
                  const isPartial = !isPaid && row.paidAmount > 0;
                  const isConfirming = confirmId === row.id;

                  return (
                    <tr
                      key={row.id}
                      className="bg-white/80 dark:bg-[#0B232C] even:bg-[#F5FBFD] dark:even:bg-[#0E2B35] hover:bg-[#E5F6F9] dark:hover:bg-[#133846] transition-colors"
                    >
                      {/* Name */}
                      <td className="py-2 px-2.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-start sm:text-center font-display text-xs sm:text-sm font-bold text-[#0B3B46] dark:text-white">
                        <div>{row.title}</div>
                        <div className="m-debt-sub text-[10px] sm:text-[11px] font-normal text-[#4C7E8A] dark:text-[#98CAD2] leading-tight mt-0.5">
                          {row.subtitle}
                        </div>
                      </td>

                      {/* Original Amount */}
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display text-xs sm:text-sm font-bold text-slate-900 dark:text-white num-tabular sm:whitespace-nowrap">
                        {formatDZD(row.amount)}
                      </td>

                      {/* Payment Date */}
                      <td className="py-2 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap font-display text-xs sm:text-sm font-normal text-slate-700 dark:text-slate-200 num-tabular">
                        <span dir="ltr" className="m-debt-date">
                          {formatSlashDate(row.date)}
                        </span>
                      </td>

                      {/* Paid (Click to add payment if remaining > 0) */}
                      <td className="py-1.5 px-1.5 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isPaid ? (
                          <span className="m-table-pill inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline" />
                            {formatDZD(row.paidAmount)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPaymentModal(row)}
                            title={tr('اضغط لتسجيل دفعة سداد')}
                            className={`m-table-pill inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-display text-xs sm:text-sm font-bold num-tabular sm:min-w-[82px] transition hover:brightness-95 cursor-pointer ${
                              isPartial
                                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800'
                                : 'bg-sky-50 dark:bg-sky-950/70 text-[#0B5A68] dark:text-sky-200 border border-sky-200 dark:border-sky-800'
                            }`}
                          >
                            {formatDZD(row.paidAmount)}
                          </button>
                        )}
                      </td>

                      {/* Remaining */}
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

                      {/* Delete */}
                      <td className="py-1.5 px-1.5 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center sm:whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 w-full">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row)}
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
                <tr className="bg-white/80 dark:bg-[#0B232C]">
                  <td
                    colSpan={6}
                    className="py-10 px-4 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center text-xs sm:text-sm font-display font-normal text-slate-400 dark:text-slate-500"
                  >
                    {tr('لا توجد ديون مسجلة بعد')}
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="bg-[#E3F6EA] dark:bg-[#0F3328] font-bold text-[#0B3B46] dark:text-[#D1FAE5]">
                <td className="py-2.5 px-3 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-start sm:text-center font-display text-xs sm:text-sm sm:whitespace-nowrap">
                  {tr('الإجمالي ({0})', rows.length)}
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

        {/* Bottom 3 Summary Cards (مجموع الديون | مجموع السداد | مجموع الباقي) */}
        <div className="p-2 bg-[#F8FAFC] dark:bg-[#0B1726] border-t border-[#CBD5E1] dark:border-[#26364C] grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#EDE7FA] dark:bg-indigo-950/60 border border-[#D4C6F5] dark:border-indigo-800/70 p-2 text-center">
            <div className="font-display text-[11px] font-medium text-indigo-900 dark:text-indigo-200 flex items-center justify-center gap-1 truncate">
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('الديون')}</span>
            </div>
            <div className="font-display text-[12px] font-medium text-indigo-950 dark:text-white num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalDebts)}
            </div>
          </div>

          <div className="rounded-lg bg-[#E3EEFC] dark:bg-sky-950/60 border border-[#BDD7FA] dark:border-sky-800/70 p-2 text-center">
            <div className="font-display text-[11px] font-medium text-[#0D2B54] dark:text-sky-200 flex items-center justify-center gap-1 truncate">
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('السداد')}</span>
            </div>
            <div className="font-display text-[12px] font-medium text-[#062C6B] dark:text-white num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalPaid)}
            </div>
          </div>

          <div className="rounded-lg bg-[#E1F7E7] dark:bg-emerald-950/60 border border-[#B8EBC6] dark:border-emerald-800/70 p-2 text-center">
            <div className="font-display text-[11px] font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-center gap-1 truncate">
              <Check className="w-3.5 h-3.5 text-[#107C41] dark:text-emerald-400 shrink-0" />
              <span className="truncate">{tr('الباقي')}</span>
            </div>
            <div className="font-display text-[12px] font-medium text-emerald-900 dark:text-white num-tabular whitespace-nowrap mt-0.5">
              {formatDZD(totals.totalRemaining)}
            </div>
          </div>

          {/* Grand Total of Daily Purchases */}
          <button
            type="button"
            onClick={() => navigate('daily-log')}
            className="col-span-3 rounded-lg bg-[#E6F7F7] hover:bg-[#D5F0F0] dark:bg-[#0D3238] dark:hover:bg-[#12424A] border border-[#9ADADA] dark:border-[#1F5E66] px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
          >
            <div className="font-display text-[12px] font-semibold text-[#0B4D59] dark:text-[#9BE5E8] flex items-center gap-1.5 min-w-0">
              <ShoppingCart className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
              <span className="truncate">
                {tr('المجموع الكلي للمشتريات اليومية ({0})', dailyPurchases.length)}
              </span>
            </div>
            <div className="font-display text-[13px] font-extrabold text-[#0B3B46] dark:text-white num-tabular whitespace-nowrap shrink-0">
              {formatDZD(dailyPurchasesTotal)}
            </div>
          </button>

          {/* Grand Total per Store */}
          <div className="col-span-3 rounded-lg bg-white dark:bg-[#0F1E33] border border-[#CBD5E1] dark:border-[#26364C] p-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="font-display text-[12px] font-semibold text-[#0B4D59] dark:text-[#9BE5E8] flex items-center gap-1.5 min-w-0">
                <Store className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
                <span className="truncate">{tr('المجموع الكلي لكل محل')}</span>
              </div>
              <span className="text-[11px] font-medium text-[#4C7E8A] dark:text-[#98CAD2] whitespace-nowrap num-tabular">
                {tr('{0} محل', storeTotals.length)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[380px] border-collapse text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-[#EBF6FA] dark:bg-[#10323F] text-[#0B4D59] dark:text-[#CBEBF0]">
                    <th className="py-1.5 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                      {tr('المحل')}
                    </th>
                    <th className="py-1.5 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                      {tr('مجموع الديون')}
                    </th>
                    <th className="py-1.5 px-2 border-b border-l border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                      {tr('المسدد')}
                    </th>
                    <th className="py-1.5 px-2 border-b border-[#C5E4EC] dark:border-[#1F4A59] font-display font-bold text-center whitespace-nowrap">
                      {tr('الباقي')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {storeTotals.length > 0 ? (
                    storeTotals.map((store, idx) => (
                      <tr
                        key={store.id}
                        className={
                          idx % 2 === 1
                            ? 'bg-[#F5FBFD] dark:bg-[#0E2B35]'
                            : 'bg-white/80 dark:bg-[#0B232C]'
                        }
                      >
                        <td className="py-1.5 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-[#0B3B46] dark:text-white whitespace-nowrap">
                          {store.name}
                        </td>
                        <td className="py-1.5 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-rose-600 dark:text-rose-300 num-tabular whitespace-nowrap">
                          {formatDZD(store.totalDebts)}
                        </td>
                        <td className="py-1.5 px-2 border-b border-l border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-emerald-700 dark:text-emerald-300 num-tabular whitespace-nowrap">
                          {formatDZD(store.totalPaid)}
                        </td>
                        <td className="py-1.5 px-2 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center font-display font-bold text-[#0B3B46] dark:text-white num-tabular whitespace-nowrap">
                          {formatDZD(store.remainingBalance)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-4 px-2 border-b border-[#D4EBF0] dark:border-[#1C414F] text-center text-slate-400 dark:text-slate-500"
                      >
                        {tr('لا توجد محلات مسجلة بعد.')}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#E3F6EA] dark:bg-[#0F3328] font-bold text-[#0B3B46] dark:text-[#D1FAE5]">
                    <td className="py-1.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display whitespace-nowrap">
                      {tr('المجموع الكلي للمحلات')}
                    </td>
                    <td className="py-1.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-rose-700 dark:text-rose-300 num-tabular whitespace-nowrap">
                      {formatDZD(storesGrandTotal.debts)}
                    </td>
                    <td className="py-1.5 px-2 border-t border-l border-[#A6DEC0] dark:border-[#215C44] text-center font-display text-[#065F46] dark:text-[#6EE7B7] num-tabular whitespace-nowrap">
                      {formatDZD(storesGrandTotal.paid)}
                    </td>
                    <td className="py-1.5 px-2 border-t border-[#A6DEC0] dark:border-[#215C44] text-center font-display num-tabular whitespace-nowrap">
                      {formatDZD(storesGrandTotal.remaining)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Bottom Actions Row */}
        <div className="p-2 bg-white/80 dark:bg-[#0B232C] border-t border-[#DCEFF3] dark:border-[#1B4250] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleOpenPaymentModal()}
            className="sm:flex-1 max-w-md py-2 px-4 rounded-lg bg-teal-active hover:opacity-95 active:scale-[0.99] text-white font-display text-[12px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr('إضافة عملية سداد')}
          </button>

          <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EBF6FA] dark:bg-[#10323F] border border-[#C5E4EC] dark:border-[#1F4A59] text-[#0B4D59] dark:text-sky-200 font-display text-[12px] font-medium">
            {allSettled ? (
              <Check className="text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            ) : (
              <Info className="text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
            )}
            <span>
              {rows.length === 0
                ? tr('لا توجد ديون مسجلة بعد')
                : allSettled
                ? tr('تم تسديد جميع الديون')
                : tr('متبقي للسداد: {0} دين', openRows.length)}
            </span>
          </div>
        </div>
      </div>

      {/* Add Payment Modal */}
      {payModalOpen && activeRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleSubmitPayment}
            className="w-full max-w-md bg-white dark:bg-[#0F1E33] rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {tr('إضافة عملية سداد')}
              </h3>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={tr('إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {tr('اختر المحل أو الدين')}
              </label>
              <select
                value={activeRow.id}
                onChange={(e) => {
                  const found = openRows.find((r) => r.id === e.target.value);
                  setSelectedRowKey(e.target.value);
                  if (found) setPayAmount(String(Math.round(found.remainingAmount)));
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              >
                {openRows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.subtitle} — {r.title} ({tr('الباقي')}: {formatDZD(r.remainingAmount)})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#E5EFFD] dark:bg-slate-800 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#0D2B54] dark:text-sky-200">{tr('المبلغ الأصلي')}</span>
                <span className="font-extrabold text-[#062C6B] dark:text-white num-tabular">
                  {formatDZD(activeRow.amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#0D2B54] dark:text-sky-200">{tr('المسدد سابقاً')}</span>
                <span className="font-extrabold text-emerald-700 dark:text-emerald-300 num-tabular">
                  {formatDZD(activeRow.paidAmount)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-sky-200 dark:border-slate-700">
                <span className="font-bold text-rose-700 dark:text-rose-300">{tr('الباقي')}</span>
                <span className="font-extrabold text-rose-700 dark:text-rose-300 num-tabular">
                  {formatDZD(activeRow.remainingAmount)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-2">
                {[
                  { label: '25%', val: Math.round(activeRow.remainingAmount * 0.25) },
                  { label: '50%', val: Math.round(activeRow.remainingAmount * 0.5) },
                  { label: tr('كامل المبلغ'), val: activeRow.remainingAmount },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => setPayAmount(String(btn.val))}
                    className="py-1.5 rounded-lg bg-white dark:bg-slate-900 text-[#0D2B54] dark:text-sky-200 font-bold text-[11px] hover:bg-sky-100 transition cursor-pointer"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {tr('مبلغ السداد (دج)')}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={activeRow.remainingAmount}
                  step="any"
                  autoFocus
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-sm font-extrabold text-slate-900 dark:text-white text-center num-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {tr('تاريخ السداد')}
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {activeRow.source === 'store' && (
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {tr('ملاحظات (اختياري)')}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder={tr('مثال: دفعة من الراتب')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3 rounded-xl bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white font-display font-extrabold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? tr('جاري الحفظ...') : tr('تأكيد السداد')}
              </button>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
              >
                {tr('إلغاء')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
