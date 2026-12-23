import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  ensurePaydayAndOverdueAlertsLocal,
  loadLocalDb,
  subscribeLocalDb,
  updateProfileFieldsLocal,
  type LocalDatabaseState,
} from '../lib/localDb';
import { buildDueReminders } from '../lib/dueReminders';
import { requestNotificationsOnce, syncScheduledReminders } from '../lib/systemNotifications';
import { computeDashboardSummary, getCurrentMonthKey } from '../lib/calculations';
import { buildUnifiedLedger, runAccountingAudit } from '../lib/accountingEngine';
import { getLanguageDir, getTranslations, type TranslationBundle } from '../lib/i18n';
import { applyDocumentLang, setLang } from '../i18n';
import type {
  AccountingAuditReport,
  AppLanguage,
  AppNotification,
  AppPage,
  AppTheme,
  ArchivedReceiptMeta,
  ContactMessage,
  DailyPurchase,
  DebtCard,
  ExternalDebt,
  FontScale,
  LedgerEntry,
  MonthlyBudget,
  MonthlyDebt,
  OtherIncomeEntry,
  RolloverLog,
  Store,
  Transaction,
  TransactionType,
  TrashItem,
  UserProfile,
} from '../types/finance';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface TransactionModalOptions {
  open: boolean;
  defaultType?: TransactionType;
  defaultStoreId?: string;
  defaultDebtId?: string;
}

export type AutoLockMinutes = 0 | 5 | 15 | 30;

