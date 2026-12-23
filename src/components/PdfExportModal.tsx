import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { printPage } from '../lib/nativeDevice';
import { Eye, FileText, Info, Printer, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  PrintableReportDocument,
  type PdfReportOptions,
  type PdfReportPeriod,
} from './PrintableReportDocument';

export type PdfPreset = 'full' | 'debts' | 'stores' | 'external';

interface PdfExportModalProps {
  open: boolean;
  onClose: () => void;
  defaultPreset?: PdfPreset;
  defaultPeriod?: PdfReportPeriod;
  defaultStoreFilter?: string;
}

function buildPresetOptions(
  preset: PdfPreset,
  defaultPeriod: PdfReportPeriod,
  defaultStoreFilter: string
): PdfReportOptions {
  if (preset === 'debts') {
    return {
      title: 'تقرير الديون والمستحقات',
      period: 'all',
      storeFilter: defaultStoreFilter,
      onlyUnpaidDebts: true,
      includeSummary: true,
      includeStores: false,
      includeStoreDebts: true,
      includeExternalDebts: true,
      includeTransactions: false,
      note: '',
    };
  }
  if (preset === 'stores') {
    return {
      title: 'تقرير المحلات وأرصدة السقف',
      period: defaultPeriod,
      storeFilter: defaultStoreFilter,
      onlyUnpaidDebts: false,
      includeSummary: true,
      includeStores: true,
      includeStoreDebts: true,
      includeExternalDebts: false,
      includeTransactions: false,
      note: '',
    };
  }
  if (preset === 'external') {
    return {
      title: 'تقرير الديون الخارجية',
      period: 'all',
      storeFilter: 'all',
      onlyUnpaidDebts: false,
      includeSummary: false,
      includeStores: false,
      includeStoreDebts: false,
      includeExternalDebts: true,
      includeTransactions: false,
      note: '',
    };
  }
  return {
    title: 'التقرير المالي الشامل وتقرير الديون',
    period: defaultPeriod,
    storeFilter: defaultStoreFilter,
    onlyUnpaidDebts: false,
    includeSummary: true,
    includeStores: true,
    includeStoreDebts: true,
    includeExternalDebts: true,
    includeTransactions: true,
    note: '',
  };
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  open,
  onClose,
  defaultPreset = 'full',
  defaultPeriod = 'monthly',
  defaultStoreFilter = 'all',
}) => {
  const {
    profile,
    stores,
    debts,
    externalDebts,
    monthlyDebts,
    dailyPurchases,
    otherIncomes,
    budgets,
    rollovers,
    transactions,
    activeMonthKey,
    summary,
    showToast,
  } = useApp();

  const [options, setOptions] = useState<PdfReportOptions>(() =>
    buildPresetOptions(defaultPreset, defaultPeriod, defaultStoreFilter)
  );
  const [mobileTab, setMobileTab] = useState<'options' | 'preview'>('preview');

  useEffect(() => {
    if (open) {
      setOptions(buildPresetOptions(defaultPreset, defaultPeriod, defaultStoreFilter));
      setMobileTab('preview');
    }
  }, [open, defaultPreset, defaultPeriod, defaultStoreFilter]);

  // Clean up printing class if modal unmounts
  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-pdf-report');
    };
  }, []);

  if (!open) return null;

  const hasAnySection =
    options.includeSummary ||
    options.includeStores ||
    options.includeStoreDebts ||
    options.includeExternalDebts ||
    options.includeTransactions;

  const handlePrintNow = () => {
    if (!hasAnySection) {
      showToast('يرجى تحديد قسم واحد على الأقل قبل التصدير.', 'warning');
      return;
    }

    document.body.classList.add('printing-pdf-report');

    const cleanup = () => {
      document.body.classList.remove('printing-pdf-report');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.setTimeout(async () => {
      try {
        await printPage();
      } catch (err) {
        console.error(err);
        showToast('تعذّر فتح نافذة الطباعة.', 'error');
      }
      // Safety cleanup in case browser doesn't fire afterprint in iframe
      window.setTimeout(cleanup, 1500);
    }, 80);
  };

  const applyPreset = (preset: PdfPreset) => {
    setOptions((prev) => ({
      ...buildPresetOptions(preset, defaultPeriod, defaultStoreFilter),
      note: prev.note,
    }));
  };

  const docNode = (
    <PrintableReportDocument
      profile={profile}
      stores={stores}
      debts={debts}
      externalDebts={externalDebts}
      monthlyDebts={monthlyDebts}
      dailyPurchases={dailyPurchases}
      otherIncomes={otherIncomes}
      budgets={budgets}
      rollovers={rollovers}
      transactions={transactions}
      activeMonthKey={activeMonthKey}
      salary={summary.salary}
      options={options}
    />
  );

  return (
    <>
      {/* Screen Interactive Preview & Customization Modal */}
      <div
        className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-[#0F1E33] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-6xl h-[96dvh] sm:h-[92vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Top Bar */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-l from-[#063940] to-[#123D73] text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                  تصدير التقرير بصيغة PDF أو طباعته
                </h2>
                <p className="text-[11px] text-emerald-100/85 truncate">
                  معاينة A4 فورية باللغة العربية وتنسيق جاهز للطباعة
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/15 transition cursor-pointer shrink-0"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Tab Switcher */}
          <div className="lg:hidden grid grid-cols-2 gap-1 p-2 bg-slate-100 dark:bg-[#07111F] border-b border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`py-2 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileTab === 'preview'
                  ? 'bg-white dark:bg-[#0F1E33] text-[#0D2B54] dark:text-emerald-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Eye className="w-4 h-4" />
              معاينة الورقة (A4)
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('options')}
              className={`py-2 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileTab === 'options'
                  ? 'bg-white dark:bg-[#0F1E33] text-[#0D2B54] dark:text-emerald-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              تخصيص المحتوى
            </button>
          </div>

          {/* Body Split: Controls + Live A4 Preview */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Controls Column */}
            <aside
              className={`${
                mobileTab === 'options' ? 'flex' : 'hidden'
              } lg:flex lg:w-80 shrink-0 flex-col border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#081A1E] overflow-y-auto p-4 space-y-4`}
            >
              {/* Quick Presets */}
              <div>
                <div className="text-xs font-display font-extrabold text-slate-700 dark:text-slate-200 mb-2">
                  قوالب سريعة
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'full', label: 'تقرير شامل' },
                      { id: 'debts', label: 'الديون المتبقية' },
                      { id: 'stores', label: 'ملخص المحلات' },
                      { id: 'external', label: 'ديون خارجية' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E33] hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  عنوان التقرير
                </label>
                <input
                  type="text"
                  value={options.title}
                  onChange={(e) => setOptions((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E33] text-xs font-semibold text-slate-900 dark:text-white"
                  placeholder="التقرير المالي الشامل"
                />
              </div>

              {/* Period & Store */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    النطاق الزمني
                  </label>
                  <select
                    value={options.period}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        period: e.target.value as PdfReportPeriod,
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E33] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="all">كل الفترات</option>
                    <option value="daily">اليوم</option>
                    <option value="weekly">آخر 7 أيام</option>
                    <option value="monthly">الشهر الحالي</option>
                    <option value="yearly">السنة الحالية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    تصفية المحل
                  </label>
                  <select
                    value={options.storeFilter}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, storeFilter: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E33] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="all">كل المحلات</option>
                    {stores
                      .filter((s) => !s.isArchived)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.icon} {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Included Sections */}
              <div>
                <div className="text-xs font-display font-extrabold text-slate-700 dark:text-slate-200 mb-2">
                  الأقسام المضمنة
                </div>
                <div className="space-y-1.5">
                  {(
                    [
                      { key: 'includeSummary', label: 'الملخص المالي والميزانية' },
                      { key: 'includeStores', label: 'جدول المحلات وأرصدة السقف' },
                      { key: 'includeStoreDebts', label: 'تفاصيل ديون المحلات' },
                      { key: 'includeExternalDebts', label: 'سجل الديون الخارجية' },
                      { key: 'includeTransactions', label: 'سجل العمليات' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-[#0F1E33] border border-slate-200/80 dark:border-slate-800/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer hover:border-emerald-400"
                    >
                      <input
                        type="checkbox"
                        checked={options[item.key]}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Unpaid Filter */}
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 text-xs font-bold text-rose-800 dark:text-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.onlyUnpaidDebts}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, onlyUnpaidDebts: e.target.checked }))
                  }
                  className="w-4 h-4 accent-rose-600 rounded cursor-pointer"
                />
                <span>إظهار الديون غير المسددة فقط</span>
              </label>

              {/* Optional Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظة أسفل التقرير (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={options.note}
                  onChange={(e) => setOptions((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="مثال: يرجى مراجعة الأرصدة قبل موعد الراتب..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1E33] text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>

              {/* Save as PDF Tip */}
              <div className="flex items-start gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60 p-3 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
                <span>
                  لحفظ ملف PDF، اضغط على «حفظ PDF / طباعة» ثم اختر{' '}
                  <strong>حفظ بتنسيق PDF</strong> من خانة الطابعة.
                </span>
              </div>
            </aside>

            {/* Live A4 Paper Preview */}
            <div
              className={`${
                mobileTab === 'preview' ? 'flex' : 'hidden'
              } lg:flex flex-1 min-w-0 bg-slate-200/80 dark:bg-slate-950 overflow-y-auto p-2 sm:p-6 justify-center items-start`}
            >
              <div className="w-full max-w-[794px] bg-white rounded-xl shadow-xl border border-slate-300/80 p-3.5 sm:p-8">
                {docNode}
              </div>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1E33] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>حجم الورقة: A4 عمودي · تنسيق عربي RTL مع دعم الصفحات المتعددة</span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-display font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/40 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handlePrintNow}
                className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-display font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                حفظ PDF / طباعة
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Body-Level Print Portal (isolated from dark mode & overflow containers) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="pdf-print-portal" aria-hidden="true">
            {docNode}
          </div>,
          document.body
        )}
    </>
  );
};
