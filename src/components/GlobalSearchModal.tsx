import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  FileImage,
  Search,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDZD } from '../lib/calculations';
import { getReceiptImageIdb } from '../lib/receiptStore';
import type { AppPage } from '../types/finance';

interface SearchResult {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  amount?: number;
  date?: string;
  page: AppPage;
  storeId?: string;
  receiptId?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const GlobalSearchModal: React.FC = () => {
  const {
    globalSearchOpen,
    closeGlobalSearch,
    stores,
    dailyPurchases,
    transactions,
    debts,
    externalDebts,
    receipts,
    navigate,
    t,
    language,
  } = useApp();

  const [query, setQuery] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (globalSearchOpen) {
      setQuery('');
      setPreviewUrl(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [globalSearchOpen]);

  useEffect(() => {
    if (!globalSearchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGlobalSearch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [globalSearchOpen, closeGlobalSearch]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const list: SearchResult[] = [];
    const push = (r: SearchResult) => {
      if (list.length < 40) list.push(r);
    };

    const match = (...fields: Array<string | number | undefined>) =>
      fields.some((f) => String(f ?? '').toLowerCase().includes(q));

    stores.forEach((s) => {
      if (match(s.name, s.category, s.ownerName, s.address, s.remainingBalance)) {
        push({
          id: `st-${s.id}`,
          group: t.pages.stores,
          title: s.name,
          subtitle: s.address || s.ownerName || `${formatDZD(s.remainingBalance)}`,
          amount: s.remainingBalance,
          page: 'store-detail',
          storeId: s.id,
          icon: Store,
        });
      }
    });

    dailyPurchases.forEach((p) => {
      if (match(p.date, p.date.replace(/-/g, '/'), p.amount)) {
        push({
          id: `dp-${p.id}`,
          group: t.pages['daily-log'],
          title: formatDZD(p.amount),
          subtitle: p.date.replace(/-/g, '/'),
          amount: p.amount,
          date: p.date,
          page: 'daily-log',
          icon: ShoppingCart,
        });
      }
    });

    transactions.forEach((tx) => {
      if (match(tx.description, tx.storeName, tx.notes, tx.amount, tx.date)) {
        push({
          id: `tx-${tx.id}`,
          group: t.recentOperations,
          title: tx.description || tx.storeName || formatDZD(tx.amount),
          subtitle: `${tx.storeName || ''} · ${tx.date.replace(/-/g, '/')}`.trim(),
          amount: tx.amount,
          date: tx.date,
          page: tx.type === 'payment' ? 'payments' : tx.storeId ? 'store-detail' : 'reports',
          storeId: tx.type !== 'payment' && tx.storeId ? tx.storeId : undefined,
          icon: CreditCard,
        });
      }
    });

    debts.forEach((d) => {
      if (
        match(
          d.storeName,
          d.description,
          d.notes,
          d.originalAmount,
          d.remainingAmount,
          d.originalDate,
          d.debtNumber
        )
      ) {
        push({
          id: `db-${d.id}`,
          group: t.pages.debts,
          title: `#${d.debtNumber} · ${d.storeName}`,
          subtitle: d.description || d.originalDate.replace(/-/g, '/'),
          amount: d.remainingAmount,
          date: d.originalDate,
          page: 'debts',
          icon: Wallet,
        });
      }
    });

    externalDebts.forEach((ed) => {
      if (match(ed.personName, ed.debtName, ed.amount, ed.remainingAmount, ed.dueDate)) {
        push({
          id: `ed-${ed.id}`,
          group: t.pages['external-debts'],
          title: ed.personName,
          subtitle: ed.debtName || ed.dueDate.replace(/-/g, '/'),
          amount: ed.remainingAmount,
          date: ed.dueDate,
          page: 'external-debts',
          icon: Users,
        });
      }
    });

    receipts.forEach((rc) => {
      if (match(rc.date, rc.amount, rc.source)) {
        push({
          id: `rc-${rc.id}`,
          group:
            language === 'fr'
              ? 'Archive reçus'
              : language === 'en'
              ? 'Receipt archive'
              : 'أرشيف الفواتير',
          title: `${formatDZD(rc.amount)}`,
          subtitle: rc.date.replace(/-/g, '/'),
          amount: rc.amount,
          date: rc.date,
          page: 'daily-log',
          receiptId: rc.id,
          icon: FileImage,
        });
      }
    });

    return list;
  }, [query, stores, dailyPurchases, transactions, debts, externalDebts, receipts, t, language]);

  if (!globalSearchOpen) return null;

  const handleSelect = async (res: SearchResult) => {
    if (res.receiptId) {
      const img = await getReceiptImageIdb(res.receiptId);
      if (img) {
        setPreviewUrl(img);
        return;
      }
    }
    navigate(res.page, res.storeId ?? null);
    closeGlobalSearch();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-[#0B171B]/50 backdrop-blur-xs p-3 pt-16 sm:pt-20"
      onClick={closeGlobalSearch}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#112228] rounded-2xl border border-[#DCE6E9] dark:border-[#1E3B42] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E8F0F2] dark:border-[#1E3B42]">
          <Search className="w-4.5 h-4.5 text-[#159B9B] shrink-0" strokeWidth={1.7} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPreviewUrl(null);
            }}
            placeholder={t.searchPlaceholder}
            className="flex-1 min-w-0 bg-transparent text-sm text-[#243B53] dark:text-white placeholder:text-[#829AB1] focus:outline-none"
          />
          <button
            type="button"
            onClick={closeGlobalSearch}
            className="p-1.5 rounded-lg text-[#627D98] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {previewUrl ? (
          <div className="p-4 space-y-3">
            <div className="rounded-xl overflow-hidden border border-[#DCE6E9] dark:border-[#1E3B42] bg-[#F5F9FA] dark:bg-[#0B171B] flex items-center justify-center max-h-80">
              <img src={previewUrl} alt="Receipt" className="max-h-80 w-auto object-contain" />
            </div>
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="w-full py-2 rounded-xl bg-[#DDF6F5] dark:bg-[#143B40] text-[#159B9B] text-xs font-medium cursor-pointer"
            >
              {t.back}
            </button>
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {!query.trim() ? (
              <div className="py-10 text-center text-xs font-light text-[#829AB1]">
                {t.searchPlaceholder}
              </div>
            ) : results.length === 0 ? (
              <div className="py-10 text-center text-xs font-light text-[#829AB1]">
                {language === 'fr'
                  ? 'Aucun résultat trouvé.'
                  : language === 'en'
                  ? 'No matching results found.'
                  : 'لا توجد نتائج مطابقة لبحثك.'}
              </div>
            ) : (
              <div className="space-y-1">
                {results.map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => void handleSelect(r)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#F5F9FA] dark:hover:bg-white/5 transition text-start cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#DDF6F5] dark:bg-[#143B40] text-[#159B9B] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" strokeWidth={1.6} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-normal text-[#243B53] dark:text-white truncate">
                            {r.title}
                          </div>
                          <div className="text-[11px] font-light text-[#627D98] dark:text-[#94B0BA] truncate">
                            {r.group} · {r.subtitle}
                          </div>
                        </div>
                      </div>
                      {r.amount !== undefined && (
                        <span className="text-xs font-medium num-tabular text-[#159B9B] shrink-0">
                          {formatDZD(r.amount)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
