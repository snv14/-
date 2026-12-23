import React, { useEffect, useMemo, useState } from 'react';
import { Mic, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDZD, getTodayDateKey, makeSafeId } from '../lib/calculations';
import { recordCashExpenseLocal, recordDebtPaymentLocal, recordNewDebtLocal } from '../lib/localDb';
import type { TransactionType } from '../types/finance';

export const TransactionModal: React.FC = () => {
  const { profile, stores, debts, txModal, closeTxModal, openVoice, voiceEnabled, showToast } = useApp();

  const [type, setType] = useState<TransactionType>('debt');
  const [storeId, setStoreId] = useState('');
  const [debtId, setDebtId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayDateKey());
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');


  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [mutationId, setMutationId] = useState(() => makeSafeId('mut'));

  const activeStores = useMemo(() => stores.filter((s) => !s.isArchived), [stores]);

  const openDebtsForStore = useMemo(() => {
    return debts
      .filter((d) => d.status !== 'paid' && d.remainingAmount > 0)
      .filter((d) => (!storeId ? true : d.storeId === storeId))
      .sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  }, [debts, storeId]);

  const selectedDebt = useMemo(() => debts.find((d) => d.id === debtId) ?? null, [debts, debtId]);
  const selectedStore = useMemo(() => activeStores.find((s) => s.id === storeId) ?? null, [activeStores, storeId]);

  const nextDebtNumber = useMemo(() => {
    return debts.reduce((max, d) => Math.max(max, d.debtNumber), 0) + 1;
  }, [debts]);

  // Reset form when opened
  useEffect(() => {
    if (!txModal.open) return;
    const initType = txModal.defaultType ?? 'debt';
    setType(initType);
    const defaultS = txModal.defaultStoreId || activeStores[0]?.id || '';
    setStoreId(defaultS);
    setDebtId(txModal.defaultDebtId || '');
    if (txModal.defaultDebtId) {
      const targetDebt = debts.find((d) => d.id === txModal.defaultDebtId);
      if (targetDebt) {
        setStoreId(targetDebt.storeId);
      }
    }
    setAmount('');
    setDate(getTodayDateKey());
    setDueDate('');
    setDescription('');
    setNotes('');
    setFormError('');
    setMutationId(makeSafeId('mut'));
  }, [txModal.open, txModal.defaultType, txModal.defaultStoreId, txModal.defaultDebtId]);

  if (!txModal.open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError('');

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('يرجى اختيار تاريخ صحيح.');
      return;
    }

    setSubmitting(true);
    try {
      if (type === 'debt') {
        if (!selectedStore) {
          setFormError('يرجى اختيار المحل أولاً.');
          setSubmitting(false);
          return;
        }
        recordNewDebtLocal(profile, {
          store: selectedStore,
          amount: amt,
          date,
          description: description || `دين جديد - ${selectedStore.name}`,
          notes,
          dueDate,
          entryMethod: 'manual',
          nextDebtNumber,
          clientMutationId: mutationId,
        });
        showToast(`تم تسجيل دين جديد (${formatDZD(amt)}) بنجاح.`, 'success');
      } else if (type === 'payment') {
        if (!selectedDebt) {
          setFormError('يرجى اختيار بطاقة الدين المراد تسديدها.');
          setSubmitting(false);
          return;
        }
        if (amt > selectedDebt.remainingAmount + 0.01) {
          setFormError(`المبلغ يتجاوز الباقي (${formatDZD(selectedDebt.remainingAmount)}).`);
          setSubmitting(false);
          return;
        }
        recordDebtPaymentLocal(profile, {
          debt: selectedDebt,
          amount: amt,
          date,
          description,
          notes,
          entryMethod: 'manual',
          clientMutationId: mutationId,
        });
        showToast(
          amt >= selectedDebt.remainingAmount - 0.01
            ? `تم السداد الكلي للدين #${String(selectedDebt.debtNumber).padStart(3, '0')} بنجاح.`
            : `تم تسجيل سداد جزئي (${formatDZD(amt)}) بنجاح.`,
          'success'
        );
      } else {
        recordCashExpenseLocal(profile, {
          amount: amt,
          date,
          description: description || 'مصروف نقدي يومي',
          notes,
          storeId: selectedStore?.id ?? '',
          storeName: selectedStore?.name ?? 'مصروف نقدي',
          entryMethod: 'manual',
          clientMutationId: mutationId,
        });
        showToast(`تم تسجيل مصروف نقدي (${formatDZD(amt)}) بنجاح.`, 'success');
      }
      closeTxModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر حفظ العملية، يرجى المحاولة مرة أخرى.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0F1E33] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-[#0F1E33]/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-800/60">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              تسجيل عملية مالية جديدة
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {voiceEnabled
                ? 'يدوياً أو بالصوت باللهجة الجزائرية (تُراجع البيانات قبل الحفظ)'
                : 'إدخال يدوي دقيق (تُراجع البيانات قبل الحفظ)'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeTxModal}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-500 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {voiceEnabled && (
            <button
              type="button"
              onClick={openVoice}
              className="w-full py-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              سجّل بالصوت بدل الكتابة
            </button>
          )}

          {/* Transaction Type Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-[#0A1626] rounded-2xl">
            {(
              [
                { id: 'debt', label: 'دين جديد' },
                { id: 'payment', label: 'تسجيل سداد' },
                { id: 'cash_expense', label: 'مصروف نقدي' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setType(tab.id)}
                className={`py-2.5 rounded-xl text-xs sm:text-sm font-display font-bold transition cursor-pointer ${
                  type === tab.id
                    ? tab.id === 'debt'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : tab.id === 'payment'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-semibold">
                {formError}
              </div>
            )}

            {/* Store Selector */}
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {type === 'cash_expense' ? 'المحل (اختياري للمصروف النقدي)' : 'المحل *'}
              </label>
              <select
                value={storeId}
                onChange={(e) => {
                  setStoreId(e.target.value);
                  setDebtId('');
                }}
                required={type !== 'cash_expense'}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              >
                {type === 'cash_expense' && <option value="">مصروف عام (بدون محل محدد)</option>}
                {activeStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name} — الباقي: {formatDZD(s.remainingBalance)}
                  </option>
                ))}
              </select>
              {activeStores.length === 0 && type !== 'cash_expense' && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  لا توجد محلات بعد. يرجى إضافة محل من صفحة المحلات أولاً.
                </p>
              )}
            </div>

            {/* Debt Card Selector when Payment */}
            {type === 'payment' && (
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  اختر بطاقة الدين المراد تسديدها *
                </label>
                <select
                  value={debtId}
                  onChange={(e) => setDebtId(e.target.value)}
                  required
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">— اختر الدين —</option>
                  {openDebtsForStore.map((d) => (
                    <option key={d.id} value={d.id}>
                      دين #{String(d.debtNumber).padStart(3, '0')} ({d.storeName}) — المتبقي: {formatDZD(d.remainingAmount)} ({d.originalDate})
                    </option>
                  ))}
                </select>
                {selectedDebt && (
                  <div className="mt-2 flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200">
                    <span>المبلغ المتبقي للدين: <strong>{formatDZD(selectedDebt.remainingAmount)}</strong></span>
                    <button
                      type="button"
                      onClick={() => setAmount(String(selectedDebt.remainingAmount))}
                      className="font-bold underline cursor-pointer"
                    >
                      سداد كامل
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  المبلغ (DZD) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="مثال: 1500"
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-base font-bold num-tabular text-right text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  تاريخ العملية *
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {type === 'debt' && (
              <div>
                <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  تاريخ السداد المستحق (اختياري للتنبيه)
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                الوصف
              </label>
              <input
                type="text"
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === 'debt'
                    ? 'مثال: مشتريات خضر أسبوعية'
                    : type === 'payment'
                    ? 'مثال: سداد جزئي من الراتب'
                    : 'مثال: فواتير كهرباء أو نقل'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                ملاحظات إضافية (اختياري)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أي تفاصيل أخرى..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white resize-none"
              />
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              {type === 'debt' && selectedStore && selectedStore.debtCap > 0 && Number(amount) > 0 && (
                <span>
                  الرصيد بعد العملية: <strong className="num-tabular">{formatDZD(selectedStore.remainingBalance + Number(amount))}</strong>
                </span>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-extrabold text-sm sm:text-base transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'جاري الحفظ...' : 'تأكيد وحفظ العملية'}
              </button>
              <button
                type="button"
                onClick={closeTxModal}
                className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
