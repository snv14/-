import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  BarChart2,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleArrowUp,
  Clock,
  FileText,
  Handshake,
  Home,
  Mic,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Store,
  Wallet,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useApp } from '../contexts/AppContext';
import {
  formatDZD,
  formatMonthArabic,
  getCapPercentage,
  getCapStatus,
  getNextMonthKey,
  getPrevMonthKey,
} from '../lib/calculations';
import { CATEGORY_MAP } from '../lib/constants';
import { UserAvatar } from '../components/UserAvatar';
import { MizaniyatiLogo } from '../components/MizaniyatiLogo';
import { PdfExportModal } from '../components/PdfExportModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { tr } from '../i18n';

const CATEGORY_DONUT_COLORS = [
  '#2563EB', // Blue
  '#10B981', // Emerald Green
  '#F59E0B', // Amber Orange
  '#7C3AED', // Purple
  '#0EA5A4', // Teal
  '#EC4899', // Pink
];

export const DashboardPage: React.FC = () => {
  const {
    profile,
    stores,
    debts,
    transactions,
    activeMonthKey,
    setActiveMonthKey,
    summary,
    navigate,
    openTxModal,
    openVoice,
    voiceEnabled,
    t,
    dir,
    language,
  } = useApp();

  const [pdfOpen, setPdfOpen] = useState(false);

  // Real store category lookup
  const storeCategoryById = useMemo(() => {
    const map = new Map<string, string>();
    stores.forEach((s) => {
      map.set(s.id, CATEGORY_MAP[s.category]?.label || 'أخرى');
    });
    return map;
  }, [stores]);

  // Real Donut chart distribution by store category for active month
  const expenseByCategory = useMemo(() => {
    const monthSpending = transactions.filter(
      (tx) => tx.monthKey === activeMonthKey && (tx.type === 'debt' || tx.type === 'cash_expense')
    );
    const totals = new Map<string, number>();

    monthSpending.forEach((tx) => {
      let label = 'أخرى';
      if (tx.storeId && storeCategoryById.has(tx.storeId)) {
        label = storeCategoryById.get(tx.storeId)!;
      } else if (tx.type === 'cash_expense') {
        label = 'مصاريف نقدية';
      }
      totals.set(label, (totals.get(label) || 0) + tx.amount);
    });

    const sorted = Array.from(totals.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);

    const grandTotal = sorted.reduce((s, x) => s + x.value, 0);

    return {
      total: grandTotal,
      slices: sorted.slice(0, 6).map((item, idx) => ({
        ...item,
        color: CATEGORY_DONUT_COLORS[idx % CATEGORY_DONUT_COLORS.length],
        percent: grandTotal > 0 ? Math.round((item.value / grandTotal) * 100) : 0,
      })),
    };
  }, [transactions, activeMonthKey, storeCategoryById]);

  // Latest 4 real transactions for "آخر العمليات"
  const latestFour = useMemo(() => transactions.slice(0, 4), [transactions]);

  const getCategoryIcon = (type: string) => {
    if (type === 'payment') {
      return <Wallet className="text-[#10B981] shrink-0" />;
    }
    if (type === 'cash_expense') {
      return <Home className="text-[#0284C7] shrink-0" />;
    }
    return <ShoppingCart className="text-[#2563EB] shrink-0" />;
  };

  return (
    <div className="space-y-2.5">
      {/* Centered Brand Header */}
      <div className="flex flex-col items-center justify-center text-center pt-0.5 pb-0.5">
        <div className="inline-flex items-center justify-center gap-2 sm:gap-3">
          <div>
            <h1 className="font-display text-[20px] sm:text-[23px] font-medium text-[#0B6B7C] dark:text-[#78E2E6] tracking-tight leading-tight">
              {t.appName}
            </h1>
            <p className="text-[11px] font-light text-[#0C4F5C] dark:text-[#A9DFE5]">
              {t.tagline}
            </p>
          </div>
          <MizaniyatiLogo className="w-11 h-10 sm:w-14 sm:h-12 shrink-0" />
        </div>
      </div>

      {/* Greeting & Month Selector Strip */}
      <div className="mockup-card rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('profile')}
          className="inline-flex items-center gap-2.5 sm:gap-3 cursor-pointer group min-w-0"
          aria-label={t.pages.profile}
        >
          <span className="rounded-full ring-2 ring-[#0E8490]/40 shrink-0 transition-transform group-hover:scale-105 overflow-hidden">
            <UserAvatar
              avatarId={profile?.avatarId}
              photo={profile?.avatarPhoto}
              name={profile?.fullName}
              size="md"
            />
          </span>
          <span className="text-start min-w-0">
            <span className="block text-[12px] font-light text-[#3C717D] dark:text-[#98CAD2] leading-tight">
              {t.welcome}
            </span>
            <span className="block font-display text-[15px] font-medium text-[#0B3B46] dark:text-white truncate">
              {profile?.fullName || tr('ميزانيتي')}
            </span>
          </span>
          <ChevronDown className="w-4 h-4 text-[#0B6B7C] dark:text-[#78E2E6] shrink-0" />
        </button>

        {/* Active Month Switcher Pill */}
        <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-full bg-white/90 dark:bg-[#081F28] border border-[#BDE4EC] dark:border-[#1E4A59] shrink-0">
          <button
            type="button"
            onClick={() => setActiveMonthKey(getPrevMonthKey(activeMonthKey))}
            className="w-7 h-7 rounded-full hover:bg-[#E1F4F7] dark:hover:bg-white/10 text-[#0B6B7C] dark:text-[#78E2E6] flex items-center justify-center cursor-pointer"
            aria-label={tr('الشهر السابق')}
            title={tr('الشهر السابق')}
          >
            {dir === 'rtl' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <div className="inline-flex items-center gap-1.5 px-1.5 text-xs sm:text-sm font-display font-bold text-[#0B3B46] dark:text-white whitespace-nowrap">
            <Calendar className="w-4 h-4 text-[#0B6B7C] dark:text-[#78E2E6] shrink-0" />
            <span>{formatMonthArabic(activeMonthKey)}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveMonthKey(getNextMonthKey(activeMonthKey))}
            className="w-7 h-7 rounded-full hover:bg-[#E1F4F7] dark:hover:bg-white/10 text-[#0B6B7C] dark:text-[#78E2E6] flex items-center justify-center cursor-pointer"
            aria-label={tr('الشهر التالي')}
            title={tr('الشهر التالي')}
          >
            {dir === 'rtl' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Primary Salary & Remaining Balance Pair (no duplication) */}
      <div className="grid grid-cols-2 gap-2">
        {/* 1. الراتب الشهري */}
        <button
          type="button"
          onClick={() => navigate('budget')}
          className="rounded-lg bg-[#E3F9F6] hover:bg-[#D5F4EF] dark:bg-[#0B2D31] dark:hover:bg-[#103D42] border border-[#A5E8DF] dark:border-[#1D5A5C] p-2.5 text-center transition cursor-pointer"
        >
          <div className="flex items-center justify-center gap-1.5 text-[#0E8490] dark:text-[#5EEAD4]">
            <Banknote className="w-4 h-4 shrink-0" />
            <span className="font-display text-[12px] sm:text-[13px] font-medium text-[#0B594F] dark:text-[#A7F3D0] truncate">
              {tr('الراتب الشهري')}
            </span>
          </div>
          <div className="num-tabular text-[15px] sm:text-[17px] font-bold text-[#0B3B46] dark:text-white mt-1 truncate">
            {formatDZD(summary.salary)}
          </div>
        </button>

        {/* 2. الرصيد الباقي */}
        <button
          type="button"
          onClick={() => navigate('budget')}
          className={`rounded-lg border p-2.5 text-center transition cursor-pointer ${
            summary.netAfterAllDebts < 0
              ? 'bg-rose-50 hover:bg-rose-100/80 dark:bg-rose-950/35 dark:hover:bg-rose-950/50 border-rose-200 dark:border-rose-800/70'
              : 'bg-[#E6F8EE] hover:bg-[#D7F3E4] dark:bg-[#0A2C22] dark:hover:bg-[#0F3C2F] border-[#AAE8C6] dark:border-[#1E5B3E]'
          }`}
        >
          <div
            className={`flex items-center justify-center gap-1.5 ${
              summary.netAfterAllDebts < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-[#059669] dark:text-[#34D399]'
            }`}
          >
            <CircleArrowUp className="w-4 h-4 shrink-0" />
            <span
              className={`font-display text-[12px] sm:text-[13px] font-medium truncate ${
                summary.netAfterAllDebts < 0
                  ? 'text-rose-800 dark:text-rose-200'
                  : 'text-[#0B5B3B] dark:text-[#A7F3D0]'
              }`}
            >
              {tr('الرصيد الباقي')}
            </span>
          </div>
          <div
            className={`num-tabular text-[15px] sm:text-[17px] font-bold mt-1 truncate ${
              summary.netAfterAllDebts < 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-[#047857] dark:text-[#6EE7B7]'
            }`}
          >
            {formatDZD(summary.netAfterAllDebts)}
          </div>
          <div className="text-[10px] font-light text-[#0B5B3B]/75 dark:text-[#A7F3D0]/75 mt-0.5 truncate">
            {tr('الراتب − المجموع الكلي')}
          </div>
        </button>
      </div>

      {/* 4 Breakdown Cards: الديون الخارجية | المشتريات | ديون الشهر | المحلات */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {/* 3. الديون الخارجية (مستقلة عن الراتب) */}
        <div className="rounded-lg bg-[#FFF3E6] dark:bg-[#2F1E10] border border-[#FCD3AE] dark:border-[#6B3E1C] p-2 text-center flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-center gap-1 text-[#EA580C] dark:text-[#FB923C]">
              <Handshake className="w-4 h-4 shrink-0" />
              <span className="font-display text-[12px] font-medium text-[#9A3412] dark:text-[#FED7AA] truncate">
                {tr('الديون الخارجية')}
              </span>
            </div>
            <div className="num-tabular text-[13px] sm:text-[15px] font-bold text-[#C2410C] dark:text-[#FDBA74] mt-1 truncate">
              {formatDZD(summary.externalRemainingAll)}
            </div>
            <div className="text-[10px] font-light text-[#9A3412]/75 dark:text-[#FED7AA]/75 mt-0.5 truncate">
              {tr('مستقلة عن الراتب')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('external-debts')}
            className="mt-1.5 w-full py-1 rounded-md bg-[#FFE2C6]/85 hover:bg-[#FFD4AA] dark:bg-[#492C14] dark:hover:bg-[#5F391A] text-[#9A3412] dark:text-[#FED7AA] border border-[#F6BE88] dark:border-[#7B4820] text-[11px] font-normal inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <span>{t.viewDetails}</span>
            <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        </div>

        {/* 4. المشتريات */}
        <div className="rounded-lg bg-[#E8F4FE] dark:bg-[#0D273A] border border-[#B2D9F9] dark:border-[#1E4F73] p-2 text-center flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-center gap-1 text-[#0284C7] dark:text-[#38BDF8]">
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span className="font-display text-[12px] font-medium text-[#0C4A6E] dark:text-[#BAE6FD] truncate">
                {tr('المشتريات')}
              </span>
            </div>
            <div className="num-tabular text-[13px] sm:text-[15px] font-bold text-[#0369A1] dark:text-[#7DD3FC] mt-1 truncate">
              {formatDZD(summary.monthDailyPurchasesTotal)}
            </div>
            <div className="text-[10px] font-light text-[#0C4A6E]/75 dark:text-[#BAE6FD]/75 mt-0.5 truncate">
              {tr('مشتريات الشهر اليومية')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('daily-log')}
            className="mt-1.5 w-full py-1 rounded-md bg-[#D6ECFC]/85 hover:bg-[#C3E3FA] dark:bg-[#143954] dark:hover:bg-[#1B4A6D] text-[#0C4A6E] dark:text-[#BAE6FD] border border-[#9ECFF5] dark:border-[#246089] text-[11px] font-normal inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <span>{t.viewDetails}</span>
            <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        </div>

        {/* 5. ديون الشهر */}
        <div className="rounded-lg bg-[#F3EEFF] dark:bg-[#21153A] border border-[#D4C2FC] dark:border-[#492E7E] p-2 text-center flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-center gap-1 text-[#6D28D9] dark:text-[#C4B5FD]">
              <Wallet className="w-4 h-4 shrink-0" />
              <span className="font-display text-[12px] font-medium text-[#5B21B6] dark:text-[#DDD6FE] truncate">
                {tr('ديون الشهر')}
              </span>
            </div>
            <div className="num-tabular text-[13px] sm:text-[15px] font-bold text-[#5B21B6] dark:text-[#C4B5FD] mt-1 truncate">
              {formatDZD(summary.monthlyDebtCommitments)}
            </div>
            <div className="text-[10px] font-light text-[#5B21B6]/75 dark:text-[#DDD6FE]/75 mt-0.5 truncate">
              {tr('ديون تُسدّد من الراتب')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('monthly-debts')}
            className="mt-1.5 w-full py-1 rounded-md bg-[#E4D8FD]/85 hover:bg-[#D5C3FB] dark:bg-[#33205C] dark:hover:bg-[#442A78] text-[#5B21B6] dark:text-[#E9D5FF] border border-[#C3A8F7] dark:border-[#5D3C9B] text-[11px] font-normal inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <span>{t.viewDetails}</span>
            <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        </div>

        {/* 6. المحلات */}
        <div className="rounded-lg bg-[#E6F7F7] dark:bg-[#0D3238] border border-[#9ADADA] dark:border-[#1F5E66] p-2 text-center flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-center gap-1 text-[#0E8490] dark:text-[#5CD6DB]">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="font-display text-[12px] font-medium text-[#0B4D59] dark:text-[#9BE5E8] truncate">
                {tr('المحلات')}
              </span>
            </div>
            <div className="num-tabular text-[13px] sm:text-[15px] font-bold text-[#0B3B46] dark:text-white mt-1 truncate">
              {formatDZD(summary.storeCommitments)}
            </div>
            <div className="text-[10px] font-light text-[#0B4D59]/80 dark:text-[#9BE5E8]/80 mt-0.5 truncate">
              {tr('المتبقي:')} {formatDZD(summary.totalRemainingAll)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('stores')}
            className="mt-1.5 w-full py-1 rounded-md bg-[#CBEFEF]/85 hover:bg-[#B8E6E6] dark:bg-[#13464F] dark:hover:bg-[#1A5B66] text-[#0B4D59] dark:text-[#9BE5E8] border border-[#89CECE] dark:border-[#246F79] text-[11px] font-normal inline-flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <span>{t.viewDetails}</span>
            <ArrowLeft className={dir === 'ltr' ? 'rotate-180' : ''} />
          </button>
        </div>
      </div>

      {/* 7. المجموع الكلي (Full-width single non-duplicated summary bar) */}
      <button
        type="button"
        onClick={() => navigate('budget')}
        className="w-full rounded-lg bg-[#EBF6FA] hover:bg-[#DFF1F7] dark:bg-[#10323F] dark:hover:bg-[#154152] border border-[#BDE4EC] dark:border-[#1E4A59] px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 text-start">
          <Calculator className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-[13px] font-bold text-[#0B3B46] dark:text-white truncate">
              {tr('المجموع الكلي')}
            </div>
            <div className="text-[10.5px] font-light text-[#4C7E8A] dark:text-[#98CAD2] truncate">
              {tr('المصاريف + المشتريات + ديون الشهر + المحلات (قبل السداد وبعده)')}
            </div>
          </div>
        </div>
        <div className="text-end shrink-0">
          <div className="font-display text-[15px] sm:text-[16px] font-bold text-[#0B3B46] dark:text-white num-tabular">
            {formatDZD(summary.totalFormulaDeductions)}
          </div>
          {summary.monthPayments > 0 && (
            <div className="text-[10px] font-light text-[#0E8490] dark:text-[#66DDE2] num-tabular">
              {tr('سداد المحلات هذا الشهر')}: {formatDZD(summary.monthPayments)}
            </div>
          )}
        </div>
      </button>

      {/* Quick Action Buttons */}
      <div className={`grid gap-2 ${voiceEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={() => openTxModal({ defaultType: 'cash_expense' })}
          className="rounded-lg bg-[#E6F8EE] hover:bg-[#D4F2E2] dark:bg-[#0A2C22] dark:hover:bg-[#103B2E] border border-[#A5E5C2] dark:border-[#1E5B3E] p-2 flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#10B981] dark:text-emerald-400 shrink-0" />
          <span className="font-display text-[12px] font-medium text-[#0B3B46] dark:text-white truncate">
            {tr('إضافة عملية')}
          </span>
        </button>

        {voiceEnabled && (
          <button
            type="button"
            onClick={() => openVoice()}
            className="rounded-lg bg-[#F3ECFF] hover:bg-[#E7DCFC] dark:bg-[#21153A] dark:hover:bg-[#2C1C4D] border border-[#D4C2FC] dark:border-[#492E7E] p-2 flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Mic className="w-4 h-4 text-[#7C3AED] dark:text-purple-400 shrink-0" />
            <span className="font-display text-[12px] font-medium text-[#0B3B46] dark:text-white truncate">
              {tr('تسجيل صوتي')}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setPdfOpen(true)}
          className="rounded-lg bg-[#E6F4FE] hover:bg-[#D6ECFC] dark:bg-[#0B2638] dark:hover:bg-[#10344A] border border-[#B0D8F5] dark:border-[#1D4E6E] p-2 flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <FileText className="w-4 h-4 text-[#0284C7] dark:text-[#7DD3FC] shrink-0" />
          <span className="font-display text-[12px] font-medium text-[#0B3B46] dark:text-white truncate">
            {tr('تصدير PDF')}
          </span>
        </button>
      </div>

      {/* 2-Column Middle Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch">
        {/* Recent operations */}
        <div className="lg:col-span-6 mockup-card rounded-lg p-2 sm:p-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#DCEFF3] dark:border-[#1B4250]">
            <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5">
              <Clock className="text-[#0E8490] dark:text-[#5CD6DB]" />
              <span>{t.recentOperations}</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('daily-log')}
              className="text-[11.5px] font-medium text-[#0E8490] dark:text-[#66DDE2] hover:underline cursor-pointer whitespace-nowrap"
            >
              {t.allLog}
            </button>
          </div>

          {latestFour.length > 0 ? (
            <div className="divide-y divide-[#E4F4F7] dark:divide-[#173A47] flex-1">
              {latestFour.map((tx) => {
                const isPayment = tx.type === 'payment';
                return (
                  <div
                    key={tx.id}
                    className="py-1.5 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {getCategoryIcon(tx.type)}
                      <div className="min-w-0">
                        <div className="font-medium text-[#0B3B46] dark:text-white truncate">
                          {tx.description || tx.storeName || (isPayment ? tr('سداد دين') : tr('مصروف'))}
                        </div>
                        <div className="text-[10.5px] text-[#4C7E8A] dark:text-[#8FBCC4] num-tabular">
                          {tx.date.replace(/-/g, '/')}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-display font-medium num-tabular whitespace-nowrap ${
                        isPayment
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    >
                      {formatDZD(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-4 text-center">
              <p className="text-[12px] text-[#4C7E8A] dark:text-[#8FBCC4] mb-2">
                {tr('لا توجد عمليات مسجلة بعد. ابدأ بتسجيل أول عملية الآن.')}
              </p>
              <button
                type="button"
                onClick={() => openTxModal({ defaultType: 'debt' })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-active text-white text-[12px] font-medium cursor-pointer"
              >
                <Plus />
                {tr('إضافة عملية')}
              </button>
            </div>
          )}
        </div>

        {/* Expense distribution */}
        <div className="lg:col-span-6 mockup-card rounded-lg p-2 sm:p-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#DCEFF3] dark:border-[#1B4250]">
            <h2 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5">
              <BarChart2 className="text-[#0E8490] dark:text-[#5CD6DB]" />
              <span>{t.expenseDistribution}</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('reports')}
              className="text-[11.5px] font-medium text-[#0E8490] dark:text-[#66DDE2] hover:underline cursor-pointer whitespace-nowrap"
            >
              {t.reports}
            </button>
          </div>

          {expenseByCategory.slices.length > 0 ? (
            <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 py-1">
              <div className="relative w-44 h-44 shrink-0" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseByCategory.slices}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {expenseByCategory.slices.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatDZD(Number(val))}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #BCE4EC',
                        direction: dir,
                        textAlign: dir === 'rtl' ? 'right' : 'left',
                        fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="num-secondary text-[#0B3B46] dark:text-white leading-tight">
                    {expenseByCategory.total.toLocaleString('en-US')}
                  </span>
                  <span className="text-[12px] font-light text-[#4C7E8A] dark:text-[#98CAD2]">
                    {language === 'fr' ? 'DA' : language === 'en' ? 'DZD' : 'د.ج'}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2.5">
                {expenseByCategory.slices.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="flex items-center gap-2 text-[#0B3B46] dark:text-[#DCEFF2] font-semibold truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-display font-extrabold num-tabular text-[#0B3B46] dark:text-white shrink-0">
                      {item.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-xs sm:text-sm text-[#4C7E8A] dark:text-[#8FBCC4]">
                {tr('ستظهر نسب الفئات تلقائياً فور تسجيل أول مصروف أو دين في {0}.', formatMonthArabic(activeMonthKey))}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* PWA install prompt on mobile */}
      <div className="lg:hidden">
        <PWAInstallButton variant="card" />
      </div>

      {/* Empty State Onboarding Banner for Brand-New Users */}
      {stores.length === 0 && transactions.length === 0 && debts.length === 0 && (
        <div className="mockup-card rounded-lg p-4 text-center border-dashed border border-[#7ACFD6]">
          <div className="flex justify-center text-[#0E8490] mb-1.5">
            <Store />
          </div>
          <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white mb-1">
            {tr('لوحة التحكم جاهزة لبياناتك الحقيقية')}
          </h3>
          <p className="text-[12px] text-[#4C7E8A] dark:text-[#8FBCC4] max-w-md mx-auto mb-3">
            {tr('ابدأ بإضافة محلاتك اليومية أو سجّل أول عملية لتحديث البطاقات والرسوم البيانية تلقائياً.')}
          </p>
          <button
            type="button"
            onClick={() => navigate('stores')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-active text-white font-display font-medium text-[12px] cursor-pointer"
          >
            <Plus />
            {tr('إدارة وإضافة المحلات')}
          </button>
        </div>
      )}

      {/* Near-Cap Store Warning Strip */}
      {summary.nearCapStores.length > 0 && (
        <div className="mockup-card rounded-lg p-2 sm:p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-[13px] font-medium text-[#0B3B46] dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="text-amber-500" />
              {tr('محلات قريبة من سقفها (70%+)')}
            </h3>
            <button
              type="button"
              onClick={() => navigate('stores')}
              className="text-[11.5px] font-medium text-[#0E8490] dark:text-[#66DDE2] hover:underline cursor-pointer"
            >
              {tr('كل المحلات')}
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {summary.nearCapStores.map((st) => {
              const pct = getCapPercentage(st.remainingBalance, st.debtCap);
              const status = getCapStatus(st.remainingBalance, st.debtCap);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => navigate('store-detail', st.id)}
                  className="w-full text-start p-2 rounded-lg bg-[#F4FCFD] dark:bg-[#081F28] border border-[#CDEBF0] dark:border-[#1D4756] hover:border-[#0E8490] transition cursor-pointer min-w-0"
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-display font-medium text-[13px] text-[#0B3B46] dark:text-white truncate">
                      {st.name}
                    </span>
                    <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300 shrink-0 num-tabular">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-[#DCEFF3] dark:bg-[#173A47] overflow-hidden mb-1">
                    <div
                      className={`h-full rounded-full ${status.barClass}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#4C7E8A] dark:text-[#8FBCC4] gap-1">
                    <span className="truncate">
                      {tr('الباقي')}: <strong className="num-tabular">{formatDZD(st.remainingBalance)}</strong>
                    </span>
                    <span className="truncate">
                      {tr('السقف')}: <strong className="num-tabular">{formatDZD(st.debtCap)}</strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <PdfExportModal open={pdfOpen} onClose={() => setPdfOpen(false)} defaultPreset="full" />
    </div>
  );
};
