import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CreditCard,
  Edit3,
  History,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  formatDZD,
  formatMonthArabic,
  getCapPercentage,
  getCapStatus,
  getTodayDateKey,
  makeSafeId,
} from '../lib/calculations';
import {
  deleteDebtLocal,
  deleteTransactionLocal,
  recordDebtPaymentLocal,
  recordNewDebtLocal,
  safeDeleteStoreLocal,
  updateDebtRecordLocal,
  updatePaymentTransactionLocal,
  updateStoreDetailsLocal,
} from '../lib/localDb';
import { getStoreCategoryIcon, getStorePastelTheme } from '../lib/storeTheme';
import { StoreFormModal } from '../components/StoreFormModal';
import { CATEGORY_MAP } from '../lib/constants';
import type { DebtCard, Transaction } from '../types/finance';

function formatSlashDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDebtLabel(d: DebtCard): string {
  return d.debtorName?.trim() || d.description?.trim() || `دين #${String(d.debtNumber).padStart(3, '0')}`;
}

export const StoreDetailPage: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    transactions,
    selectedStoreId,
    activeMonthKey,
    navigate,
    showToast,
  } = useApp();

  const [editStoreOpen, setEditStoreOpen] = useState(false);
  const [deleteStoreConfirm, setDeleteStoreConfirm] = useState(false);
  const [editingCap, setEditingCap] = useState(false);
  const [capDraft, setCapDraft] = useState('');
  const [monthFilter, setMonthFilter] = useState<'all' | 'active'>('all');

  // Inline add-new-debt row state
  const [addingRow, setAddingRow] = useState(false);
  const [newDebtorName, setNewDebtorName] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newPaid, setNewPaid] = useState('');
  const [newDebtDate, setNewDebtDate] = useState(getTodayDateKey());
  const [newPayDate, setNewPayDate] = useState(getTodayDateKey());
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Inline edit-debt row state
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [editDebtorName, setEditDebtorName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');

  // Confirm delete debt
  const [confirmDeleteDebtId, setConfirmDeleteDebtId] = useState<string | null>(null);

  // Payments Manager Modal state (for adding/editing/deleting multiple payments on a debt)
  const [activeDebtForPay, setActiveDebtForPay] = useState<DebtCard | null>(null);
  const [addPayAmount, setAddPayAmount] = useState('');
  const [addPayDate, setAddPayDate] = useState(getTodayDateKey());
  const [editingPayTxId, setEditingPayTxId] = useState<string | null>(null);
  const [editPayAmount, setEditPayAmount] = useState('');
  const [editPayDate, setEditPayDate] = useState('');
  const [confirmDeletePayTxId, setConfirmDeletePayTxId] = useState<string | null>(null);

  useEffect(() => {
    if (addingRow) {
      setTimeout(() => nameInputRef.current?.focus(), 30);
    }
  }, [addingRow]);

  const store = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) ?? null,
    [stores, selectedStoreId]
  );

  // All debts strictly belonging to this store (never mixed with other stores or daily purchases)
  const allStoreDebts = useMemo(
    () =>
      debts
        .filter((d) => d.storeId === store?.id)
        .sort((a, b) => (b.originalDate || '').localeCompare(a.originalDate || '') || b.debtNumber - a.debtNumber),
    [debts, store?.id]
  );

  const visibleDebts = useMemo(() => {
    if (monthFilter === 'active') {
      return allStoreDebts.filter(
        (d) =>
          d.currentMonthKey === activeMonthKey ||
          d.originMonthKey === activeMonthKey ||
          (d.originalDate || '').slice(0, 7) === activeMonthKey
      );
    }
    return allStoreDebts;
  }, [allStoreDebts, monthFilter, activeMonthKey]);

  const paymentsByDebt = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (tx.storeId !== store?.id || tx.type !== 'payment' || !tx.debtId) continue;
      if (!map.has(tx.debtId)) map.set(tx.debtId, []);
      map.get(tx.debtId)!.push(tx);
    }
    for (const list of map.values()) {
      list.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    }
    return map;
  }, [transactions, store?.id]);

  // Keep modal debt synced with latest store data
  const syncedPayDebt = useMemo(() => {
    if (!activeDebtForPay) return null;
    return allStoreDebts.find((d) => d.id === activeDebtForPay.id) ?? null;
  }, [allStoreDebts, activeDebtForPay]);

  const tableTotals = useMemo(() => {
    const totalAmount = visibleDebts.reduce((s, d) => s + d.originalAmount, 0);
    const totalPaid = visibleDebts.reduce((s, d) => s + d.paidAmount, 0);
    const totalRemaining = Math.max(0, totalAmount - totalPaid);
    return { totalAmount, totalPaid, totalRemaining };
  }, [visibleDebts]);

  const nextDebtNumber = useMemo(
    () => (debts.length > 0 ? Math.max(...debts.map((d) => d.debtNumber || 0)) + 1 : 1),
    [debts]
  );

  if (!store) {
    return (
      <div className="bg-white dark:bg-[#0D222C] rounded-3xl p-10 text-center border border-[#DCE7EC] dark:border-[#1E404E]">
        <p className="font-display text-[15px] font-medium text-[#243B53] dark:text-white mb-4">
          لم يتم العثور على المحل المطلوب
        </p>
        <button
          type="button"
          onClick={() => navigate('stores')}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-[#159B9B] text-white font-display font-medium text-[14px] cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة المحلات</span>
        </button>
      </div>
    );
  }

  const theme = getStorePastelTheme(store.category);
  const Icon = getStoreCategoryIcon(store.category);
  const catMeta = CATEGORY_MAP[store.category];
  const pct = getCapPercentage(store.remainingBalance, store.debtCap);
  const clampedPct = Math.min(100, Math.max(0, pct));
  const status = getCapStatus(store.remainingBalance, store.debtCap);
  const availableCap = store.debtCap > 0 ? Math.max(0, store.debtCap - store.remainingBalance) : 0;
  const isOverCap = store.debtCap > 0 && store.remainingBalance > store.debtCap;
  const isNearCap = store.debtCap > 0 && !isOverCap && pct >= 70;

  const handleSaveCap = () => {
    const val = Number(capDraft === '' ? 0 : capDraft);
    if (!Number.isFinite(val) || val < 0) {
      showToast('يرجى إدخال مبلغ سقف صحيح.', 'warning');
      return;
    }
    updateStoreDetailsLocal(store.id, {
      name: store.name,
      category: store.category,
      ownerName: store.ownerName,
      phone: store.phone,
      address: store.address,
      debtCap: val,
      isArchived: store.isArchived,
    });
    setEditingCap(false);
    showToast(`تم تحديث سقف الدين إلى ${formatDZD(val)}.`, 'success');
  };

  const handleDeleteStore = () => {
    try {
      safeDeleteStoreLocal(store);
      showToast(`تم حذف «${store.name}» بأمان.`, 'success');
      navigate('stores');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حذف المحل.', 'error');
      setDeleteStoreConfirm(false);
    }
  };

  const handleStartAddRow = () => {
    setEditingDebtId(null);
    setConfirmDeleteDebtId(null);
    setNewDebtorName('');
    setNewAmount('');
    setNewPaid('');
    const today = getTodayDateKey();
    setNewDebtDate(today);
    setNewPayDate(today);
    setAddingRow(true);
  };

  const handleSaveNewDebt = () => {
    if (!profile) {
      showToast('يرجى إكمال الإعداد الأولي أولاً.', 'warning');
      return;
    }
    const amountNum = Number(newAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من صفر.', 'warning');
      return;
    }

    try {
      const mutId = makeSafeId('debt');
      recordNewDebtLocal(profile, {
        store,
        amount: amountNum,
        date: newDebtDate || getTodayDateKey(),
        description: store.name,
        notes: '',
        entryMethod: 'manual',
        nextDebtNumber,
        clientMutationId: mutId,
      });

      setAddingRow(false);
      setNewAmount('');
      showToast('تمت إضافة السجل بنجاح وتحديث المجموع تلقائياً.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر إضافة السجل.', 'error');
    }
  };

  const handleStartEditDebt = (d: DebtCard) => {
    setAddingRow(false);
    setConfirmDeleteDebtId(null);
    setEditingDebtId(d.id);
    setEditDebtorName(getDebtLabel(d));
    setEditAmount(String(d.originalAmount));
    setEditDate(d.originalDate);
  };

  const handleSaveEditDebt = (d: DebtCard) => {
    if (!profile) return;
    try {
      updateDebtRecordLocal(profile, d.id, {
        debtorName: editDebtorName.trim() || getDebtLabel(d),
        description: editDebtorName.trim() || getDebtLabel(d),
        originalAmount: Number(editAmount),
        originalDate: editDate,
      });
      setEditingDebtId(null);
      showToast('تم تعديل سجل الدين وتحديث المجاميع.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تعديل الدين.', 'error');
    }
  };

  const handleDeleteDebt = (debtId: string) => {
    try {
      deleteDebtLocal(debtId);
      setConfirmDeleteDebtId(null);
      showToast('تم نقل سجل الدين إلى سلة المحذوفات وتحديث الحسابات.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حذف الدين.', 'error');
      setConfirmDeleteDebtId(null);
    }
  };

  const openPaymentsModal = (d: DebtCard) => {
    setActiveDebtForPay(d);
    setAddPayAmount(d.remainingAmount > 0 ? String(Math.round(d.remainingAmount)) : '');
    setAddPayDate(getTodayDateKey());
    setEditingPayTxId(null);
    setConfirmDeletePayTxId(null);
  };

  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !syncedPayDebt) return;
    const amt = Number(addPayAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast('يرجى إدخال مبلغ سداد صحيح.', 'warning');
      return;
    }
    try {
      recordDebtPaymentLocal(profile, {
        debt: syncedPayDebt,
        amount: amt,
        date: addPayDate || getTodayDateKey(),
        description: `سداد - ${getDebtLabel(syncedPayDebt)}`,
        notes: '',
        entryMethod: 'manual',
        clientMutationId: makeSafeId('pay'),
      });
      setAddPayAmount('');
      showToast('تم تسجيل الدفعة وتحديث الباقي تلقائياً.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تسجيل الدفعة.', 'error');
    }
  };

  const handleSavePaymentEdit = (txId: string) => {
    if (!profile) return;
    try {
      updatePaymentTransactionLocal(profile, txId, Number(editPayAmount), editPayDate);
      setEditingPayTxId(null);
      showToast('تم تعديل الدفعة وتحديث الحسابات تلقائياً.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر تعديل الدفعة.', 'error');
    }
  };

  const handleDeletePayment = (txId: string) => {
    try {
      deleteTransactionLocal(txId);
      setConfirmDeletePayTxId(null);
      showToast('تم حذف الدفعة وإعادة احتساب الباقي.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حذف الدفعة.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-2 pb-6">
      {/* Store Summary Card (Clean White + Soft Pastel Accent) */}
      <div className="bg-white dark:bg-[#0D222C] rounded-lg border border-[#DCE7EC] dark:border-[#1E404E] p-2 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Icon className={`${theme.iconColor} shrink-0`} />
            <div className="min-w-0">
              <h2 className="font-display text-[13px] sm:text-[15px] font-medium text-[#1E3A4C] dark:text-white truncate">
                {store.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-light text-[#5F7B8A] dark:text-[#98B7C2]">
                <span>{catMeta?.label ?? 'محل'}</span>
                {store.ownerName && (
                  <span className="inline-flex items-center gap-1">
                    <User />
                    {store.ownerName}
                  </span>
                )}
                {store.phone && (
                  <span className="inline-flex items-center gap-1 num-tabular">
                    <Phone />
                    {store.phone}
                  </span>
                )}
                {store.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin />
                    {store.address}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditStoreOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5F9FA] dark:bg-[#14323F] border border-[#DCE7EC] dark:border-[#244756] text-[#2B4B5E] dark:text-[#CFE6EE] hover:bg-[#E9F2F5] text-[11.5px] font-normal cursor-pointer"
            >
              <Edit3 />
              <span>تعديل</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteStoreConfirm(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] dark:border-[#52293D] text-[#B83B6A] dark:text-[#F9A8C6] hover:bg-[#FCE8EF] text-[11.5px] font-normal cursor-pointer"
            >
              <Trash2 />
              <span>حذف</span>
            </button>
          </div>
        </div>

        {/* 4 Independent Store Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-lg bg-[#F7FAFB] dark:bg-[#0B1D26] border border-[#E4EDF1] dark:border-[#1D3B48] p-2 text-center min-w-0">
            <div className="text-[11px] font-light text-[#5F7B8A] dark:text-[#98B7C2]">
              مجموع الديون
            </div>
            <div className="num-tabular text-[12px] sm:text-[13px] font-medium text-[#1E3A4C] dark:text-white mt-0.5 truncate">
              {formatDZD(store.totalDebts)}
            </div>
          </div>
          <div className="rounded-lg bg-[#F2FAF6] dark:bg-[#0C261F] border border-[#D5EEE0] dark:border-[#1C4739] p-2 text-center min-w-0">
            <div className="text-[11px] font-light text-[#2A7B56] dark:text-[#86E6B8]">
              السداد
            </div>
            <div className="num-tabular text-[12px] sm:text-[13px] font-medium text-[#1E6B47] dark:text-[#6EE7B7] mt-0.5 truncate">
              {formatDZD(store.totalPaid)}
            </div>
          </div>
          <div className="rounded-lg bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] dark:border-[#52293D] p-2 text-center min-w-0">
            <div className="text-[11px] font-light text-[#9E385D] dark:text-[#F9A8C6]">
              الباقي
            </div>
            <div
              className={`num-tabular text-[12px] sm:text-[13px] font-medium mt-0.5 truncate ${
                store.remainingBalance > 0
                  ? 'text-[#B83256] dark:text-[#FDA4AF]'
                  : 'text-[#1E6B47] dark:text-[#6EE7B7]'
              }`}
            >
              {formatDZD(store.remainingBalance)}
            </div>
          </div>
          <div className="rounded-lg bg-[#F4F9FF] dark:bg-[#0D2234] border border-[#DCEBFA] dark:border-[#1E3F5B] p-2 text-center min-w-0">
            <div className="text-[11px] font-light text-[#2B6CB0] dark:text-[#7CC4FA]">
              المتاح من السقف
            </div>
            <div className="num-tabular text-[12px] sm:text-[13px] font-medium text-[#2563A8] dark:text-[#7CC4FA] mt-0.5 truncate">
              {store.debtCap > 0 ? formatDZD(availableCap) : 'غير محدد'}
            </div>
          </div>
        </div>

        {/* Debt Cap Progress Bar & Inline Edit */}
        <div className={`rounded-lg ${theme.card} border ${theme.border} p-2 space-y-1.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[#2B4B5E] dark:text-[#DCEFF5] font-normal">
              استهلاك سقف الدين
              {store.debtCap > 0 && (
                <span className="mr-2 num-tabular text-[12px] text-[#5F7B8A] dark:text-[#98B7C2]">
                  {pct.toFixed(0)}%
                </span>
              )}
            </span>

            {editingCap ? (
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[12px] font-light text-[#5F7B8A]">السقف:</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  autoFocus
                  value={capDraft}
                  onChange={(e) => setCapDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCap();
                    if (e.key === 'Escape') setEditingCap(false);
                  }}
                  className="w-28 px-2 py-1 rounded-lg bg-white dark:bg-[#0A1626] border border-[#159B9B] text-[13px] text-[#243B53] dark:text-white text-center num-tabular"
                />
                <button
                  type="button"
                  onClick={handleSaveCap}
                  className="w-7 h-7 rounded-lg bg-[#159B9B] text-white flex items-center justify-center cursor-pointer"
                  aria-label="حفظ السقف"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCap(false)}
                  className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-[#DCE7EC] text-[#5F7B8A] flex items-center justify-center cursor-pointer"
                  aria-label="إلغاء"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCapDraft(String(Math.round(store.debtCap)));
                  setEditingCap(true);
                }}
                className={`inline-flex items-center gap-1.5 text-[12px] font-normal ${theme.accentText} hover:underline cursor-pointer`}
              >
                <span>السقف: {store.debtCap > 0 ? formatDZD(store.debtCap) : 'غير محدد'}</span>
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className={`h-1.5 rounded-full ${theme.softBarBg} overflow-hidden`}>
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                status.level === 'exceeded' || status.level === 'limit_100'
                  ? 'bg-[#DC4C64]'
                  : status.level === 'warn_85' || status.level === 'warn_70'
                  ? 'bg-[#E6A23C]'
                  : theme.barFill
              }`}
              style={{ width: `${clampedPct}%` }}
            />
          </div>

          {(isOverCap || isNearCap) && (
            <div
              className={`flex items-center gap-1.5 pt-0.5 text-[12px] font-normal ${
                isOverCap ? 'text-[#B4233C] dark:text-rose-300' : 'text-[#9A5B13] dark:text-amber-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOverCap
                  ? `تنبيه: تجاوز الرصيد سقف المحل بمقدار ${formatDZD(store.remainingBalance - store.debtCap)}.`
                  : `تنبيه: اقترب الرصيد من سقف المحل (${Math.round(pct)}%) — المتاح قبل السقف ${formatDZD(availableCap)}.`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Excel-like Debts Table Section */}
      <div className="bg-white dark:bg-[#0D222C] rounded-lg border border-[#DCE7EC] dark:border-[#1E404E] overflow-hidden">
        {/* Clean Table Toolbar */}
        <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEF1] dark:border-[#1D404E]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="font-display text-[13px] font-medium text-[#1E3A4C] dark:text-white whitespace-nowrap">
              جدول الديون ({visibleDebts.length})
            </h3>
            <div className="inline-flex rounded-lg bg-[#F4F8FA] dark:bg-[#0B1D26] border border-[#E2ECEF] dark:border-[#1D3B48] p-0.5">
              <button
                type="button"
                onClick={() => setMonthFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[12px] font-normal transition cursor-pointer whitespace-nowrap ${
                  monthFilter === 'all'
                    ? 'bg-white dark:bg-[#163847] text-[#159B9B] dark:text-[#7DE0E4] border border-[#DCE7EC] dark:border-[#245266]'
                    : 'text-[#5F7B8A] dark:text-[#98B7C2]'
                }`}
              >
                جميع الأشهر
              </button>
              <button
                type="button"
                onClick={() => setMonthFilter('active')}
                className={`px-2.5 py-1 rounded-lg text-[12px] font-normal transition cursor-pointer whitespace-nowrap ${
                  monthFilter === 'active'
                    ? 'bg-white dark:bg-[#163847] text-[#159B9B] dark:text-[#7DE0E4] border border-[#DCE7EC] dark:border-[#245266]'
                    : 'text-[#5F7B8A] dark:text-[#98B7C2]'
                }`}
              >
                {formatMonthArabic(activeMonthKey)}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartAddRow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#159B9B] hover:bg-[#128484] text-white text-[13px] font-medium transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة دين جديد</span>
          </button>
        </div>

        {/* Simple Date & Amount Only Table */}
        <div className="m-table-wrap overflow-x-auto">
          <table className="m-table w-full sm:min-w-[320px] border-collapse text-[14px]">
            <thead>
              <tr className="bg-[#F2F7F9] dark:bg-[#102B36] text-[#2B4B5E] dark:text-[#CBE3EA]">
                <th className="py-2.5 px-3 border-b border-l border-[#DDE8EC] dark:border-[#1E404E] font-medium text-center sm:whitespace-nowrap w-[36%] sm:w-auto">
                  التاريخ
                </th>
                <th className="py-2.5 px-3 border-b border-l border-[#DDE8EC] dark:border-[#1E404E] font-medium text-center sm:whitespace-nowrap w-[37%] sm:w-auto">
                  المبلغ (دج)
                </th>
                <th className="py-2.5 px-2.5 border-b border-[#DDE8EC] dark:border-[#1E404E] font-medium text-center sm:whitespace-nowrap w-[27%] sm:w-[92px]">
                  إجراء
                </th>
              </tr>
            </thead>

            <tbody>
              {/* Inline New Row (Date & Amount Only) */}
              {addingRow && (
                <tr className="bg-[#F0FAF9] dark:bg-[#0E2F34]">
                  <td className="p-2 border-b border-l border-[#CBE5E4] dark:border-[#1F4A4F]">
                    <input
                      type="date"
                      value={newDebtDate}
                      onChange={(e) => setNewDebtDate(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNewDebt();
                        if (e.key === 'Escape') setAddingRow(false);
                      }}
                      className="w-full max-w-[160px] mx-auto block px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#159B9B] text-[13px] text-center text-[#243B53] dark:text-white"
                    />
                  </td>
                  <td className="p-2 border-b border-l border-[#CBE5E4] dark:border-[#1F4A4F]">
                    <input
                      ref={nameInputRef}
                      type="number"
                      min="1"
                      step="any"
                      inputMode="decimal"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNewDebt();
                        if (e.key === 'Escape') setAddingRow(false);
                      }}
                      placeholder="المبلغ"
                      className="w-full max-w-[140px] mx-auto block px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#159B9B] text-[13px] text-center num-tabular text-[#243B53] dark:text-white"
                    />
                  </td>
                  <td className="p-2 border-b border-[#CBE5E4] dark:border-[#1F4A4F] text-center">
                    <div className="inline-flex items-center justify-center gap-1.5 max-sm:gap-0.5">
                      <button
                        type="button"
                        onClick={handleSaveNewDebt}
                        className="m-table-btn w-8 h-8 rounded-lg bg-[#159B9B] hover:bg-[#128484] text-white flex items-center justify-center cursor-pointer"
                        aria-label="حفظ"
                        title="حفظ"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingRow(false)}
                        className="m-table-btn w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-[#DCE7EC] text-[#5F7B8A] flex items-center justify-center cursor-pointer"
                        aria-label="إلغاء"
                        title="إلغاء"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {visibleDebts.length > 0 ? (
                visibleDebts.map((debt) => {
                  const isEditing = editingDebtId === debt.id;
                  const isDeleting = confirmDeleteDebtId === debt.id;

                  if (isEditing) {
                    return (
                      <tr key={debt.id} className="bg-[#F4F9FF] dark:bg-[#10293B]">
                        <td className="p-2 border-b border-l border-[#D6E8FA] dark:border-[#1E3F5B]">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEditDebt(debt);
                              if (e.key === 'Escape') setEditingDebtId(null);
                            }}
                            className="w-full max-w-[160px] mx-auto block px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#5A9BE0] text-[13px] text-center text-[#243B53] dark:text-white"
                          />
                        </td>
                        <td className="p-2 border-b border-l border-[#D6E8FA] dark:border-[#1E3F5B]">
                          <input
                            type="number"
                            min={Math.max(1, debt.paidAmount)}
                            step="any"
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveEditDebt(debt);
                              if (e.key === 'Escape') setEditingDebtId(null);
                            }}
                            className="w-full max-w-[140px] mx-auto block px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#5A9BE0] text-[13px] text-center num-tabular text-[#243B53] dark:text-white"
                          />
                        </td>
                        <td className="p-2 border-b border-[#D6E8FA] dark:border-[#1E3F5B] text-center">
                          <div className="inline-flex items-center justify-center gap-1.5 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleSaveEditDebt(debt)}
                              className="m-table-btn w-8 h-8 rounded-lg bg-[#2B6CB0] text-white flex items-center justify-center cursor-pointer"
                              aria-label="حفظ التعديل"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDebtId(null)}
                              className="m-table-btn w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-[#DCE7EC] text-[#5F7B8A] flex items-center justify-center cursor-pointer"
                              aria-label="إلغاء"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={debt.id}
                      className="bg-white dark:bg-[#0D222C] even:bg-[#FAFDFE] dark:even:bg-[#0B1E27] hover:bg-[#F2F9FA] dark:hover:bg-[#12313E] transition-colors"
                    >
                      {/* التاريخ */}
                      <td className="py-2.5 px-3 border-b border-l border-[#E6EEF1] dark:border-[#1B3946] text-center num-tabular text-[#2B4B5E] dark:text-[#CBE3EA] whitespace-nowrap">
                        <span dir="ltr">{formatSlashDate(debt.originalDate)}</span>
                      </td>

                      {/* المبلغ */}
                      <td className="py-2.5 px-3 border-b border-l border-[#E6EEF1] dark:border-[#1B3946] text-center num-tabular text-[#1E3A4C] dark:text-white whitespace-nowrap">
                        {formatDZD(debt.originalAmount)}
                      </td>

                      {/* تعديل / حذف */}
                      <td className="py-2 px-2 border-b border-[#E6EEF1] dark:border-[#1B3946] text-center whitespace-nowrap">
                        {isDeleting ? (
                          <div className="inline-flex max-sm:flex-col items-center justify-center gap-1 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteDebt(debt.id)}
                              className="m-table-confirm-btn px-2 py-1 rounded-lg bg-[#DC4C64] text-white text-[11px] font-medium cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDebtId(null)}
                              className="m-table-confirm-btn px-2 py-1 rounded-lg bg-[#EEF3F5] dark:bg-slate-700 text-[#4C6B7C] dark:text-slate-200 text-[11px] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-1 max-sm:gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleStartEditDebt(debt)}
                              title="تعديل"
                              aria-label="تعديل"
                              className="m-table-btn w-7 h-7 rounded-lg bg-[#F4F9FF] dark:bg-[#10293B] border border-[#D6E8FA] dark:border-[#1E3F5B] text-[#2B6CB0] dark:text-[#7CC4FA] hover:bg-[#E4F0FD] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDebtId(debt.id)}
                              title="حذف"
                              aria-label="حذف"
                              className="m-table-btn w-7 h-7 rounded-lg bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] dark:border-[#52293D] text-[#B83B6A] dark:text-[#F9A8C6] hover:bg-[#FCE6EE] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                !addingRow && (
                  <tr className="bg-white dark:bg-[#0D222C]">
                    <td
                      colSpan={3}
                      className="py-10 px-4 border-b border-[#E6EEF1] dark:border-[#1B3946] text-center text-[13px] font-light text-[#7A94A3] dark:text-slate-400"
                    >
                      لا توجد سجلات لهذا المحل
                      {monthFilter === 'active' ? ` في شهر ${formatMonthArabic(activeMonthKey)}` : ''}. اضغط على «+ إضافة دين جديد» للبدء.
                    </td>
                  </tr>
                )
              )}
            </tbody>

            <tfoot>
              <tr className="bg-[#F2FAF6] dark:bg-[#0E2F26] text-[#1E3A4C] dark:text-[#D1FAE5]">
                <td className="py-2.5 px-3 border-t border-l border-[#CFEAD9] dark:border-[#1E5040] font-medium text-center">
                  الإجمالي ({visibleDebts.length})
                </td>
                <td className="py-2.5 px-3 border-t border-l border-[#CFEAD9] dark:border-[#1E5040] text-center num-tabular font-medium whitespace-nowrap">
                  {formatDZD(tableTotals.totalAmount)}
                </td>
                <td className="py-2.5 px-2 border-t border-[#CFEAD9] dark:border-[#1E5040] text-center text-[11px] font-light text-[#4C6B7C] dark:text-[#98CAD2]">
                  دج
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Payments History & Multi-Payment Manager Modal */}
      {syncedPayDebt && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white dark:bg-[#0D222C] rounded-t-3xl sm:rounded-3xl border border-[#DCE7EC] dark:border-[#1E404E] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6EEF1] dark:border-[#1D404E]">
              <div className="min-w-0">
                <h3 className="font-display text-[16px] font-medium text-[#1E3A4C] dark:text-white truncate">
                  سداد: {getDebtLabel(syncedPayDebt)}
                </h3>
                <div className="text-[12px] font-light text-[#5F7B8A] dark:text-[#98B7C2] mt-0.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>تاريخ الدين الأصلي: {formatSlashDate(syncedPayDebt.originalDate)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveDebtForPay(null)}
                className="p-1.5 rounded-xl hover:bg-[#F5F9FA] dark:hover:bg-slate-800 text-[#5F7B8A] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Compact Totals */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#F7FAFB] dark:bg-[#0B1D26] border border-[#E6EEF1] dark:border-[#1D3B48]">
                <div className="text-[11px] font-light text-[#5F7B8A]">المجموع</div>
                <div className="num-tabular text-[13px] font-medium text-[#1E3A4C] dark:text-white mt-0.5">
                  {formatDZD(syncedPayDebt.originalAmount)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F2FAF6] dark:bg-[#0C261F] border border-[#D5EEE0] dark:border-[#1C4739]">
                <div className="text-[11px] font-light text-[#2A7B56]">السداد</div>
                <div className="num-tabular text-[13px] font-medium text-[#1E6B47] dark:text-[#6EE7B7] mt-0.5">
                  {formatDZD(syncedPayDebt.paidAmount)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] dark:border-[#52293D]">
                <div className="text-[11px] font-light text-[#9E385D]">الباقي</div>
                <div className="num-tabular text-[13px] font-medium text-[#B83256] dark:text-[#FDA4AF] mt-0.5">
                  {formatDZD(syncedPayDebt.remainingAmount)}
                </div>
              </div>
            </div>

            {/* Add New Payment Form (if remaining > 0) */}
            {syncedPayDebt.remainingAmount > 0.01 && (
              <form
                onSubmit={handleAddPayment}
                className="rounded-2xl bg-[#F4FAF9] dark:bg-[#0E2F34] border border-[#CFE9E7] dark:border-[#1F4A4F] p-3.5 space-y-3"
              >
                <div className="text-[13px] font-medium text-[#0E6464] dark:text-[#7DE0E4] flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  <span>تسجيل دفعة جديدة</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-light text-[#4C6B7C] dark:text-[#A8C6D1] mb-1">
                      مبلغ الدفعة (دج)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max={syncedPayDebt.remainingAmount}
                      step="any"
                      inputMode="decimal"
                      value={addPayAmount}
                      onChange={(e) => setAddPayAmount(e.target.value)}
                      placeholder="المبلغ"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0A1D26] border border-[#9AD8D4] text-[13px] num-tabular text-center text-[#243B53] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-light text-[#4C6B7C] dark:text-[#A8C6D1] mb-1">
                      تاريخ السداد
                    </label>
                    <input
                      type="date"
                      required
                      value={addPayDate}
                      onChange={(e) => setAddPayDate(e.target.value)}
                      className="w-full px-2 py-2 rounded-xl bg-white dark:bg-[#0A1D26] border border-[#9AD8D4] text-[12px] text-center text-[#243B53] dark:text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#159B9B] hover:bg-[#128484] text-white font-display text-[13px] font-medium cursor-pointer"
                >
                  حفظ الدفعة
                </button>
              </form>
            )}

            {/* Previous Payments List (Editable & Deletable) */}
            <div className="space-y-2">
              <div className="text-[13px] font-medium text-[#2B4B5E] dark:text-[#DCEFF5]">
                الدفعات السابقة ({(paymentsByDebt.get(syncedPayDebt.id) ?? []).length})
              </div>
              {(paymentsByDebt.get(syncedPayDebt.id) ?? []).length > 0 ? (
                <div className="divide-y divide-[#EEF3F5] dark:divide-[#1D3B48] border border-[#E6EEF1] dark:border-[#1D3B48] rounded-2xl overflow-hidden">
                  {(paymentsByDebt.get(syncedPayDebt.id) ?? []).map((tx) => {
                    const isEditingTx = editingPayTxId === tx.id;
                    const isConfirmDel = confirmDeletePayTxId === tx.id;

                    if (isEditingTx) {
                      return (
                        <div key={tx.id} className="p-2.5 bg-[#F4F9FF] dark:bg-[#10293B] space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={editPayAmount}
                              onChange={(e) => setEditPayAmount(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#5A9BE0] text-[13px] num-tabular text-center"
                            />
                            <input
                              type="date"
                              value={editPayDate}
                              onChange={(e) => setEditPayDate(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#0A1D26] border border-[#5A9BE0] text-[12px] text-center"
                            />
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSavePaymentEdit(tx.id)}
                              className="flex-1 py-1.5 rounded-lg bg-[#2B6CB0] text-white text-[12px] font-medium cursor-pointer"
                            >
                              حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPayTxId(null)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-[#DCE7EC] text-[12px] text-[#4C6B7C] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={tx.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-[#0D222C]"
                      >
                        <div className="min-w-0">
                          <div className="num-tabular text-[13px] font-medium text-[#1E6B47] dark:text-[#6EE7B7]">
                            {formatDZD(tx.amount)}
                          </div>
                          <div className="num-tabular text-[11px] font-light text-[#6B8796]">
                            <span dir="ltr">{formatSlashDate(tx.date)}</span>
                          </div>
                        </div>

                        {isConfirmDel ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(tx.id)}
                              className="px-2 py-1 rounded-lg bg-[#DC4C64] text-white text-[11px] cursor-pointer"
                            >
                              حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePayTxId(null)}
                              className="px-2 py-1 rounded-lg bg-[#EEF3F5] text-[#4C6B7C] text-[11px] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPayTxId(tx.id);
                                setEditPayAmount(String(tx.amount));
                                setEditPayDate(tx.date);
                              }}
                              title="تعديل الدفعة"
                              className="w-7 h-7 rounded-lg bg-[#F4F9FF] dark:bg-[#10293B] border border-[#D6E8FA] text-[#2B6CB0] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePayTxId(tx.id)}
                              title="حذف الدفعة"
                              className="w-7 h-7 rounded-lg bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] text-[#B83B6A] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[12px] font-light text-[#7A94A3] text-center py-4 rounded-2xl bg-[#F7FAFB] dark:bg-[#0B1D26] border border-dashed border-[#DCE7EC] dark:border-[#1E404E]">
                  لا توجد دفعات سداد مسجلة لهذا الدين بعد.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Store Modal */}
      <StoreFormModal
        open={editStoreOpen}
        editingStore={store}
        onClose={() => setEditStoreOpen(false)}
      />

      {/* Safe Delete Store Confirmation Modal */}
      {deleteStoreConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0D222C] rounded-3xl p-6 border border-[#DCE7EC] dark:border-[#1E404E]">
            <h3 className="font-display text-[16px] font-medium text-[#1E3A4C] dark:text-white mb-2">
              تأكيد حذف المحل
            </h3>
            {store.totalDebts > 0 || store.totalPaid > 0 ? (
              <p className="text-[13px] font-light text-[#B4233C] dark:text-rose-300 leading-relaxed mb-5">
                لحماية سجلاتك المالية، لا يمكن حذف «{store.name}» لأنه يحتوي على ديون أو مدفوعات مسجلة ({formatDZD(store.totalDebts)}).
              </p>
            ) : (
              <p className="text-[13px] font-light text-[#4C6B7C] dark:text-slate-300 leading-relaxed mb-5">
                هل أنت متأكد من حذف «{store.name}»؟ لا يحتوي هذا المحل على أي سجلات مالية.
              </p>
            )}
            <div className="flex gap-2">
              {store.totalDebts === 0 && store.totalPaid === 0 && (
                <button
                  type="button"
                  onClick={handleDeleteStore}
                  className="flex-1 py-2.5 rounded-xl bg-[#DC4C64] hover:bg-[#C13D54] text-white font-display font-medium text-[14px] cursor-pointer"
                >
                  تأكيد الحذف
                </button>
              )}
              <button
                type="button"
                onClick={() => setDeleteStoreConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#F5F9FA] dark:bg-[#14323F] border border-[#DCE7EC] text-[#243B53] dark:text-slate-100 font-display font-normal text-[14px] cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
