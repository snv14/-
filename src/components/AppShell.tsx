import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarClock,
  CreditCard,
  Database,
  FileText,
  Globe,
  Heart,
  Home,
  Info,
  Lock,
  Mail,
  Menu,
  Mic,
  Moon,
  PieChart,
  Plus,
  RefreshCw,
  Settings,
  ShoppingCart,
  Star,
  Store,
  Sun,
  Type,
  UserCircle,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatMonthArabic, getCurrentTimeString, getTodayDateKey } from '../lib/calculations';
import { exportFullJsonBackupLocal } from '../lib/localDb';
import { LANGUAGES, tr } from '../i18n';
import type { AppPage } from '../types/finance';
import { PWAInstallButton } from './PWAInstallButton';

const RAIL_ICONS: Array<{
  id: AppPage;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', icon: Home },
  { id: 'stores', icon: Store },
  { id: 'daily-log', icon: ShoppingCart },
  { id: 'payments', icon: CreditCard },
  { id: 'monthly-debts', icon: CalendarClock },
  { id: 'external-debts', icon: Users },
  { id: 'debts', icon: Wallet },
  { id: 'reports', icon: PieChart },
  { id: 'budget', icon: BarChart3 },
  { id: 'rollover', icon: RefreshCw },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    profile,
    transactions,
    currentPage,
    navigate,
    theme,
    toggleTheme,
    language,
    setLanguage,
    dir,
    t,
    unreadCount,
    activeMonthKey,
    openTxModal,
    openVoice,
    voiceEnabled,
    lockPin,
    showToast,
  } = useApp();

  const isRtl = dir === 'rtl';

  const sidebarGroups: Array<{
    title: string;
    items: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      title: t.groupMain,
      items: [
        { id: 'dashboard', label: t.pages.dashboard, icon: Home },
        { id: 'stores', label: t.pages.stores, icon: Store },
        { id: 'daily-log', label: t.pages['daily-log'], icon: ShoppingCart },
        { id: 'payments', label: t.pages.payments, icon: CreditCard },
        { id: 'monthly-debts', label: t.pages['monthly-debts'], icon: CalendarClock },
        { id: 'debts', label: t.pages.debts, icon: Wallet },
        { id: 'external-debts', label: t.pages['external-debts'], icon: Users },
      ],
    },
    {
      title: t.groupPlan,
      items: [
        { id: 'budget', label: t.pages.budget, icon: CalendarClock },
        { id: 'rollover', label: t.pages.rollover, icon: RefreshCw },
        { id: 'reports', label: t.pages.reports, icon: PieChart },
        { id: 'notifications', label: t.pages.notifications, icon: Bell },
      ],
    },
    {
      title: t.groupAccount,
      items: [
        { id: 'profile', label: t.pages.profile, icon: UserCircle },
        { id: 'settings', label: t.pages.settings, icon: Settings },
        { id: 'about', label: t.pages.about, icon: Info },
        { id: 'contact', label: t.pages.contact, icon: Mail },
      ],
    },
  ];

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [largeFont, setLargeFont] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('mizaniyati-font-lg') === '1';
  });
  const [lastSyncText, setLastSyncText] = useState<string>(() => {
    return `${getTodayDateKey().replace(/-/g, '/')} · ${getCurrentTimeString()}`;
  });
  const quickRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (largeFont) {
      root.classList.add('font-scale-lg');
    } else {
      root.classList.remove('font-scale-lg');
    }
    try {
      window.localStorage.setItem('mizaniyati-font-lg', largeFont ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [largeFont]);

  useEffect(() => {
    if (transactions.length > 0) {
      const latest = transactions[0];
      setLastSyncText(`${latest.date.replace(/-/g, '/')} · ${latest.time || getCurrentTimeString()}`);
    }
  }, [transactions]);

  useEffect(() => {
    if (!quickOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [quickOpen]);

  const handleNav = (page: AppPage) => {
    navigate(page);
    setDrawerOpen(false);
    setQuickOpen(false);
  };

  const handleRefreshSync = () => {
    setLastSyncText(`${getTodayDateKey().replace(/-/g, '/')} · ${getCurrentTimeString()}`);
    showToast('البيانات المحلية محدّثة وآمنة على جهازك.', 'success');
    setQuickOpen(false);
  };

  const handleBackup = async () => {
    try {
      if (await exportFullJsonBackupLocal()) {
        showToast('تم تحميل النسخة الاحتياطية بنجاح.', 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('تعذّر حفظ الملف، يرجى المحاولة مرة أخرى.', 'error');
    }
    setQuickOpen(false);
  };

  const handleLock = () => {
    setQuickOpen(false);
    if (profile?.securityPinHash) {
      lockPin();
    } else {
      navigate('settings');
      showToast('قم بتعيين رمز PIN أولاً من صفحة الإعدادات لتفعيل القفل.', 'info');
    }
  };

  const canGoBack = currentPage !== 'dashboard';
  const isDashboard = currentPage === 'dashboard';

  return (
    <div className="min-h-screen bg-aqua-canvas text-[#0B3B46] dark:text-[#EAF6F8] relative">
      {/* Subtle decorative aqua top wave */}
      <div className="no-print pointer-events-none fixed inset-x-0 top-0 h-44 overflow-hidden z-0">
        <svg
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-full opacity-55 dark:opacity-20"
        >
          <path
            d="M0 95C220 175 440 20 720 100C1000 180 1220 45 1440 110V0H0V95Z"
            fill="#C7F0F5"
          />
          <path
            d="M0 60C280 125 560 5 840 70C1120 135 1290 25 1440 70V0H0V60Z"
            fill="#DFF7FA"
          />
        </svg>
      </div>

      {/* Persistent Vertical Navigation Rail (flips with RTL/LTR) */}
      <aside
        className={`no-print fixed inset-y-0 z-30 flex flex-col w-[68px] sm:w-[86px] lg:w-[104px] h-[100dvh] bg-[#F3FCFD]/95 dark:bg-[#0B232C]/95 backdrop-blur-md border-[#BBE4EC] dark:border-[#1B4250] shadow-xl shadow-cyan-950/10 ${
          isRtl ? 'right-0 border-l' : 'left-0 border-r'
        }`}
      >
        {/* Top deep-teal cap with menu button */}
        <div
          className={`h-[62px] sm:h-[72px] bg-gradient-to-b from-[#0D7E8B] to-[#0B6B7C] flex items-center justify-center shrink-0 shadow-sm ${
            isRtl ? 'rounded-bl-3xl' : 'rounded-br-3xl'
          }`}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-11 h-11 rounded-2xl text-white hover:bg-white/15 flex items-center justify-center transition cursor-pointer"
            aria-label={t.allSections}
            title={t.allSections}
          >
            <Menu className="icon-nav" />
          </button>
        </div>

        {/* Icon-above-label vertical navigation */}
        <nav className="flex-1 overflow-y-auto px-1.5 sm:px-2 py-2 space-y-1">
          {RAIL_ICONS.map((item) => {
            const Icon = item.icon;
            const label = t.pages[item.id];
            const shortLabel = t.railShort[item.id] ?? label;
            const active =
              currentPage === item.id ||
              (item.id === 'stores' && currentPage === 'store-detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={label}
                aria-label={label}
                className={`w-full py-1.5 sm:py-2 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 sm:gap-1 transition cursor-pointer ${
                  active
                    ? 'bg-teal-active text-white shadow-md shadow-teal-600/25'
                    : 'text-[#0B4D59] dark:text-[#CBEBF0] hover:bg-[#DCF4F8] dark:hover:bg-[#143744]'
                }`}
              >
                <Icon className="icon-nav shrink-0" />
                <span className="font-display font-bold text-[9.5px] sm:text-[10.5px] leading-tight text-center max-w-full truncate sm:hidden">
                  {shortLabel}
                </span>
                <span className="font-display font-bold text-[10.5px] lg:text-[11px] leading-tight text-center hidden sm:block">
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Voice entry, one tap away in every section */}
        {voiceEnabled && (
          <div className="p-1.5 sm:p-2 border-t border-[#CDEBEF] dark:border-[#1B4250] shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickOpen(false);
                openVoice();
              }}
              aria-label={t.smartVoice}
              title={t.smartVoice}
              className="w-full py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-md cursor-pointer"
            >
              <Mic className="icon-nav shrink-0" />
              <span className="font-display font-bold text-[9.5px] sm:text-[10.5px] leading-tight">{t.voice}</span>
            </button>
          </div>
        )}

        {/* Bottom Quick Options trigger */}
        <div ref={quickRef} className="relative p-1.5 sm:p-2 border-t border-[#CDEBEF] dark:border-[#1B4250] shrink-0">
          <button
            type="button"
            onClick={() => setQuickOpen((v) => !v)}
            className={`w-full py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              quickOpen
                ? 'bg-teal-active text-white shadow-md'
                : 'text-[#0B5A68] dark:text-[#A9DDE5] hover:bg-[#DCF4F8] dark:hover:bg-[#143744]'
            }`}
            aria-label={t.quickOptions}
            title={t.quickOptions}
          >
            <Star className="icon-nav shrink-0" />
            <span className="font-display font-bold text-[9.5px] sm:text-[10.5px] leading-tight">
              {tr('خيارات')}
            </span>
          </button>

          {/* Floating Quick Options Popover */}
          {quickOpen && (
            <div
              className={`fixed sm:absolute bottom-16 sm:bottom-2 z-50 w-56 rounded-2xl bg-white dark:bg-[#0D2A34] border border-[#B2E0E8] dark:border-[#245768] shadow-2xl shadow-cyan-950/20 p-2 animate-slide-up ${
                isRtl
                  ? 'right-[74px] sm:right-[calc(100%+10px)] text-right'
                  : 'left-[74px] sm:left-[calc(100%+10px)] text-left'
              }`}
            >
              <div className="flex items-center justify-between px-2.5 py-2 border-b border-[#E1F3F6] dark:border-[#1B4250] mb-1">
                <span className="font-display font-extrabold text-sm text-[#0B505E] dark:text-[#A5ECF0] flex items-center gap-1.5">
                  <Star className="text-[#0E8490]" />
                  {t.quickOptions}
                </span>
                <button
                  type="button"
                  onClick={() => setQuickOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  aria-label={t.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Language Switcher */}
              <div className="px-2 py-1.5 mb-1 border-b border-[#E1F3F6] dark:border-[#1B4250]">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0B505E] dark:text-[#A5ECF0] mb-1">
                  <Globe className="w-3.5 h-3.5 text-[#0E8490]" />
                  <span>{t.settingsLanguage}</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setLanguage(l.id);
                        setQuickOpen(false);
                      }}
                      className={`py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        language === l.id
                          ? 'bg-teal-active text-white'
                          : 'bg-[#EBF6FA] dark:bg-[#143744] text-[#0B4D59] dark:text-[#CBEBF0] hover:bg-[#D4EEF3]'
                      }`}
                    >
                      {l.id.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLargeFont((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                  {t.fontSize}
                </span>
                <span className="text-[11px] text-[#0E8490] dark:text-[#5CD6DB]">
                  {largeFont ? t.fontLarge : t.fontNormal}
                </span>
              </button>

              <button
                type="button"
                onClick={handleBackup}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <Database className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                {t.backup}
              </button>

              <button
                type="button"
                onClick={handleRefreshSync}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                {t.syncNow}
              </button>

              <button
                type="button"
                onClick={() => handleNav('settings')}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                {tr('الإعدادات والبيانات')}
              </button>

              <button
                type="button"
                onClick={() => handleNav('notifications')}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                  {t.notifications}
                </span>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleLock}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-[#0B3B46] dark:text-[#E5F6F8] hover:bg-[#EAF8FA] dark:hover:bg-white/10 cursor-pointer border-t border-[#E1F3F6] dark:border-[#1B4250] mt-1 pt-2"
              >
                <Lock className="w-4 h-4 text-[#0B6B7C] dark:text-[#66DDE2]" />
                {t.lockApp}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Wrapper — offset from persistent sidebar */}
      <div
        // No z-index here: it would trap the pages' dialogs under the sidebar.
        className={`relative min-h-screen flex flex-col min-w-0 ${
          isRtl
            ? 'pr-[68px] sm:pr-[86px] lg:pr-[104px] print:pr-0'
            : 'pl-[68px] sm:pl-[86px] lg:pl-[104px] print:pl-0'
        }`}
      >
        {!isDashboard ? (
          <header className="no-print sticky top-0 z-20 h-14 bg-[#F2FCFD]/90 dark:bg-[#09212A]/90 backdrop-blur-md border-b border-[#BCE4EC] dark:border-[#1B4250] px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              {canGoBack && (
                <button
                  type="button"
                  onClick={() => navigate(currentPage === 'store-detail' ? 'stores' : 'dashboard')}
                  className="p-1.5 sm:p-2 rounded-xl text-[#0B6B7C] dark:text-[#7DE0E4] hover:bg-[#D9F3F7] dark:hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label={t.back}
                >
                  {isRtl ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
                </button>
              )}
              <h1 className="font-display text-[19px] sm:text-[23px] font-medium text-[#0B4D59] dark:text-white truncate whitespace-nowrap">
                {t.pages[currentPage]}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden md:block">
                <PWAInstallButton variant="compact" />
              </div>
              {voiceEnabled && (
                <button
                  type="button"
                  onClick={() => openVoice()}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1E8FF] dark:bg-purple-950/60 text-[#6D28D9] dark:text-purple-200 border border-[#D8C5FF] dark:border-purple-800/50 text-xs font-bold whitespace-nowrap cursor-pointer"
                  title={t.smartVoice}
                >
                  <Mic className="w-4 h-4" />
                  <span>{t.voice}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openTxModal({ defaultType: 'debt' })}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-teal-active hover:opacity-95 text-white text-xs font-display font-bold whitespace-nowrap cursor-pointer shadow-sm"
                aria-label={t.newOp}
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">{t.newOp}</span>
                <span className="sm:hidden">{t.newShort}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="relative p-1.5 sm:p-2 rounded-xl text-[#0B5A68] dark:text-[#CBEBF0] hover:bg-[#D9F3F7] dark:hover:bg-white/10 cursor-pointer"
                aria-label={t.notifications}
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="p-1.5 sm:p-2 rounded-xl text-[#0B5A68] dark:text-[#CBEBF0] hover:bg-[#D9F3F7] dark:hover:bg-white/10 cursor-pointer"
                aria-label={t.settings}
                title={t.settings}
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </header>
        ) : (
          <div className="no-print px-3 sm:px-6 lg:px-8 pt-3 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#0B6B7C] dark:text-[#86E0E5] bg-[#E8F9F0] dark:bg-emerald-950/50 border border-[#B8EBD0] dark:border-emerald-800/50 px-3 py-1 rounded-full">
              <span className="w-4 h-4 rounded-full bg-[#10B981] text-white inline-flex items-center justify-center text-[10px] font-bold">
                ✓
              </span>
              <span>{tr('محفوظ محلياً · بدون إنترنت')}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white/80 dark:bg-[#0D2A34]/80 border border-[#BDE5EC] dark:border-[#1E4A59]">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLanguage(l.id)}
                    className={`px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                      language === l.id
                        ? 'bg-teal-active text-white'
                        : 'text-[#0B6B7C] dark:text-[#86E0E5] hover:bg-[#E1F4F7] dark:hover:bg-white/10'
                    }`}
                  >
                    {l.id.toUpperCase()}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="relative p-2 rounded-full bg-white/80 dark:bg-[#0D2A34]/80 border border-[#BDE5EC] dark:border-[#1E4A59] text-[#0B6B7C] dark:text-[#86E0E5] hover:bg-white cursor-pointer"
                aria-label={t.notifications}
                title={t.notifications}
              >
                <Bell className="icon-nav" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="p-2 rounded-full bg-white/80 dark:bg-[#0D2A34]/80 border border-[#BDE5EC] dark:border-[#1E4A59] text-[#0B6B7C] dark:text-[#86E0E5] hover:bg-white cursor-pointer"
                aria-label={t.settings}
                title={t.settings}
              >
                <Settings className="icon-nav" />
              </button>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 lg:px-8 py-3 sm:py-5">
          {children}
        </main>

        {/* Airy Bottom Wave Footer (hidden on store detail and debt pages) */}
        {currentPage !== 'store-detail' &&
          currentPage !== 'debts' &&
          currentPage !== 'monthly-debts' &&
          currentPage !== 'external-debts' && (
        <footer className="no-print mt-4 border-t border-[#BEE6ED]/80 dark:border-[#19404E] bg-gradient-to-t from-[#C6F0F5]/80 via-[#DFF7FA]/65 to-transparent dark:from-[#082630]/80 dark:via-[#071F27]/50 dark:to-transparent px-3 sm:px-6 lg:px-8 py-3.5 pb-safe">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {/* Dark / Light Mode pill switch (Right in RTL) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2.5 cursor-pointer group"
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
            >
              <span className="font-display font-bold text-xs sm:text-sm text-[#0B4D59] dark:text-[#C5EBF0]">
                {theme === 'dark' ? t.darkMode : t.lightMode}
              </span>
              <span
                className={`relative w-12 h-6 rounded-full transition-colors flex items-center px-0.5 ${
                  theme === 'dark' ? 'bg-[#0FA3A8]' : 'bg-[#0B7A88]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center transition-transform ${
                    theme === 'dark'
                      ? isRtl
                        ? '-translate-x-6'
                        : 'translate-x-6'
                      : 'translate-x-0'
                  }`}
                >
                  {theme === 'dark' ? (
                    <Moon className="icon-toggle text-[#0B6B7C]" />
                  ) : (
                    <Sun className="icon-toggle text-[#0B6B7C]" />
                  )}
                </span>
              </span>
            </button>

            {/* Center Tagline */}
            <div className="hidden sm:flex items-center gap-2 text-xs sm:text-sm font-display font-bold text-[#0B5A68] dark:text-[#9BE3E8]">
              <Heart className="text-[#0E8490]" />
              <span>{t.tagline}</span>
            </div>

            {/* Last updated / sync pill */}
            <button
              type="button"
              onClick={handleRefreshSync}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 dark:bg-[#0D2A34]/85 border border-[#BCE4EC] dark:border-[#1E4A59] text-[11px] font-semibold text-[#0B4D59] dark:text-[#B9E4EA] hover:bg-white cursor-pointer"
              title={t.syncNow}
            >
              <RefreshCw className="w-4 h-4 text-[#0E8490] dark:text-[#5CD6DB]" />
              <span className="num-tabular">{t.lastSync} : {lastSyncText}</span>
            </button>
          </div>
        </footer>
        )}
      </div>

      {/* Full Expandable Drawer for All Sections */}
      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#06232B]/45 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className={`fixed inset-y-0 w-72 max-w-[85vw] h-[100dvh] bg-[#F2FCFD] dark:bg-[#0A222B] text-[#0B3B46] dark:text-[#EAF6F8] flex flex-col border-[#BCE4EC] dark:border-[#1B4250] shadow-2xl ${
              isRtl ? 'right-0 border-l' : 'left-0 border-r'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-4 bg-brand-hero text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Wallet className="icon-nav text-white shrink-0" />
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-lg leading-tight">{t.appName}</div>
                  <div className="text-[11px] text-cyan-100 truncate">
                    {formatMonthArabic(activeMonthKey)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-xl hover:bg-white/15 cursor-pointer shrink-0"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language Picker inside Drawer */}
            <div className="px-3 pt-3 pb-1 border-b border-[#CDEBEF] dark:border-[#1B4250]">
              <div className="grid grid-cols-3 gap-1">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setLanguage(l.id);
                      setDrawerOpen(false);
                    }}
                    className={`py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                      language === l.id
                        ? 'bg-teal-active text-white shadow-xs'
                        : 'bg-white/80 dark:bg-[#10303C] text-[#0B4D59] dark:text-[#CBEBF0] border border-[#CDEBEF] dark:border-[#1E4A59]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {sidebarGroups.map((group) => (
                <div key={group.title}>
                  <div className="px-3 mb-1.5 text-[11px] font-bold text-[#0E7483]/80 dark:text-[#7ACFD6]/80">
                    {group.title}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active =
                        currentPage === item.id ||
                        (item.id === 'stores' && currentPage === 'store-detail');
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-display font-bold transition cursor-pointer ${
                            active
                              ? 'bg-teal-active text-white shadow-sm'
                              : 'text-[#0B4D59] dark:text-[#D1EDF1] hover:bg-[#DAF3F7] dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon className="icon-nav shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.id === 'notifications' && unreadCount > 0 && (
                            <span
                              className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                                active ? 'bg-white text-[#0B6B7C]' : 'bg-rose-500 text-white'
                              }`}
                            >
                              {unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            <div className="p-3 border-t border-[#CDEBEF] dark:border-[#1B4250] space-y-2 shrink-0">
              <PWAInstallButton variant="card" />
              <button
                type="button"
                onClick={handleBackup}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white dark:bg-[#10303C] border border-[#BDE5EC] dark:border-[#1E4A59] text-[#0B5A68] dark:text-[#B9E4EA] text-xs font-bold cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                {tr('تصدير نسخة احتياطية')}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
