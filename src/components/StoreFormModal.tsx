import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORY_IMAGES, STORE_CATEGORIES } from '../lib/constants';
import { createStoreLocal, updateStoreDetailsLocal } from '../lib/localDb';
import { useApp } from '../contexts/AppContext';
import type { Store, StoreCategory } from '../types/finance';

interface Props {
  open: boolean;
  editingStore?: Store | null;
  onClose: () => void;
}

export const StoreFormModal: React.FC<Props> = ({ open, editingStore, onClose }) => {
  const { showToast } = useApp();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<StoreCategory>('vegetables');
  const [debtCap, setDebtCap] = useState('15000');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingStore) {
      setName(editingStore.name);
      setCategory(editingStore.category);
      setDebtCap(String(editingStore.debtCap));
      setOwnerName(editingStore.ownerName || '');
      setPhone(editingStore.phone || '');
      setAddress(editingStore.address || '');
    } else {
      setName('');
      setCategory('vegetables');
      setDebtCap('15000');
      setOwnerName('');
      setPhone('');
      setAddress('');
    }
    setError('');
  }, [open, editingStore]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('يرجى إدخال اسم المحل.');
      return;
    }
    const capNum = Number(debtCap || 0);
    if (!Number.isFinite(capNum) || capNum < 0) {
      setError('سقف الدين يجب أن يكون رقماً موجباً أو صفراً.');
      return;
    }

    setSaving(true);
    try {
      if (editingStore) {
        updateStoreDetailsLocal(editingStore.id, {
          name,
          category,
          debtCap: capNum,
          ownerName,
          phone,
          address,
        });
        showToast('تم تحديث بيانات المحل بنجاح.', 'success');
      } else {
        createStoreLocal({
          name,
          category,
          debtCap: capNum,
          ownerName,
          phone,
          address,
        });
        showToast(`تمت إضافة محل "${name.trim()}" بنجاح.`, 'success');
      }
      onClose();
    } catch {
      setError('تعذّر حفظ بيانات المحل، حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F1E33] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800/60">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {editingStore ? 'تعديل بيانات المحل' : 'إضافة محل جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-xs font-semibold">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-2">
              نوع المحل / الفئة
            </label>
            <div className="grid grid-cols-5 gap-2">
              {STORE_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      if (!editingStore) {
                        setDebtCap(String(cat.defaultCap));
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl border text-[10px] sm:text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[#0D2B54] dark:border-emerald-500 ring-2 ring-[#0D2B54]/15 dark:ring-emerald-500/25 bg-[#0D2B54]/5 dark:bg-emerald-950/40 text-[#0D2B54] dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800/60 bg-slate-50 dark:bg-[#0A1626] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={CATEGORY_IMAGES[cat.id]}
                        alt={cat.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="truncate w-full text-center">{cat.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                اسم المحل *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: محل الخضر - عمي سعيد"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                سقف الدين (DZD) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={debtCap}
                onChange={(e) => setDebtCap(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm font-bold num-tabular text-right text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                اسم صاحب المحل (اختياري)
              </label>
              <input
                type="text"
                maxLength={80}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="مثال: الحاج محمد"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                رقم الهاتف (اختياري)
              </label>
              <input
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0550..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm num-tabular text-right text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-display font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              العنوان (اختياري)
            </label>
            <input
              type="text"
              maxLength={160}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="الحي أو الشارع..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0A1626] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? 'جاري الحفظ...' : editingStore ? 'حفظ التعديلات' : 'إضافة المحل'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 font-display font-bold text-sm cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
