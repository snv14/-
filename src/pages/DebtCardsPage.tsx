import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  FileText,
  RefreshCw,
  Store as StoreIcon,
  User,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  formatDateArabic,
  formatDZD,
  getCapPercentage,
  getCapStatus,
} from '../lib/calculations';
import { getStoreCategoryIcon, getStorePastelTheme } from '../lib/storeTheme';
import { PdfExportModal } from '../components/PdfExportModal';
import type { Store } from '../types/finance';
import { tr } from '../i18n';

type StatusFilter = 'all' | 'open' | 'paid' | 'rolled' | 'external';

interface StoreCardGroup {
  storeId: string;
  storeName: string;
  store?: Store;
  debtsCount: number;
  hasRolledOver: boolean;
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  debtCap: number;
  status: 'paid' | 'partial' | 'unpaid';
}

interface PersonCardGroup {
  personKey: string;
  personName: string;
  debtsCount: number;
  latestDueDate: string;
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  status: 'paid' | 'partial' | 'unpaid';
}

export const DebtCardsPage: React.FC = () => {
  const { debts, externalDebts, stores, navigate, dir } = useApp();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [pdfOpen, setPdfOpen] = useState(false);

  // Build one summary card per store showing its grand total
  const storeGroups = useMemo<StoreCardGroup[]>(() => {
    const storeById = new Map<string, Store>();
    stores.forEach((s) => storeById.set(s.id, s));

    const debtsByStore = new Map<string, { count: number; total: number; paid: number; remaining: number; rolled: boolean; fallbackName: string }>();
    for (const d of debts) {
      const existing = debtsByStore.get(d.storeId) || {
        count: 0,
        total: 0,
        paid: 0,
        remaining: 0,
        rolled: false,
        fallbackName: d.storeName,
      };
      existing.count += 1;
      existing.total += d.originalAmount;
      existing.paid += d.paidAmount;
      existing.remaining += d.remainingAmount;
      if (d.isRolledOver) existing.rolled = true;
      debtsByStore.set(d.storeId, existing);
    }

    const ids = new Set<string>();
    stores.filter((s) => !s.isArchived).forEach((s) => ids.add(s.id));
    debtsByStore.forEach((_, id) => ids.add(id));

    return Array.from(ids)
      .map((storeId): StoreCardGroup => {
        const store = storeById.get(storeId);
        const agg = debtsByStore.get(storeId);
        const totalAmount = agg ? agg.total : store?.totalDebts ?? 0;
        const totalPaid = agg ? agg.paid : store?.totalPaid ?? 0;
        const totalRemaining = agg ? agg.remaining : store?.remainingBalance ?? 0;
        const status: StoreCardGroup['status'] =
          totalRemaining <= 0.01 ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid';

        return {
          storeId,
          storeName: store?.name || agg?.fallbackName || 'محل',
          store,
          debtsCount: agg?.count ?? 0,
          hasRolledOver: agg?.rolled ?? false,
          totalAmount,
          totalPaid,
          totalRemaining,
          debtCap: store?.debtCap ?? 0,
          status,
        };
      })
      .filter((g) => g.debtsCount > 0 || g.totalAmount > 0 || g.totalRemaining > 0)
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }, [stores, debts]);

  // Build one summary card per person (external debts grouped by personName)
  const personGroups = useMemo<PersonCardGroup[]>(() => {
    const map = new Map<string, PersonCardGroup>();
    for (const d of externalDebts) {
      const personKey = d.personName.trim().toLowerCase();
      const existing = map.get(personKey) || {
        personKey,
        personName: d.personName.trim(),
        debtsCount: 0,
        latestDueDate: '',
        totalAmount: 0,
        totalPaid: 0,
        totalRemaining: 0,
        status: 'unpaid' as const,
      };
      existing.debtsCount += 1;
      existing.totalAmount += d.amount;
      existing.totalPaid += d.paidAmount;
      existing.totalRemaining += d.remainingAmount;
      if (d.dueDate && (!existing.latestDueDate || d.dueDate > existing.latestDueDate)) {
        existing.latestDueDate = d.dueDate;
      }
      map.set(personKey, existing);
    }
    return Array.from(map.values())
      .map((g): PersonCardGroup => ({
        ...g,
        status: g.totalRemaining <= 0.01 ? 'paid' : g.totalPaid > 0 ? 'partial' : 'unpaid',
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }, [externalDebts]);

  const filteredStoreGroups = useMemo(() => {
    if (filter === 'external' || entityFilter.startsWith('ext:')) return [];
    return storeGroups.filter((g) => {
      if (entityFilter !== 'all' && g.storeId !== entityFilter) return false;
      if (filter === 'open') return g.status !== 'paid';
      if (filter === 'paid') return g.status === 'paid';
      if (filter === 'rolled') return g.hasRolledOver;
      return true;
    });
  }, [storeGroups, filter, entityFilter]);

  const filteredPersonGroups = useMemo(() => {
    if (filter === 'rolled') return [];
    if (entityFilter !== 'all' && !entityFilter.startsWith('ext:')) return [];
    return personGroups.filter((p) => {
      if (entityFilter.startsWith('ext:') && p.personKey !== entityFilter.slice(4)) {
        return false;
      }
      if (filter === 'open') return p.status !== 'paid';
      if (filter === 'paid') return p.status === 'paid';
      return true;
    });
  }, [personGroups, filter, entityFilter]);

  const counts = useMemo(() => {
    const openStores = storeGroups.filter((g) => g.status !== 'paid').length;
    const paidStores = storeGroups.filter((g) => g.status === 'paid').length;
    const rolledStores = storeGroups.filter((g) => g.hasRolledOver).length;
    const openPeople = personGroups.filter((p) => p.status !== 'paid').length;
    const paidPeople = personGroups.filter((p) => p.status === 'paid').length;
    return {
      all: storeGroups.length + personGroups.length,
      open: openStores + openPeople,
      paid: paidStores + paidPeople,
      rolled: rolledStores,
      external: personGroups.length,
    };
  }, [storeGroups, personGroups]);

  const hasAnyCard = filteredStoreGroups.length > 0 || filteredPersonGroups.length > 0;

  return (
    <div className="space-y-2.5">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row gap-2 lg:items-center justify-between">
        <div className="flex flex-wrap gap-1 p-1 bg-white/80 dark:bg-[#0F1E33] border border-[#D4EBF0] dark:border-[#1C414F] rounded-lg">
          {(
            [
              { id: 'all', label: `${tr('الكل')} (${counts.all})` },
              { id: 'open', label: `${tr('متبقية')} (${counts.open})` },
              { id: 'paid', label: `${tr('مسددة')} (${counts.paid})` },
              { id: 'rolled', label: `${tr('مرحلة')} (${counts.rolled})` },
              { id: 'external', label: tr('الأشخاص ({0})', counts.external) },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1.5 rounded-md text-[12px] font-display font-medium transition whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? tab.id === 'external'
                    ? 'bg-[#28658A] text-white shadow-xs'
                    : 'bg-teal-active text-white shadow-xs'
                  : 'text-[#243B53] dark:text-slate-300 hover:bg-[#EBF6FA] dark:hover:bg-[#143744]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="flex-1 sm:w-52 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1E33] border border-[#C5E4EC] dark:border-slate-800 text-[12px] text-[#243B53] dark:text-white"
          >
            <option value="all">{tr('جميع المحلات والأشخاص')}</option>
            {storeGroups.length > 0 && (
              <optgroup label={tr('المحلات')}>
                {storeGroups.map((g) => (
                  <option key={g.storeId} value={g.storeId}>
                    {g.storeName}
                  </option>
                ))}
              </optgroup>
            )}
            {personGroups.length > 0 && (
              <optgroup label={tr('الأشخاص')}>
                {personGroups.map((p) => (
                  <option key={p.personKey} value={`ext:${p.personKey}`}>
                    {p.personName}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => setPdfOpen(true)}
            className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-display font-medium whitespace-nowrap cursor-pointer shrink-0 shadow-xs"
            title={tr('تصدير PDF / طباعة')}
          >
            <FileText />
            <span>{tr('PDF / طباعة')}</span>
          </button>
        </div>
      </div>

      <PdfExportModal
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        defaultPreset={filter === 'external' || entityFilter.startsWith('ext:') ? 'external' : 'debts'}
        defaultPeriod="all"
        defaultStoreFilter={entityFilter !== 'all' && !entityFilter.startsWith('ext:') ? entityFilter : 'all'}
      />

      {hasAnyCard ? (
        <div className="space-y-3">
          {/* Store Summary Cards — One Compact Card Per Store */}
          {filteredStoreGroups.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5">
                  <StoreIcon className="text-[#159B9B] dark:text-[#5CD6DB]" />
                  <span>{tr('بطاقات المحلات ({0})', filteredStoreGroups.length)}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('stores')}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#159B9B] dark:text-[#66DDE2] hover:underline cursor-pointer"
                >
                  <span>{tr('إدارة المحلات')}</span>
                  <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {filteredStoreGroups.map((group) => {
                  const isPaid = group.status === 'paid';
                  const isPartial = group.status === 'partial';
                  const theme = getStorePastelTheme(group.store?.category || 'other');
                  const CategoryIcon = getStoreCategoryIcon(group.store?.category || 'other');
                  const capPct = group.debtCap > 0 ? getCapPercentage(group.totalRemaining, group.debtCap) : 0;
                  const capStatus = group.debtCap > 0 ? getCapStatus(group.totalRemaining, group.debtCap) : null;

                  return (
                    <div
                      key={group.storeId}
                      className="mockup-card rounded-lg p-2 flex flex-col justify-between gap-1.5 min-w-0"
                    >
                      <div className="space-y-1.5">
                        {/* Store Header */}
                        <div className="flex items-start justify-between gap-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <CategoryIcon className={`${theme.iconColor} shrink-0`} />
                            <div className="min-w-0">
                              <div className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white truncate leading-tight">
                                {group.storeName}
                              </div>
                              <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] flex items-center gap-1 leading-tight">
                                <span>
                                  {group.debtsCount} {group.debtsCount === 1 ? 'سجل' : 'سجلات'}
                                </span>
                                {group.hasRolledOver && (
                                  <span className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-300">
                                    <RefreshCw />
                                    مرحّل
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-normal shrink-0 leading-tight ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isPartial
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {isPaid ? tr('مسدد') : isPartial ? tr('جزئي') : tr('متبقي')}
                          </span>
                        </div>

                        {/* Compact Financial Rows (12px) */}
                        <div className="rounded-md bg-[#F7FBFC] dark:bg-slate-800/60 border border-[#E4F0F4] dark:border-slate-700/60 px-1.5 py-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                            <span className="font-light text-[#4C7E8A] dark:text-[#98CAD2] shrink-0">{tr('المجموع')}</span>
                            <span className="font-medium text-[#0B3B46] dark:text-white num-tabular truncate">
                              {formatDZD(group.totalAmount)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                            <span className="font-light text-emerald-700 dark:text-emerald-300 shrink-0">{tr('المسدد')}</span>
                            <span className="font-medium text-emerald-700 dark:text-emerald-300 num-tabular truncate">
                              {formatDZD(group.totalPaid)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug pt-0.5 border-t border-[#E4F0F4] dark:border-slate-700/60">
                            <span className="font-light text-rose-700 dark:text-rose-300 shrink-0">{tr('الباقي')}</span>
                            <span className="font-medium text-rose-700 dark:text-rose-300 num-tabular truncate">
                              {formatDZD(group.totalRemaining)}
                            </span>
                          </div>
                        </div>

                        {/* Optional Cap Bar */}
                        {group.debtCap > 0 && capStatus && (
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10.5px] font-light text-[#4C7E8A] dark:text-[#98CAD2] leading-none">
                              <span className="truncate">{tr('السقف')}: {formatDZD(group.debtCap)}</span>
                              <span className="num-tabular shrink-0">{capPct.toFixed(0)}%</span>
                            </div>
                            <div className="h-1 rounded-full bg-[#DCEFF3] dark:bg-[#173A47] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${capStatus.barClass}`}
                                style={{ width: `${Math.min(100, capPct)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {group.store && (
                        <button
                          type="button"
                          onClick={() => navigate('store-detail', group.storeId)}
                          className="w-full py-1.5 rounded-lg bg-[#EBF6FA] hover:bg-[#D9EFF5] dark:bg-[#10323F] dark:hover:bg-[#164252] text-[#0B4D59] dark:text-[#CBEBF0] font-display font-medium text-[11.5px] flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <span>{tr('تفاصيل المحل')}</span>
                          <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Person Summary Cards — One Compact Card Per Person */}
          {filteredPersonGroups.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[13px] font-medium text-[#28658A] dark:text-sky-300 flex items-center gap-1.5">
                  <Users />
                  <span>{tr('بطاقات الأشخاص ({0})', filteredPersonGroups.length)}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('external-debts')}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#28658A] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <span>{tr('إدارة الأشخاص والديون')}</span>
                  <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {filteredPersonGroups.map((person) => {
                  const isPaid = person.status === 'paid';
                  const isPartial = person.status === 'partial';

                  return (
                    <div
                      key={person.personKey}
                      className="mockup-card rounded-lg p-2 border-[#C9DDFB] dark:border-sky-900/70 flex flex-col justify-between gap-1.5 min-w-0"
                    >
                      <div className="space-y-1.5">
                        {/* Person Header */}
                        <div className="flex items-start justify-between gap-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <User className="text-[#28658A] dark:text-sky-300 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white truncate leading-tight">
                                {person.personName}
                              </div>
                              <div className="text-[11px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate leading-tight">
                                {person.debtsCount} {person.debtsCount === 1 ? 'سجل' : 'سجلات'}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-normal shrink-0 leading-tight ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isPartial
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-[#E8F2FC] text-[#28658A] dark:bg-sky-950/70 dark:text-sky-200'
                            }`}
                          >
                            {isPaid ? tr('مسدد') : isPartial ? tr('جزئي') : tr('متبقي')}
                          </span>
                        </div>

                        {person.latestDueDate && (
                          <div className="inline-flex items-center gap-1 text-[10.5px] font-light text-[#4C7E8A] dark:text-[#98CAD2] num-tabular leading-none">
                            <Calendar />
                            <span>{formatDateArabic(person.latestDueDate)}</span>
                          </div>
                        )}

                        {/* Compact Financial Rows (12px) */}
                        <div className="rounded-md bg-[#F2F7FD] dark:bg-slate-800/60 border border-[#D8E7F7] dark:border-slate-700/60 px-1.5 py-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                            <span className="font-light text-[#28658A] dark:text-sky-200 shrink-0">{tr('المجموع')}</span>
                            <span className="font-medium text-[#0B3B46] dark:text-white num-tabular truncate">
                              {formatDZD(person.totalAmount)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug">
                            <span className="font-light text-emerald-700 dark:text-emerald-300 shrink-0">{tr('المسدد')}</span>
                            <span className="font-medium text-emerald-700 dark:text-emerald-300 num-tabular truncate">
                              {formatDZD(person.totalPaid)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-[12px] leading-snug pt-0.5 border-t border-[#D8E7F7] dark:border-slate-700/60">
                            <span className="font-light text-rose-700 dark:text-rose-300 shrink-0">{tr('الباقي')}</span>
                            <span className="font-medium text-rose-700 dark:text-rose-300 num-tabular truncate">
                              {formatDZD(person.totalRemaining)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('external-debts')}
                        className="w-full py-1.5 rounded-lg bg-[#E8F2FC] hover:bg-[#D5E8FA] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#28658A] dark:text-sky-200 font-display font-medium text-[11.5px] flex items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <span>{tr('تفاصيل الديون')}</span>
                        <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="mockup-card rounded-lg p-6 border-dashed border border-[#B8E0E8] dark:border-slate-700 text-center">
          <p className="font-display font-medium text-[13px] text-[#0B3B46] dark:text-white mb-1">
            {tr('لا توجد بطاقات ديون في هذا التصنيف')}
          </p>
          <p className="text-[12px] font-light text-[#4C7E8A] dark:text-slate-400">
            {tr('يعرض هذا القسم بطاقة بالمجموع الكلي لكل محل، وبطاقة بالمجموع الكلي لكل شخص.')}
          </p>
        </div>
      )}
    </div>
  );
};
