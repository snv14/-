import React from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppPage } from '../types/finance';

interface ExcelSheetTabsProps {
  activePage: 'daily-log' | 'payments' | 'external-debts' | 'reports';
  onQuickAdd?: () => void;
  quickAddLabel?: string;
}

const SHEETS: Array<{ id: AppPage; label: string }> = [
  { id: 'daily-log', label: 'المشتريات اليومية' },
  { id: 'payments', label: 'السداد' },
  { id: 'external-debts', label: 'الديون الخارجية' },
  { id: 'reports', label: 'التقارير' },
];

export const ExcelSheetTabs: React.FC<ExcelSheetTabsProps> = ({
  activePage,
  onQuickAdd,
  quickAddLabel = 'سطر جديد',
}) => {
  const { navigate } = useApp();

  return (
    <div className="no-print flex items-stretch justify-between gap-2 bg-[#E6EBEF] dark:bg-[#0B1726] border-t border-[#CBD5E1] dark:border-[#26364C] px-2 pt-1.5 overflow-x-auto">
      <div className="flex items-end gap-1 min-w-0">
        {SHEETS.map((sheet) => {
          const isActive = sheet.id === activePage;
          return (
            <button
              key={sheet.id}
              type="button"
              onClick={() => navigate(sheet.id)}
              className={`px-3 py-1.5 text-[11px] sm:text-xs font-display font-bold whitespace-nowrap transition cursor-pointer rounded-t-lg border-x border-t ${
                isActive
                  ? 'bg-white dark:bg-[#0F1E33] text-[#107C41] dark:text-emerald-400 border-[#CBD5E1] dark:border-[#2A3B52] border-b-2 border-b-[#107C41] dark:border-b-emerald-400 -mb-px shadow-2xs'
                  : 'bg-[#DDE4EA]/70 dark:bg-[#132236] text-slate-600 dark:text-slate-400 border-transparent hover:bg-white/70 dark:hover:bg-[#1A2C44] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sheet.label}
            </button>
          );
        })}
      </div>

      {onQuickAdd && (
        <button
          type="button"
          onClick={onQuickAdd}
          className="inline-flex items-center gap-1 px-2.5 py-1 mb-1 rounded-md bg-[#107C41] hover:bg-[#0E6A37] text-white text-[11px] font-display font-bold whitespace-nowrap shrink-0 cursor-pointer transition"
          title={quickAddLabel}
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{quickAddLabel}</span>
        </button>
      )}
    </div>
  );
};
