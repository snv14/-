import React, { useState } from 'react';
import {
  Clock,
  CreditCard,
  RotateCcw,
  ShoppingCart,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDZD } from '../lib/calculations';
import {
  emptyTrashLocal,
  permanentlyDeleteTrashItemLocal,
  restoreTrashItemLocal,
} from '../lib/localDb';
import type { TrashEntityType } from '../types/finance';

function formatDeletedAt(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const datePart = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const timePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
      2,
      '0'
    )}`;
    return `${datePart} · ${timePart}`;
  } catch {
    return iso;
  }
}

export const TrashPage: React.FC = () => {
  const { trash, t, language, showToast } = useApp();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const typeMeta = (type: TrashEntityType) => {
    const labels: Record<TrashEntityType, { ar: string; fr: string; en: string }> = {
      daily_purchase: { ar: 'شراء يومي', fr: 'Achat quotidien', en: 'Daily purchase' },
      transaction: { ar: 'عملية مالية', fr: 'Opération', en: 'Transaction' },
      debt: { ar: 'بطاقة دين', fr: 'Carte de dette', en: 'Debt card' },
      external_debt: { ar: 'دين خارجي', fr: 'Dette externe', en: 'External debt' },
      monthly_debt: { ar: 'دين شهري', fr: 'Dette mensuelle', en: 'Monthly debt' },
      other_income: { ar: 'إيراد إضافي', fr: 'Autre revenu', en: 'Other income' },
    };
    const label = labels[type]?.[language] || labels[type].ar;
    switch (type) {
      case 'daily_purchase':
        return { label, Icon: ShoppingCart, cls: 'bg-[#DDF6F5] text-[#159B9B] dark:bg-[#12383D] dark:text-[#6EE7DF]' };
      case 'transaction':
        return { label, Icon: CreditCard, cls: 'bg-[#E6F4FE] text-[#28658A] dark:bg-[#123045] dark:text-[#7DD3FC]' };
      case 'debt':
        return { label, Icon: Wallet, cls: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#3A280A] dark:text-[#FCD34D]' };
      case 'monthly_debt':
        return { label, Icon: Wallet, cls: 'bg-[#EDE7FA] text-[#5B21B6] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]' };
      case 'other_income':
        return { label, Icon: Wallet, cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' };
      case 'external_debt':
      default:
        return { label, Icon: Users, cls: 'bg-[#FDE8E8] text-[#E5484D] dark:bg-[#3D1518] dark:text-[#FCA5A5]' };
    }
  };

  const handleRestore = (id: string) => {
    try {
      restoreTrashItemLocal(id);
      setConfirmDeleteId(null);
      showToast(
        language === 'fr'
          ? 'Élément restauré avec succès.'
          : language === 'en'
          ? 'Item restored successfully.'
          : 'تمت استعادة العنصر وتحديث الأرصدة بنجاح.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذّرت استعادة العنصر.', 'error');
    }
  };

  const handlePermanentDelete = (id: string) => {
    permanentlyDeleteTrashItemLocal(id);
    setConfirmDeleteId(null);
    showToast(
      language === 'fr'
        ? 'Élément supprimé définitivement.'
        : language === 'en'
        ? 'Item permanently deleted.'
        : 'تم الحذف النهائي بنجاح.',
      'info'
    );
  };

  const handleEmptyAll = () => {
    emptyTrashLocal();
    setConfirmEmptyAll(false);
    setConfirmDeleteId(null);
    showToast(
      language === 'fr'
        ? 'Corbeille vidée.'
        : language === 'en'
        ? 'Trash bin emptied.'
        : 'تم إفراغ سلة المحذوفات.',
      'info'
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-2">
      <div className="mockup-card rounded-lg p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Trash2 className="text-[#159B9B] dark:text-[#6EE7DF] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[13px] font-medium text-[#243B53] dark:text-white truncate">
              {t.trashTitle}
            </h2>
            <p className="text-[11px] font-light text-[#627D98] dark:text-[#94B0BA] num-tabular">
              {trash.length}{' '}
              {language === 'fr' ? 'élément(s)' : language === 'en' ? 'item(s)' : 'عنصر محفوظ'}
            </p>
          </div>
        </div>

        {trash.length > 0 && !confirmEmptyAll && (
          <button
            type="button"
            onClick={() => setConfirmEmptyAll(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FEE2E2] dark:bg-rose-950/50 text-[#E5484D] dark:text-rose-300 text-xs font-medium hover:bg-[#FECACA] transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            {t.emptyTrash}
          </button>
        )}
      </div>

      {confirmEmptyAll && (
        <div className="rounded-lg bg-[#FEF2F2] dark:bg-rose-950/40 border border-[#FECACA] dark:border-rose-900 p-2 space-y-2">
          <p className="text-[12px] text-[#991B1B] dark:text-rose-200 leading-relaxed">
            {language === 'fr'
              ? 'Voulez-vous vraiment vider toute la corbeille ? Cette action est irréversible.'
              : language === 'en'
              ? 'Permanently delete all items in the trash bin? This cannot be undone.'
              : 'هل أنت متأكد من إفراغ سلة المحذوفات بالكامل؟ لا يمكن التراجع عن هذا الإجراء.'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleEmptyAll}
              className="px-3 py-1.5 rounded-lg bg-[#E5484D] hover:bg-rose-700 text-white text-[12px] font-medium cursor-pointer"
            >
              {t.confirm}
            </button>
            <button
              type="button"
              onClick={() => setConfirmEmptyAll(false)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#112228] border border-slate-200 dark:border-slate-700 text-[12px] text-[#243B53] dark:text-slate-200 cursor-pointer"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {trash.length === 0 ? (
        <div className="mockup-card rounded-lg p-6 text-center space-y-1.5">
          <div className="flex justify-center text-[#829AB1]">
            <Trash2 />
          </div>
          <p className="text-[12px] font-normal text-[#486581] dark:text-[#A9C2CA]">{t.trashEmpty}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {trash.map((item) => {
            const meta = typeMeta(item.entityType);
            const Icon = meta.Icon;
            const isConfirming = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className="mockup-card rounded-lg p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Icon className="mt-1 text-[#159B9B] dark:text-[#6EE7DF] shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#243B53] dark:text-white truncate">
                        {item.label}
                      </span>
                      <span className="text-[11px] font-light text-[#627D98] dark:text-[#94B0BA]">
                        · {meta.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] font-light text-[#627D98] dark:text-[#94B0BA]">
                      <span className="num-tabular font-normal text-[#243B53] dark:text-[#E6F1F3]">
                        {formatDZD(item.amount)}
                      </span>
                      <span className="num-tabular" dir="ltr">
                        {item.date.replace(/-/g, '/')}
                      </span>
                      <span className="inline-flex items-center gap-1 num-tabular">
                        <Clock className="w-4 h-4" />
                        {formatDeletedAt(item.deletedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {isConfirming ? (
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handlePermanentDelete(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#E5484D] text-white text-xs font-medium cursor-pointer"
                    >
                      {t.confirm}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs text-[#243B53] dark:text-slate-200 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleRestore(item.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#DDF6F5] dark:bg-[#12383D] text-[#159B9B] dark:text-[#6EE7DF] text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      {t.restore}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FEE2E2]/80 dark:bg-rose-950/40 text-[#E5484D] dark:text-rose-300 text-xs font-medium hover:bg-[#FECACA] cursor-pointer"
                      aria-label={t.deleteForever}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">{t.deleteForever}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