interface AppContextValue {
  hasStarted: boolean;
  startApp: () => void;
  profile: UserProfile | null;
  theme: AppTheme;
  toggleTheme: () => void;
  setThemeLocal: (theme: AppTheme) => void;
  language: AppLanguage;
  dir: 'rtl' | 'ltr';
  setLanguage: (lang: AppLanguage) => void;
  t: TranslationBundle;
  fontScale: FontScale;
  setFontScale: (scale: FontScale) => void;
  isOnline: boolean;
  globalSearchOpen: boolean;
  openGlobalSearch: () => void;
  closeGlobalSearch: () => void;
  autoLockMinutes: AutoLockMinutes;
  setAutoLockMinutes: (mins: AutoLockMinutes) => void;
  voiceEnabled: boolean;
  setVoiceEnabled: (enabled: boolean) => void;
  scanEnabled: boolean;
  setScanEnabled: (enabled: boolean) => void;
  stores: Store[];
  debts: DebtCard[];
  externalDebts: ExternalDebt[];
  monthlyDebts: MonthlyDebt[];
  dailyPurchases: DailyPurchase[];
  otherIncomes: OtherIncomeEntry[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  rollovers: RolloverLog[];
  notifications: AppNotification[];
  contactMessages: ContactMessage[];
  trash: TrashItem[];
  receipts: ArchivedReceiptMeta[];
  unreadCount: number;
  activeMonthKey: string;
  setActiveMonthKey: (monthKey: string) => void;
  summary: ReturnType<typeof computeDashboardSummary>;
  ledger: LedgerEntry[];
  auditReport: AccountingAuditReport;
  currentPage: AppPage;
  selectedStoreId: string | null;
  navigate: (page: AppPage, storeId?: string | null) => void;
  txModal: TransactionModalOptions;
  openTxModal: (opts?: Omit<TransactionModalOptions, 'open'>) => void;
  closeTxModal: () => void;
  /** Full-screen voice entry, available from every section. */
  voiceOpen: boolean;
  openVoice: () => void;
  closeVoice: () => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  isPinLocked: boolean;
  unlockPin: () => void;
  lockPin: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dbState, setDbState] = useState<LocalDatabaseState>(() => loadLocalDb());
  const [hasStarted, setHasStarted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const state = loadLocalDb();
    return Boolean(state.profile?.onboardingComplete) || window.localStorage.getItem('mizaniyati-started') === '1';
  });

  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [isPinLocked, setIsPinLocked] = useState<boolean>(() => Boolean(loadLocalDb().profile?.securityPinHash));
  const [txModal, setTxModal] = useState<TransactionModalOptions>({ open: false });
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [language, setLanguageState] = useState<AppLanguage>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('mizaniyati-lang');
      if (saved === 'ar' || saved === 'fr' || saved === 'en') return saved;
    }
    return 'ar';
  });

  const [fontScale, setFontScaleState] = useState<FontScale>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('mizaniyati-font-scale');
      if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
      if (window.localStorage.getItem('mizaniyati-font-lg') === '1') return 'lg';
    }
    return 'md';
  });

  const [autoLockMinutes, setAutoLockMinutesState] = useState<AutoLockMinutes>(() => {
    if (typeof window !== 'undefined') {
      const saved = Number(window.localStorage.getItem('mizaniyati-autolock'));
      if (saved === 5 || saved === 15 || saved === 30) return saved;
    }
    return 0;
  });

  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('mizaniyati-voice-enabled') !== '0';
    }
    return true;
  });

  const [scanEnabled, setScanEnabledState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('mizaniyati-scan-enabled') !== '0';
    }
    return true;
  });

  const [theme, setTheme] = useState<AppTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('mizaniyati-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return loadLocalDb().profile?.theme ?? 'light';
  });

  // Subscribe to localDb updates and cross-tab storage changes
  useEffect(() => {
    const unsub = subscribeLocalDb((next) => {
      setDbState(next);
      if (next.profile?.onboardingComplete) {
        setHasStarted(true);
      }
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'mizaniyati_local_db_v1') {
        setDbState(loadLocalDb());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Track real browser connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Ctrl+K / Cmd+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync theme class with documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('mizaniyati-theme', theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  // Sync language and direction with documentElement
  const dir = getLanguageDir(language);
  const t = useMemo(() => getTranslations(language), [language]);

  useEffect(() => {
    setLang(language);
    const root = document.documentElement;
    root.lang = language;
    root.dir = dir;
    applyDocumentLang();
    try {
      window.localStorage.setItem('mizaniyati-lang', language);
    } catch {
      // Ignore storage error
    }
  }, [language, dir]);

  // Sync font scale class with documentElement
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('font-scale-sm', 'font-scale-lg');
    if (fontScale === 'sm') root.classList.add('font-scale-sm');
    if (fontScale === 'lg') root.classList.add('font-scale-lg');
    try {
      window.localStorage.setItem('mizaniyati-font-scale', fontScale);
      window.localStorage.setItem('mizaniyati-font-lg', fontScale === 'lg' ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }, [fontScale]);

  // Auto-lock inactivity timer when PIN is configured
  useEffect(() => {
    if (!dbState.profile?.securityPinHash || isPinLocked || autoLockMinutes <= 0) return;
    let timerId = window.setTimeout(() => {
      setIsPinLocked(true);
    }, autoLockMinutes * 60 * 1000);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setIsPinLocked(true);
      }, autoLockMinutes * 60 * 1000);
    };

    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [dbState.profile?.securityPinHash, isPinLocked, autoLockMinutes]);

  // Payday, due-soon & overdue alerts: on start, on return to the app, and hourly
  useEffect(() => {
    if (!dbState.profile?.onboardingComplete) return;
    const check = () => {
      if (document.visibilityState === 'visible') ensurePaydayAndOverdueAlertsLocal();
    };
    check();
    const timerId = window.setInterval(check, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', check);
    };
  }, [dbState.profile?.onboardingComplete]);

  // Android app: ask once for the notification permission, then respect the setting
  useEffect(() => {
    if (!dbState.profile?.onboardingComplete || !dbState.profile.notificationsEnabled) return;
    void requestNotificationsOnce().then((granted) => {
      if (granted) updateProfileFieldsLocal({ browserNotifications: true });
    });
  }, [dbState.profile?.onboardingComplete, dbState.profile?.notificationsEnabled]);

  // Keep the reminders scheduled on the phone in step with the unpaid debts
  const remindersEnabled = Boolean(
    dbState.profile?.notificationsEnabled && dbState.profile.browserNotifications
  );
  useEffect(() => {
    const reminders = remindersEnabled
      ? buildDueReminders(
          {
            debts: dbState.debts,
            monthlyDebts: dbState.monthlyDebts,
            externalDebts: dbState.externalDebts,
          },
          new Date()
        )
      : [];
    void syncScheduledReminders(reminders);
  }, [remindersEnabled, dbState.debts, dbState.monthlyDebts, dbState.externalDebts]);

  const startApp = useCallback(() => {
    setHasStarted(true);
    try {
      window.localStorage.setItem('mizaniyati-started', '1');
    } catch {
      // Ignore
    }
  }, []);

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (dbState.profile) {
      updateProfileFieldsLocal({ theme: next });
    }
  }, [theme, dbState.profile]);

  const setThemeLocal = useCallback((next: AppTheme) => {
    setTheme(next);
  }, []);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLang(next);
    setLanguageState(next);
  }, []);

  const setFontScale = useCallback((next: FontScale) => {
    setFontScaleState(next);
  }, []);

  const setAutoLockMinutes = useCallback((mins: AutoLockMinutes) => {
    setAutoLockMinutesState(mins);
    try {
      window.localStorage.setItem('mizaniyati-autolock', String(mins));
    } catch {
      // Ignore
    }
  }, []);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    setVoiceEnabledState(enabled);
    try {
      window.localStorage.setItem('mizaniyati-voice-enabled', enabled ? '1' : '0');
    } catch {
      // Ignore
    }
  }, []);

  const setScanEnabled = useCallback((enabled: boolean) => {
    setScanEnabledState(enabled);
    try {
      window.localStorage.setItem('mizaniyati-scan-enabled', enabled ? '1' : '0');
    } catch {
      // Ignore
    }
  }, []);

  const openGlobalSearch = useCallback(() => setGlobalSearchOpen(true), []);
  const closeGlobalSearch = useCallback(() => setGlobalSearchOpen(false), []);

  const activeMonthKey = dbState.profile?.activeMonthKey || getCurrentMonthKey();

  const setActiveMonthKey = useCallback((monthKey: string) => {
    updateProfileFieldsLocal({ activeMonthKey: monthKey });
  }, []);

  const navigate = useCallback((page: AppPage, storeId: string | null = null) => {
    setCurrentPage(page);
    if (storeId !== undefined) {
      setSelectedStoreId(storeId);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const openTxModal = useCallback((opts: Omit<TransactionModalOptions, 'open'> = {}) => {
    setTxModal({ open: true, ...opts });
  }, []);

  const closeTxModal = useCallback(() => {
    setTxModal({ open: false });
  }, []);

  const openVoice = useCallback(() => {
    setTxModal({ open: false });
    setVoiceOpen(true);
  }, []);
  const closeVoice = useCallback(() => setVoiceOpen(false), []);

  const activeBudget = useMemo(
    () => dbState.budgets.find((x) => x.monthKey === activeMonthKey) ?? null,
    [dbState.budgets, activeMonthKey]
  );

  const activeBudgetSalary = useMemo(() => {
    return activeBudget ? activeBudget.salary : dbState.profile?.monthlySalary ?? 0;
  }, [activeBudget, dbState.profile?.monthlySalary]);

  const activeSavingsGoal = useMemo(() => {
    return activeBudget ? activeBudget.savingsTarget : dbState.profile?.savingsGoal ?? 0;
  }, [activeBudget, dbState.profile?.savingsGoal]);

  const otherIncomes = dbState.otherIncomes ?? [];

  const summary = useMemo(
    () =>
      computeDashboardSummary(
        activeBudgetSalary,
        activeMonthKey,
        dbState.stores,
        dbState.debts,
        dbState.transactions,
        dbState.dailyPurchases,
        dbState.externalDebts,
        dbState.monthlyDebts,
        {
          otherIncomes,
          budgets: dbState.budgets,
          rollovers: dbState.rollovers,
          savingsGoal: activeSavingsGoal,
          openingCashBalance: activeBudget?.openingCashBalance ?? 0,
        }
      ),
    [
      activeBudgetSalary,
      activeMonthKey,
      dbState.stores,
      dbState.debts,
      dbState.transactions,
      dbState.dailyPurchases,
      dbState.externalDebts,
      dbState.monthlyDebts,
      otherIncomes,
      dbState.budgets,
      dbState.rollovers,
      activeSavingsGoal,
      activeBudget?.openingCashBalance,
    ]
  );

  const ledger = useMemo(
    () =>
      buildUnifiedLedger({
        monthKey: activeMonthKey,
        salary: activeBudgetSalary,
        transactions: dbState.transactions,
        dailyPurchases: dbState.dailyPurchases,
        debts: dbState.debts,
        monthlyDebts: dbState.monthlyDebts,
        externalDebts: dbState.externalDebts,
        otherIncomes,
        rollovers: dbState.rollovers,
      }),
    [
      activeMonthKey,
      activeBudgetSalary,
      dbState.transactions,
      dbState.dailyPurchases,
      dbState.debts,
      dbState.monthlyDebts,
      dbState.externalDebts,
      otherIncomes,
      dbState.rollovers,
    ]
  );

  const auditReport = useMemo(
    () =>
      runAccountingAudit({
        stores: dbState.stores,
        debts: dbState.debts,
        transactions: dbState.transactions,
        dailyPurchases: dbState.dailyPurchases,
        monthlyDebts: dbState.monthlyDebts,
        externalDebts: dbState.externalDebts,
        budgets: dbState.budgets,
      }),
    [
      dbState.stores,
      dbState.debts,
      dbState.transactions,
      dbState.dailyPurchases,
      dbState.monthlyDebts,
      dbState.externalDebts,
      dbState.budgets,
    ]
  );

  const unreadCount = useMemo(
    () => dbState.notifications.filter((n) => !n.read).length,
    [dbState.notifications]
  );

  const value: AppContextValue = {
    hasStarted,
    startApp,
    profile: dbState.profile,
    theme,
    toggleTheme,
    setThemeLocal,
    language,
    dir,
    setLanguage,
    t,
    fontScale,
    setFontScale,
    isOnline,
    globalSearchOpen,
    openGlobalSearch,
    closeGlobalSearch,
    autoLockMinutes,
    setAutoLockMinutes,
    voiceEnabled,
    setVoiceEnabled,
    scanEnabled,
    setScanEnabled,
    stores: dbState.stores,
    debts: dbState.debts,
    externalDebts: dbState.externalDebts,
    monthlyDebts: dbState.monthlyDebts ?? [],
    dailyPurchases: dbState.dailyPurchases,
    otherIncomes,
    transactions: dbState.transactions,
    budgets: dbState.budgets,
    rollovers: dbState.rollovers,
    notifications: dbState.notifications,
    contactMessages: dbState.contactMessages,
    trash: dbState.trash ?? [],
    receipts: dbState.receipts ?? [],
    unreadCount,
    activeMonthKey,
    setActiveMonthKey,
    summary,
    ledger,
    auditReport,
    currentPage,
    selectedStoreId,
    navigate,
    txModal,
    openTxModal,
    closeTxModal,
    voiceOpen,
    openVoice,
    closeVoice,
    toasts,
    showToast,
    dismissToast,
    isPinLocked,
    unlockPin: () => setIsPinLocked(false),
    lockPin: () => {
      if (dbState.profile?.securityPinHash) setIsPinLocked(true);
    },
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
