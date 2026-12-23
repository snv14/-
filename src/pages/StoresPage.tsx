import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { CATEGORY_MAP, STORE_CATEGORIES } from '../lib/constants';
import { formatDZD, getCapPercentage, getCapStatus } from '../lib/calculations';
import {
  exportFullJsonBackupLocal,
  importFullJsonBackupLocal,
  safeDeleteStoreLocal,
  seedDefaultStoresLocal,
  updateStoreDetailsLocal,
} from '../lib/localDb';
import { getStoreCategoryIcon, getStorePastelTheme } from '../lib/storeTheme';
import { StoreFormModal } from '../components/StoreFormModal';
import type { Store, StoreCategory } from '../types/finance';

export const StoresPage: React.FC = () => {
  const { stores, navigate, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<StoreCategory | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [deletingStore, setDeletingStore] = useState<Store | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [editingCapId, setEditingCapId] = useState<string | null>(null);
  const [capDraft, setCapDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeStores = useMemo(() => stores.filter((s) => !s.isArchived), [stores]);

  const totals = useMemo(
    () => ({
      totalDebts: activeStores.reduce((s, st) => s + st.totalDebts, 0),
      totalPaid: activeStores.reduce((s, st) => s + st.totalPaid, 0),
      totalRemaining: activeStores.reduce((s, st) => s + st.remainingBalance, 0),
    }),
    [activeStores]
  );

  const filteredStores = useMemo(() => {
    return activeStores.filter((s) => {
      if (selectedCat !== 'all' && s.category !== selectedCat) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.ownerName.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q) ||
          (CATEGORY_MAP[s.category]?.label || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeStores, search, selectedCat]);

  const handleSaveCap = (st: Store) => {
    const val = Number(capDraft === '' ? 0 : capDraft);
    if (!Number.isFinite(val) || val < 0) {
      showToast('يرجى إدخال مبلغ سقف صحيح.', 'warning');
      return;
    }
    updateStoreDetailsLocal(st.id, {
      name: st.name,
      category: st.category,
      ownerName: st.ownerName,
      phone: st.phone,
      address: st.address,
      debtCap: val,
      isArchived: st.isArchived,
    });
    setEditingCapId(null);
    showToast(`تم تحديث سقف "${st.name}" إلى ${formatDZD(val)}.`, 'success');
  };

  const handleConfirmDelete = () => {
    if (!deletingStore) return;
    try {
      safeDeleteStoreLocal(deletingStore);
      showToast(`تم حذف "${deletingStore.name}" بأمان.`, 'success');
      setDeletingStore(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر حذف المحل.', 'error');
      setDeletingStore(null);
    }
  };

  const handleSeedDefaults = () => {
    setSeeding(true);
    try {
      const added = seedDefaultStoresLocal();
      if (added > 0) {
        showToast(`تمت إضافة ${added} محل افتراضي بنجاح.`, 'success');
      } else {
        showToast('المحلات الافتراضية موجودة بالفعل.', 'info');
      }
    } catch {
      showToast('تعذّر إضافة المحلات الافتراضية.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleBackupExport = async () => {
    try {
      if (await exportFullJsonBackupLocal()) {
        showToast('تم تحميل النسخة الاحتياطية بنجاح.', 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('تعذّر حفظ الملف، يرجى المحاولة مرة أخرى.', 'error');
    }
  };

  const handleBackupImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      importFullJsonBackupLocal(raw);
      showToast('تمت استعادة البيانات من النسخة الاحتياطية بنجاح.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّر قراءة ملف النسخة الاحتياطية.', 'error');
    }
  };

  return (
    <div className="space-y-2">
      {/* Compact Overall Summary Strip (White, Thin Borders) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-white dark:bg-[#0D222C] border border-[#E2ECEF] dark:border-[#1D404E] p-2 text-center min-w-0">
          <div className="text-[11px] font-light text-[#55707F] dark:text-[#9AB9C4] truncate">
            مجموع الديون
          </div>
          <div className="num-tabular text-[12px] font-medium text-[#1E3A4C] dark:text-white mt-0.5 truncate">
            {formatDZD(totals.totalDebts)}
          </div>
        </div>
        <div className="rounded-lg bg-[#F2FAF6] dark:bg-[#0C261F] border border-[#D5EEE0] dark:border-[#1C4739] p-2 text-center min-w-0">
          <div className="text-[11px] font-light text-[#2A6F4E] dark:text-[#86E6B8] truncate">
            مجموع السداد
          </div>
          <div className="num-tabular text-[12px] font-medium text-[#1E6B47] dark:text-[#6EE7B7] mt-0.5 truncate">
            {formatDZD(totals.totalPaid)}
          </div>
        </div>
        <div className="rounded-lg bg-[#FFF5F8] dark:bg-[#2B1622] border border-[#F7DCE6] dark:border-[#52293D] p-2 text-center min-w-0">
          <div className="text-[11px] font-light text-[#9E385D] dark:text-[#F9A8C6] truncate">
            المتبقي الكلي
          </div>
          <div className="num-tabular text-[12px] font-medium text-[#A6325D] dark:text-[#F9A8C6] mt-0.5 truncate">
            {formatDZD(totals.totalRemaining)}
          </div>
        </div>
      </div>

      {/* Search & Primary Actions Bar */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="text-[#6B8796] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن محل أو نشاط أو صاحب المحل..."
            className="w-full pr-8 pl-3 py-1.5 rounded-lg bg-white dark:bg-[#0D222C] border border-[#DCE7EC] dark:border-[#1E404E] text-[13px] text-[#243B53] dark:text-white placeholder:text-[#8AA0AC] focus:border-[#159B9B] transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleBackupExport}
            title="تحميل نسخة احتياطية"
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D222C] border border-[#DCE7EC] dark:border-[#1E404E] text-[#335163] dark:text-[#CBE3EA] hover:bg-[#F5F9FA] dark:hover:bg-[#14323F] text-[12px] font-normal cursor-pointer"
          >
            <Download />
            <span className="hidden md:inline">نسخ احتياطي</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="استعادة من نسخة احتياطية"
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0D222C] border border-[#DCE7EC] dark:border-[#1E404E] text-[#335163] dark:text-[#CBE3EA] hover:bg-[#F5F9FA] dark:hover:bg-[#14323F] text-[12px] font-normal cursor-pointer"
          >
            <Upload />
            <span className="hidden md:inline">استعادة</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupImport}
            className="hidden"
          />

          {activeStores.length < 10 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDefaults}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F9FF] dark:bg-[#10293B] border border-[#D6E8FA] dark:border-[#1E4360] text-[#2B6CB0] dark:text-[#7CC4FA] text-[12px] font-normal hover:bg-[#E7F2FE] transition cursor-pointer disabled:opacity-60"
            >
              <Sparkles />
              <span>{seeding ? 'جاري الإضافة...' : 'محلات افتراضية'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingStore(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#159B9B] hover:bg-[#128484] text-white text-[12px] font-medium transition cursor-pointer"
          >
            <Plus />
            <span>إضافة محل جديد</span>
          </button>
        </div>
      </div>

      {/* Soft Category Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
        <button
          type="button"
          onClick={() => setSelectedCat('all')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-normal whitespace-nowrap transition cursor-pointer shrink-0 ${
            selectedCat === 'all'
              ? 'bg-[#DDF6F5] dark:bg-[#144346] border-[#9AD8D4] dark:border-[#246E72] text-[#0E6464] dark:text-[#9AF0EC]'
              : 'bg-white dark:bg-[#0D222C] border-[#E2ECEF] dark:border-[#1D404E] text-[#4C6B7C] dark:text-[#B3CED8] hover:bg-[#F5F9FA]'
          }`}
        >
          <LayoutGrid />
          <span>الكل ({activeStores.length})</span>
        </button>

        {STORE_CATEGORIES.map((cat) => {
          const active = selectedCat === cat.id;
          const CatIcon = getStoreCategoryIcon(cat.id);
          const theme = getStorePastelTheme(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(active ? 'all' : cat.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-normal whitespace-nowrap transition cursor-pointer shrink-0 ${
                active
                  ? `${theme.card} ${theme.border} ${theme.accentText}`
                  : 'bg-white dark:bg-[#0D222C] border-[#E2ECEF] dark:border-[#1D404E] text-[#4C6B7C] dark:text-[#B3CED8] hover:bg-[#F5F9FA]'
              }`}
            >
              <CatIcon />
              <span>{cat.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>

      {/* Stores Pastel Cards Grid — Compact 2 Columns on Mobile */}
      {filteredStores.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {filteredStores.map((st, idx) => {
            const pct = getCapPercentage(st.remainingBalance, st.debtCap);
            const clampedPct = Math.min(100, Math.max(0, pct));
            const status = getCapStatus(st.remainingBalance, st.debtCap);
            const catMeta = CATEGORY_MAP[st.category];
            const theme = getStorePastelTheme(st.category, idx);
            const Icon = getStoreCategoryIcon(st.category);
            const available = st.debtCap > 0 ? Math.max(0, st.debtCap - st.remainingBalance) : 0;
            const isOverCap = st.debtCap > 0 && st.remainingBalance > st.debtCap;
            const isNearCap = st.debtCap > 0 && !isOverCap && pct >= 70;

            return (
              <div
                key={st.id}
                onClick={() => {
                  if (editingCapId !== st.id) navigate('store-detail', st.id);
                }}
                className={`group rounded-lg border ${theme.card} ${theme.border} p-2 flex flex-col justify-between gap-1.5 transition-colors hover:border-[#159B9B]/60 cursor-pointer min-w-0`}
              >
                {/* Header: Icon + Name + Compact Edit/Delete */}
                <div className="flex items-start justify-between gap-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon className={`${theme.iconColor} shrink-0`} />
                    <div className="min-w-0">
                      <h3 className="font-display text-[13px] font-medium text-[#1E3A4C] dark:text-white truncate leading-tight">
                        {st.name}
                      </h3>
                      <div className="hidden sm:block text-[11px] font-light text-[#5F7B8A] dark:text-[#98B7C2] truncate leading-tight">
                        {catMeta?.label ?? 'محل'}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStore(st);
                        setModalOpen(true);
                      }}
                      title="تعديل بيانات المحل"
                      aria-label="تعديل بيانات المحل"
                      className="w-6 h-6 rounded-md bg-white/80 dark:bg-[#0D222C]/80 border border-[#DCE7EC] dark:border-[#244756] text-[#4C6B7C] dark:text-[#A8C6D1] hover:text-[#159B9B] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingStore(st)}
                      title="حذف المحل"
                      aria-label="حذف المحل"
                      className="w-6 h-6 rounded-md bg-white/80 dark:bg-[#0D222C]/80 border border-[#F5D8E0] dark:border-[#52293D] text-[#B83B6A] dark:text-[#F9A8C6] hover:bg-[#FFF0F4] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>

                {/* Compact Alert line if near or exceeded cap */}
                {(isOverCap || isNearCap) && (
                  <div
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-normal border truncate ${
                      isOverCap
                        ? 'bg-[#FFF0F2] dark:bg-rose-950/40 border-[#F7CBD3] dark:border-rose-800/60 text-[#B4233C] dark:text-rose-300'
                        : 'bg-[#FFF8EB] dark:bg-amber-950/40 border-[#F6DFB0] dark:border-amber-800/60 text-[#9A5B13] dark:text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="shrink-0" />
                    <span className="truncate">
                      {isOverCap
                        ? `تجاوز ${formatDZD(st.remainingBalance - st.debtCap)}`
                        : `${Math.round(pct)}% · متاح ${formatDZD(available)}`}
                    </span>
                  </div>
                )}

                {/* Compact Financial Rows (12px) */}
                <div className="rounded-md bg-white/85 dark:bg-[#0B1D26] border border-[#E6EEF1] dark:border-[#1D3B48] px-1.5 py-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                    <span className="font-light text-[#637F8E] dark:text-[#98B7C2] shrink-0">الديون</span>
                    <span className="num-tabular font-medium text-[#1E3A4C] dark:text-white truncate">
                      {formatDZD(st.totalDebts)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                    <span className="font-light text-[#2A7B56] dark:text-[#86E6B8] shrink-0">السداد</span>
                    <span className="num-tabular font-medium text-[#1E6B47] dark:text-[#6EE7B7] truncate">
                      {formatDZD(st.totalPaid)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[12px] leading-snug pt-0.5 border-t border-[#EEF3F5] dark:border-[#1D3B48]">
                    <span className="font-light text-[#9E385D] dark:text-[#F9A8C6] shrink-0">المتبقي</span>
                    <span
                      className={`num-tabular font-medium truncate ${
                        st.remainingBalance > 0
                          ? 'text-[#B83256] dark:text-[#FDA4AF]'
                          : 'text-[#1E6B47] dark:text-[#6EE7B7]'
                      }`}
                    >
                      {formatDZD(st.remainingBalance)}
                    </span>
                  </div>
                </div>

                {/* Thin Cap Progress Bar + Inline Cap Edit */}
                <div className="space-y-1">
                  <div className={`h-1 rounded-full ${theme.softBarBg} overflow-hidden`}>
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

                  <div
                    className="flex items-center justify-between gap-1 text-[11px] leading-none"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-light text-[#5F7B8A] dark:text-[#98B7C2] shrink-0">
                      السقف
                      {st.debtCap > 0 && (
                        <span className="mr-1 num-tabular text-[#7A94A3]">
                          {Math.round(pct)}%
                        </span>
                      )}
                    </span>

                    {editingCapId === st.id ? (
                      <div className="inline-flex items-center gap-0.5 min-w-0">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          autoFocus
                          value={capDraft}
                          onChange={(e) => setCapDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveCap(st);
                            if (e.key === 'Escape') setEditingCapId(null);
                          }}
                          className="w-16 px-1 py-0.5 rounded bg-white dark:bg-[#0A1626] border border-[#159B9B] text-[11px] text-[#243B53] dark:text-white text-center num-tabular"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveCap(st)}
                          className="w-5 h-5 rounded bg-[#159B9B] text-white flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="حفظ السقف"
                        >
                          <Check />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCapId(null)}
                          className="w-5 h-5 rounded bg-white dark:bg-slate-800 border border-[#DCE7EC] text-[#5F7B8A] flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="إلغاء"
                        >
                          <X />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCapDraft(String(Math.round(st.debtCap)));
                          setEditingCapId(st.id);
                        }}
                        className={`inline-flex items-center gap-0.5 num-tabular font-medium ${theme.accentText} hover:underline cursor-pointer truncate min-w-0`}
                        title="تعديل سقف الدين"
                      >
                        <span className="truncate">{st.debtCap > 0 ? formatDZD(st.debtCap) : 'غير محدد'}</span>
                        <Pencil className="shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0D222C] rounded-lg p-6 border border-dashed border-[#CBDCE2] dark:border-[#244756] text-center">
          <div className="flex justify-center text-[#2B6CB0] dark:text-[#7CC4FA] mb-1.5">
            <StoreIcon />
          </div>
          <p className="font-display text-[13px] font-medium text-[#243B53] dark:text-slate-100 mb-1">
            لا توجد محلات مطابقة حالياً
          </p>
          <p className="text-[12px] font-light text-[#637F8E] dark:text-slate-400 mb-3">
            أضف محلك الأول أو حمّل قائمة المحلات الافتراضية الجاهزة بضغطة واحدة.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingStore(null);
                setModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#159B9B] hover:bg-[#128484] text-white font-display font-medium text-[12px] cursor-pointer"
            >
              + إضافة محل جديد
            </button>
            <button
              type="button"
              onClick={handleSeedDefaults}
              className="px-3.5 py-2 rounded-lg bg-[#F4F9FF] dark:bg-[#10293B] border border-[#D6E8FA] text-[#2B6CB0] dark:text-[#7CC4FA] font-display font-normal text-[12px] cursor-pointer"
            >
              تحميل المحلات الافتراضية
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Store Modal */}
      <StoreFormModal
        open={modalOpen}
        editingStore={editingStore}
        onClose={() => {
          setModalOpen(false);
          setEditingStore(null);
        }}
      />

      {/* Safe Delete Confirmation Modal */}
      {deletingStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0D222C] rounded-3xl p-6 border border-[#DCE7EC] dark:border-[#1E404E]">
            <h3 className="font-display text-[16px] font-medium text-[#1E3A4C] dark:text-white mb-2">
              تأكيد حذف المحل
            </h3>
            {deletingStore.totalDebts > 0 || deletingStore.totalPaid > 0 ? (
              <p className="text-[13px] font-light text-[#B4233C] dark:text-rose-300 leading-relaxed mb-5">
                لحماية سجلاتك المالية من الحذف غير المقصود، لا يمكن حذف «{deletingStore.name}» لأنه يحتوي على ديون أو مدفوعات مسجلة ({formatDZD(deletingStore.totalDebts)}).
              </p>
            ) : (
              <p className="text-[13px] font-light text-[#4C6B7C] dark:text-slate-300 leading-relaxed mb-5">
                هل أنت متأكد من حذف «{deletingStore.name}»؟ لا يحتوي هذا المحل على أي سجلات مالية.
              </p>
            )}
            <div className="flex gap-2">
              {deletingStore.totalDebts === 0 && deletingStore.totalPaid === 0 && (
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="flex-1 py-2.5 rounded-xl bg-[#DC4C64] hover:bg-[#C13D54] text-white font-display font-medium text-[14px] cursor-pointer"
                >
                  تأكيد الحذف
                </button>
              )}
              <button
                type="button"
                onClick={() => setDeletingStore(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#F5F9FA] dark:bg-[#14323F] border border-[#DCE7EC] dark:border-[#244756] text-[#243B53] dark:text-slate-100 font-display font-normal text-[14px] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
