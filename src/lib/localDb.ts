import { saveFile } from './nativeDevice';
import { isProfilePhoto } from './profilePhoto';
import { getDueMessage, getDueStage, getDueTitle, listOpenDues } from './dueReminders';
import { showSystemNotification } from './systemNotifications';
import {
  formatDZD,
  formatMonthArabic,
  getCapPercentage,
  getCurrentMonthKey,
  getCurrentTimeString,
  getTodayDateKey,
  makeSafeId,
  roundMoney,
} from './calculations';
import { createLocalDbBackup, ensurePreMigrationBackup } from './backup';
import { computeMonthlyFinancials } from './accountingEngine';
import { CATEGORY_IMAGES, CATEGORY_MAP, DEFAULT_STORES_PRESET } from './constants';
import type {
  AppNotification,
  AppTheme,
  ArchivedReceiptMeta,
  ContactMessage,
  DailyPurchase,
  DebtCard,
  DebtPaymentRecord,
  EntryMethod,
  ExternalDebt,
  FundingSource,
  MonthlyBudget,
  MonthlyDebt,
  NotificationType,
  OtherIncomeEntry,
  RolloverLog,
  Store,
  StoreCategory,
  Transaction,
  TrashItem,
  UserProfile,
} from '../types/finance';

const STORAGE_KEY = 'mizaniyati_local_db_v1';
export const LOCAL_USER_ID = 'local-user';

export interface LocalDatabaseState {
  profile: UserProfile | null;
  stores: Store[];
  debts: DebtCard[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  rollovers: RolloverLog[];
  notifications: AppNotification[];
  contactMessages: ContactMessage[];
  externalDebts: ExternalDebt[];
  monthlyDebts: MonthlyDebt[];
  dailyPurchases: DailyPurchase[];
  otherIncomes: OtherIncomeEntry[];
  trash: TrashItem[];
  receipts: ArchivedReceiptMeta[];
}

function emptyState(): LocalDatabaseState {
  return {
    profile: null,
    stores: [],
    debts: [],
    transactions: [],
    budgets: [],
    rollovers: [],
    notifications: [],
    contactMessages: [],
    externalDebts: [],
    monthlyDebts: [],
    dailyPurchases: [],
    otherIncomes: [],
    trash: [],
    receipts: [],
  };
}

export function loadLocalDb(): LocalDatabaseState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    ensurePreMigrationBackup('pre_accounting_engine_v2');
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseState>;
    return {
      profile: parsed.profile ?? null,
      stores: Array.isArray(parsed.stores) ? parsed.stores : [],
      debts: Array.isArray(parsed.debts) ? parsed.debts : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      rollovers: Array.isArray(parsed.rollovers) ? parsed.rollovers : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      externalDebts: Array.isArray(parsed.externalDebts) ? parsed.externalDebts : [],
      monthlyDebts: Array.isArray(parsed.monthlyDebts) ? parsed.monthlyDebts : [],
      dailyPurchases: Array.isArray(parsed.dailyPurchases) ? parsed.dailyPurchases : [],
      otherIncomes: Array.isArray(parsed.otherIncomes) ? parsed.otherIncomes : [],
      trash: Array.isArray(parsed.trash) ? parsed.trash : [],
      receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
    };
  } catch {
    return emptyState();
  }
}

type Listener = (state: LocalDatabaseState) => void;
const listeners = new Set<Listener>();

export function subscribeLocalDb(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function saveLocalDb(next: LocalDatabaseState): LocalDatabaseState {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function triggerBrowserNotification(title: string, body: string, enabled: boolean) {
  if (enabled) showSystemNotification(title, body);
}

function sortState(state: LocalDatabaseState): LocalDatabaseState {
  return {
    ...state,
    stores: [...state.stores].sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    debts: [...state.debts].sort((a, b) => b.debtNumber - a.debtNumber),
    transactions: [...state.transactions].sort((a, b) =>
      `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
    ),
    budgets: [...state.budgets].sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    rollovers: [...state.rollovers].sort((a, b) => b.toMonth.localeCompare(a.toMonth)),
    notifications: [...state.notifications].sort((a, b) =>
      String(b.createdAt ?? b.id).localeCompare(String(a.createdAt ?? a.id))
    ),
    contactMessages: [...state.contactMessages].sort((a, b) =>
      String(b.createdAt ?? b.id).localeCompare(String(a.createdAt ?? a.id))
    ),
    externalDebts: [...state.externalDebts].sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate)
    ),
    monthlyDebts: [...state.monthlyDebts].sort((a, b) =>
      a.paymentDate.localeCompare(b.paymentDate)
    ),
    dailyPurchases: [...state.dailyPurchases].sort((a, b) =>
      `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`)
    ),
    otherIncomes: [...(state.otherIncomes ?? [])].sort((a, b) =>
      `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`)
    ),
    trash: [...state.trash].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)),
    receipts: [...state.receipts].sort((a, b) =>
      `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`)
    ),
  };
}

function assertMonthOpen(state: LocalDatabaseState, monthKey: string, actionLabel: string): void {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return;
  const budget = state.budgets.find((b) => b.monthKey === monthKey);
  if (budget?.status === 'closed') {
    throw new Error(
      `ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة؛ لا يمكن ${actionLabel} بدون إعادة فتح مُوثّقة.`
    );
  }
}

function appendCapAlert(
  state: LocalDatabaseState,
  storeName: string,
  storeId: string,
  newRemaining: number,
  debtCap: number,
  monthKey: string,
  prefs: { notificationsEnabled: boolean; browserNotifications: boolean }
): LocalDatabaseState {
  if (!prefs.notificationsEnabled || debtCap <= 0) return state;
  const pct = getCapPercentage(newRemaining, debtCap);

  let type: NotificationType | null = null;
  let title = '';
  let message = '';
  let levelKey = '';

  if (pct > 100) {
    type = 'cap_exceeded';
    levelKey = 'exceeded';
    title = `تجاوز سقف الدين: ${storeName}`;
    message = `تجاوز رصيد "${storeName}" السقف المحدد (${formatDZD(debtCap)}) ووصل إلى ${formatDZD(newRemaining)} (${pct.toFixed(0)}%).`;
  } else if (pct >= 100) {
    type = 'cap_100';
    levelKey = '100';
    title = `بلغ سقف الدين 100%: ${storeName}`;
    message = `وصل رصيد "${storeName}" إلى كامل السقف المحدد (${formatDZD(debtCap)}).`;
  } else if (pct >= 85) {
    type = 'cap_85';
    levelKey = '85';
    title = `تحذير حرج (85%+): ${storeName}`;
    message = `استهلكت ${pct.toFixed(0)}% من سقف "${storeName}". المتبقي قبل السقف: ${formatDZD(debtCap - newRemaining)}.`;
  } else if (pct >= 70) {
    type = 'cap_70';
    levelKey = '70';
    title = `اقتربت من السقف (70%+): ${storeName}`;
    message = `استهلكت ${pct.toFixed(0)}% من سقف "${storeName}". يرجى الانتباه للمصاريف القادمة.`;
  }

  if (!type) return state;
  const dedupeId = `notif-${storeId}-${monthKey}-${levelKey}`;
  // Going further over the cap must alert every time; lower levels once a month.
  if (type !== 'cap_exceeded' && state.notifications.some((n) => n.id === dedupeId)) return state;

  triggerBrowserNotification(title, message, prefs.browserNotifications);

  return {
    ...state,
    notifications: [
      {
        id: dedupeId,
        ownerId: LOCAL_USER_ID,
        type,
        title: title.slice(0, 120),
        message: message.slice(0, 360),
        storeId,
        dedupeKey: dedupeId,
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...state.notifications.filter((n) => n.id !== dedupeId),
    ],
  };
}

function ensureBudgetInState(
  state: LocalDatabaseState,
  monthKey: string,
  salary: number,
  savingsTarget: number
): LocalDatabaseState {
  if (state.budgets.some((b) => b.monthKey === monthKey)) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    budgets: [
      ...state.budgets,
      {
        id: monthKey,
        ownerId: LOCAL_USER_ID,
        monthKey,
        salary: roundMoney(salary),
        cashExpenses: 0,
        newDebts: 0,
        rolledOverDebts: 0,
        totalPaid: 0,
        savingsTarget: roundMoney(savingsTarget),
        status: 'open',
        closedAt: '',
        rolloverFromMonth: '',
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

export function upsertInitialProfileLocal(payload: {
  fullName: string;
  avatarId: string;
  avatarPhoto?: string;
  monthlySalary: number;
  payday: number;
  savingsGoal: number;
  notificationsEnabled: boolean;
  browserNotifications: boolean;
  theme: AppTheme;
  securityPinHash?: string;
  onboardingComplete: boolean;
}): void {
  const state = loadLocalDb();
  const monthKey = getCurrentMonthKey();
  const now = new Date().toISOString();

  const profile: UserProfile = {
    uid: LOCAL_USER_ID,
    fullName: payload.fullName.trim().slice(0, 120),
    email: '',
    avatarId: payload.avatarId.slice(0, 40),
    avatarPhoto: isProfilePhoto(payload.avatarPhoto) ? payload.avatarPhoto : '',
    monthlySalary: roundMoney(payload.monthlySalary),
    payday: Math.min(31, Math.max(1, Math.round(payload.payday))),
    currency: 'DZD',
    savingsGoal: roundMoney(payload.savingsGoal),
    onboardingComplete: payload.onboardingComplete,
    notificationsEnabled: payload.notificationsEnabled,
    browserNotifications: payload.browserNotifications,
    theme: payload.theme,
    securityPinHash: (payload.securityPinHash ?? state.profile?.securityPinHash ?? '').slice(0, 128),
    activeMonthKey: state.profile?.activeMonthKey ?? monthKey,
    createdAt: state.profile?.createdAt ?? now,
    updatedAt: now,
  };

  let next = ensureBudgetInState(
    { ...state, profile },
    profile.activeMonthKey,
    profile.monthlySalary,
    profile.savingsGoal
  );
  saveLocalDb(sortState(next));
}

export function updateProfileFieldsLocal(
  fields: Partial<
    Pick<
      UserProfile,
      | 'fullName'
      | 'avatarId'
      | 'avatarPhoto'
      | 'monthlySalary'
      | 'payday'
      | 'savingsGoal'
      | 'notificationsEnabled'
      | 'browserNotifications'
      | 'theme'
      | 'securityPinHash'
      | 'activeMonthKey'
    >
  >
): void {
  const state = loadLocalDb();
  if (!state.profile) return;
  const profile: UserProfile = {
    ...state.profile,
    ...(fields.fullName !== undefined ? { fullName: fields.fullName.trim().slice(0, 120) } : {}),
    ...(fields.avatarId !== undefined ? { avatarId: fields.avatarId.slice(0, 40) } : {}),
    ...(fields.avatarPhoto !== undefined
      ? { avatarPhoto: isProfilePhoto(fields.avatarPhoto) ? fields.avatarPhoto : '' }
      : {}),
    ...(fields.monthlySalary !== undefined ? { monthlySalary: roundMoney(fields.monthlySalary) } : {}),
    ...(fields.payday !== undefined ? { payday: Math.min(31, Math.max(1, Math.round(fields.payday))) } : {}),
    ...(fields.savingsGoal !== undefined ? { savingsGoal: roundMoney(fields.savingsGoal) } : {}),
    ...(fields.notificationsEnabled !== undefined ? { notificationsEnabled: fields.notificationsEnabled } : {}),
    ...(fields.browserNotifications !== undefined ? { browserNotifications: fields.browserNotifications } : {}),
    ...(fields.theme !== undefined ? { theme: fields.theme } : {}),
    ...(fields.securityPinHash !== undefined ? { securityPinHash: fields.securityPinHash.slice(0, 128) } : {}),
    ...(fields.activeMonthKey !== undefined ? { activeMonthKey: fields.activeMonthKey } : {}),
    updatedAt: new Date().toISOString(),
  };
  saveLocalDb(sortState({ ...state, profile }));
}

export function createStoreLocal(input: {
  name: string;
  category: StoreCategory;
  ownerName?: string;
  phone?: string;
  address?: string;
  debtCap: number;
}): string {
  const state = loadLocalDb();
  const storeId = makeSafeId('store');
  const cat = CATEGORY_MAP[input.category];
  const now = new Date().toISOString();
  const store: Store = {
    id: storeId,
    ownerId: LOCAL_USER_ID,
    name: input.name.trim().slice(0, 80),
    category: input.category,
    icon: cat.emoji,
    imageUrl: CATEGORY_IMAGES[input.category] ?? '',
    ownerName: (input.ownerName ?? '').trim().slice(0, 80),
    phone: (input.phone ?? '').trim().slice(0, 30),
    address: (input.address ?? '').trim().slice(0, 160),
    debtCap: roundMoney(Math.max(0, input.debtCap)),
    totalDebts: 0,
    totalPaid: 0,
    remainingBalance: 0,
    isArchived: false,
    lastTransactionAt: '',
    createdAt: now,
    updatedAt: now,
  };
  saveLocalDb(sortState({ ...state, stores: [...state.stores, store] }));
  return storeId;
}

export function seedDefaultStoresLocal(): number {
  const state = loadLocalDb();
  const existingIds = new Set(state.stores.map((s) => s.id));
  const now = new Date().toISOString();
  const toAdd: Store[] = [];

  for (const preset of DEFAULT_STORES_PRESET) {
    if (existingIds.has(preset.id)) continue;
    const cat = CATEGORY_MAP[preset.category];
    toAdd.push({
      id: preset.id,
      ownerId: LOCAL_USER_ID,
      name: preset.name,
      category: preset.category,
      icon: cat.emoji,
      imageUrl: CATEGORY_IMAGES[preset.category] ?? '',
      ownerName: '',
      phone: '',
      address: '',
      debtCap: preset.debtCap,
      totalDebts: 0,
      totalPaid: 0,
      remainingBalance: 0,
      isArchived: false,
      lastTransactionAt: '',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toAdd.length > 0) {
    saveLocalDb(sortState({ ...state, stores: [...state.stores, ...toAdd] }));
  }
  return toAdd.length;
}

export function updateStoreDetailsLocal(
  storeId: string,
  fields: {
    name: string;
    category: StoreCategory;
    ownerName: string;
    phone: string;
    address: string;
    debtCap: number;
    isArchived?: boolean;
  }
): void {
  const state = loadLocalDb();
  const cat = CATEGORY_MAP[fields.category];
  const now = new Date().toISOString();
  const stores = state.stores.map((s) =>
    s.id === storeId
      ? {
          ...s,
          name: fields.name.trim().slice(0, 80),
          category: fields.category,
          icon: cat.emoji,
          imageUrl: CATEGORY_IMAGES[fields.category] ?? '',
          ownerName: fields.ownerName.trim().slice(0, 80),
          phone: fields.phone.trim().slice(0, 30),
          address: fields.address.trim().slice(0, 160),
          debtCap: roundMoney(Math.max(0, fields.debtCap)),
          ...(fields.isArchived !== undefined ? { isArchived: fields.isArchived } : {}),
          updatedAt: now,
        }
      : s
  );
  saveLocalDb(sortState({ ...state, stores }));
}

export function safeDeleteStoreLocal(store: Store): void {
  if (store.totalDebts > 0 || store.totalPaid > 0) {
    throw new Error('لا يمكن حذف محل لديه سجلات مالية أو ديون مسجلة لحماية دقة حساباتك.');
  }
  const state = loadLocalDb();
  saveLocalDb(
    sortState({
      ...state,
      stores: state.stores.filter((s) => s.id !== store.id),
    })
  );
}

export function recordNewDebtLocal(
  profile: UserProfile,
  input: {
    store: Store;
    debtorName?: string;
    amount: number;
    date: string;
    description: string;
    notes: string;
    dueDate?: string;
    entryMethod: EntryMethod;
    nextDebtNumber: number;
    clientMutationId: string;
  }
): { debtId: string; txId: string } {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون مبلغ الدين أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const debtId = `debt-${input.clientMutationId}`;
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const now = new Date().toISOString();

  let state = loadLocalDb();
  if (state.transactions.some((t) => t.id === txId)) {
    return { debtId, txId };
  }

  const store = state.stores.find((s) => s.id === input.store.id);
  if (!store) throw new Error('المحل المحدد غير موجود.');

  state = ensureBudgetInState(state, monthKey, profile.monthlySalary, profile.savingsGoal);
  const budget = state.budgets.find((b) => b.monthKey === monthKey);
  if (budget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة ولا يمكن إضافة ديون جديدة لها.`);
  }

  const updatedTotalDebts = roundMoney(store.totalDebts + amount);
  const updatedRemaining = roundMoney(Math.max(0, updatedTotalDebts - store.totalPaid));

  const debtCard: DebtCard = {
    id: debtId,
    ownerId: LOCAL_USER_ID,
    debtNumber: Math.max(1, Math.round(input.nextDebtNumber)),
    storeId: store.id,
    storeName: store.name,
    ...(input.debtorName?.trim() ? { debtorName: input.debtorName.trim().slice(0, 100) } : {}),
    originalDate: input.date,
    originMonthKey: monthKey,
    currentMonthKey: monthKey,
    isRolledOver: false,
    rolledFromMonth: '',
    originalAmount: amount,
    paidAmount: 0,
    remainingAmount: amount,
    status: 'unpaid',
    description: input.description.trim().slice(0, 240),
    notes: input.notes.trim().slice(0, 500),
    dueDate: (input.dueDate ?? '').slice(0, 20),
    entryMethod: input.entryMethod,
    createdAt: now,
    updatedAt: now,
  };

  const transaction: Transaction = {
    id: txId,
    ownerId: LOCAL_USER_ID,
    clientMutationId: input.clientMutationId.slice(0, 80),
    storeId: store.id,
    storeName: store.name,
    debtId,
    type: 'debt',
    amount,
    monthKey,
    date: input.date,
    time: timeStr,
    description: (input.description.trim() || `دين جديد - ${store.name}`).slice(0, 240),
    notes: input.notes.trim().slice(0, 500),
    entryMethod: input.entryMethod,
    createdAt: now,
  };

  state = {
    ...state,
    stores: state.stores.map((s) =>
      s.id === store.id
        ? {
            ...s,
            totalDebts: updatedTotalDebts,
            remainingBalance: updatedRemaining,
            lastTransactionAt: `${input.date} ${timeStr}`,
            updatedAt: now,
          }
        : s
    ),
    debts: [debtCard, ...state.debts],
    transactions: [transaction, ...state.transactions],
    budgets: state.budgets.map((b) =>
      b.monthKey === monthKey
        ? { ...b, newDebts: roundMoney(b.newDebts + amount), updatedAt: now }
        : b
    ),
  };

  state = appendCapAlert(state, store.name, store.id, updatedRemaining, store.debtCap, monthKey, {
    notificationsEnabled: profile.notificationsEnabled,
    browserNotifications: profile.browserNotifications,
  });

  saveLocalDb(sortState(state));
  return { debtId, txId };
}

export function recordDebtPaymentLocal(
  profile: UserProfile,
  input: {
    debt: DebtCard;
    amount: number;
    date: string;
    description?: string;
    notes?: string;
    entryMethod: EntryMethod;
    clientMutationId: string;
  }
): { txId: string } {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون مبلغ السداد أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const now = new Date().toISOString();

  let state = loadLocalDb();
  if (state.transactions.some((t) => t.id === txId)) {
    return { txId };
  }

  const debt = state.debts.find((d) => d.id === input.debt.id);
  if (!debt) throw new Error('بطاقة الدين غير موجودة.');
  if (debt.status === 'paid' || debt.remainingAmount <= 0) {
    throw new Error('هذا الدين مسدد بالكامل بالفعل.');
  }
  if (amount > debt.remainingAmount + 0.01) {
    throw new Error(`مبلغ السداد يتجاوز الرصيد المتبقي للدين (${formatDZD(debt.remainingAmount)}).`);
  }

  const store = state.stores.find((s) => s.id === debt.storeId);
  if (!store) throw new Error('المحل المرتبط غير موجود.');

  state = ensureBudgetInState(state, monthKey, profile.monthlySalary, profile.savingsGoal);
  const budget = state.budgets.find((b) => b.monthKey === monthKey);
  if (budget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة ولا يمكن تسجيل سداد بها.`);
  }

  const newPaid = roundMoney(Math.min(debt.originalAmount, debt.paidAmount + amount));
  const rawRem = roundMoney(Math.max(0, debt.originalAmount - newPaid));
  const newRemaining = rawRem <= 0.01 ? 0 : rawRem;
  const newStatus = newRemaining === 0 ? 'paid' : 'partial';

  const newStorePaid = roundMoney(store.totalPaid + amount);
  const newStoreRemaining = roundMoney(Math.max(0, store.totalDebts - newStorePaid));

  const transaction: Transaction = {
    id: txId,
    ownerId: LOCAL_USER_ID,
    clientMutationId: input.clientMutationId.slice(0, 80),
    storeId: debt.storeId,
    storeName: debt.storeName,
    debtId: debt.id,
    type: 'payment',
    amount,
    monthKey,
    date: input.date,
    time: timeStr,
    description: (
      input.description?.trim() ||
      (newStatus === 'paid'
        ? `سداد كلي - دين #${String(debt.debtNumber).padStart(3, '0')}`
        : `سداد جزئي - دين #${String(debt.debtNumber).padStart(3, '0')}`)
    ).slice(0, 240),
    notes: (input.notes ?? '').trim().slice(0, 500),
    entryMethod: input.entryMethod,
    createdAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      debts: state.debts.map((d) =>
        d.id === debt.id
          ? {
              ...d,
              paidAmount: newPaid,
              remainingAmount: newRemaining,
              status: newStatus,
              updatedAt: now,
            }
          : d
      ),
      stores: state.stores.map((s) =>
        s.id === store.id
          ? {
              ...s,
              totalPaid: newStorePaid,
              remainingBalance: newStoreRemaining,
              lastTransactionAt: `${input.date} ${timeStr}`,
              updatedAt: now,
            }
          : s
      ),
      transactions: [transaction, ...state.transactions],
      budgets: state.budgets.map((b) =>
        b.monthKey === monthKey
          ? { ...b, totalPaid: roundMoney(b.totalPaid + amount), updatedAt: now }
          : b
      ),
    })
  );

  return { txId };
}

export function updateDebtRecordLocal(
  profile: UserProfile,
  debtId: string,
  fields: {
    debtorName?: string;
    originalAmount: number;
    originalDate: string;
    description?: string;
    notes?: string;
  }
): void {
  const newAmount = roundMoney(fields.originalAmount);
  if (!Number.isFinite(newAmount) || newAmount <= 0) {
    throw new Error('يجب أن يكون مبلغ الدين أكبر من صفر.');
  }
  const newDate = (fields.originalDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
    throw new Error('يرجى تحديد تاريخ صحيح للدين.');
  }

  let state = loadLocalDb();
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) throw new Error('سجل الدين غير موجود.');

  const store = state.stores.find((s) => s.id === debt.storeId);
  if (!store) throw new Error('المحل المرتبط غير موجود.');

  const originBudget = state.budgets.find((b) => b.monthKey === debt.originMonthKey);
  if (originBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(debt.originMonthKey)} مغلقة ولا يمكن تعديل ديونها.`);
  }

  const newMonthKey = newDate.slice(0, 7);
  state = ensureBudgetInState(state, newMonthKey, profile.monthlySalary, profile.savingsGoal);
  const targetBudget = state.budgets.find((b) => b.monthKey === newMonthKey);
  if (targetBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(newMonthKey)} مغلقة ولا يمكن نقل الدين إليها.`);
  }

  if (newAmount + 0.01 < debt.paidAmount) {
    throw new Error(
      `لا يمكن تقليل مبلغ الدين إلى أقل من المبلغ المسدد حالياً (${formatDZD(debt.paidAmount)}). عدّل السداد أولاً.`
    );
  }

  const now = new Date().toISOString();
  const amountDelta = roundMoney(newAmount - debt.originalAmount);
  const newRemainingRaw = roundMoney(Math.max(0, newAmount - debt.paidAmount));
  const newRemaining = newRemainingRaw <= 0.01 ? 0 : newRemainingRaw;
  const newStatus: DebtCard['status'] =
    newRemaining === 0 ? 'paid' : debt.paidAmount > 0 ? 'partial' : 'unpaid';

  const cleanDebtor = fields.debtorName !== undefined ? fields.debtorName.trim().slice(0, 100) : debt.debtorName;
  const cleanDesc =
    fields.description !== undefined
      ? fields.description.trim().slice(0, 240)
      : cleanDebtor || debt.description;

  const updatedTotalDebts = roundMoney(Math.max(0, store.totalDebts + amountDelta));
  const updatedStoreRemaining = roundMoney(Math.max(0, updatedTotalDebts - store.totalPaid));

  // Keep rolled-over currentMonthKey if the debt was already carried forward
  const nextCurrentMonth = debt.isRolledOver ? debt.currentMonthKey : newMonthKey;

  state = {
    ...state,
    debts: state.debts.map((d) =>
      d.id === debt.id
        ? {
            ...d,
            ...(cleanDebtor ? { debtorName: cleanDebtor } : {}),
            originalAmount: newAmount,
            originalDate: newDate,
            originMonthKey: newMonthKey,
            currentMonthKey: nextCurrentMonth,
            remainingAmount: newRemaining,
            status: newStatus,
            description: cleanDesc,
            ...(fields.notes !== undefined ? { notes: fields.notes.trim().slice(0, 500) } : {}),
            updatedAt: now,
          }
        : d
    ),
    stores: state.stores.map((s) =>
      s.id === store.id
        ? {
            ...s,
            totalDebts: updatedTotalDebts,
            remainingBalance: updatedStoreRemaining,
            updatedAt: now,
          }
        : s
    ),
    transactions: state.transactions.map((t) =>
      t.debtId === debt.id && t.type === 'debt'
        ? {
            ...t,
            amount: newAmount,
            date: newDate,
            monthKey: newMonthKey,
            description: cleanDesc || t.description,
            ...(fields.notes !== undefined ? { notes: fields.notes.trim().slice(0, 500) } : {}),
          }
        : t
    ),
    budgets: state.budgets.map((b) => {
      let nextNewDebts = b.newDebts;
      if (b.monthKey === debt.originMonthKey) {
        nextNewDebts = roundMoney(Math.max(0, nextNewDebts - debt.originalAmount));
      }
      if (b.monthKey === newMonthKey) {
        nextNewDebts = roundMoney(nextNewDebts + newAmount);
      }
      if (nextNewDebts === b.newDebts) return b;
      return { ...b, newDebts: nextNewDebts, updatedAt: now };
    }),
  };

  if (amountDelta > 0) {
    state = appendCapAlert(
      state,
      store.name,
      store.id,
      updatedStoreRemaining,
      store.debtCap,
      newMonthKey,
      {
        notificationsEnabled: profile.notificationsEnabled,
        browserNotifications: profile.browserNotifications,
      }
    );
  }

  saveLocalDb(sortState(state));
}

export function updatePaymentTransactionLocal(
  profile: UserProfile,
  txId: string,
  newAmountRaw: number,
  newDate: string
): void {
  const newAmount = roundMoney(newAmountRaw);
  if (!Number.isFinite(newAmount) || newAmount <= 0) {
    throw new Error('يجب أن يكون مبلغ السداد أكبر من صفر.');
  }
  const cleanDate = (newDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('يرجى تحديد تاريخ صحيح للسداد.');
  }

  let state = loadLocalDb();
  const tx = state.transactions.find((t) => t.id === txId && t.type === 'payment');
  if (!tx) throw new Error('عملية السداد غير موجودة.');

  const oldBudget = state.budgets.find((b) => b.monthKey === tx.monthKey);
  if (oldBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(tx.monthKey)} مغلقة ولا يمكن تعديل السداد فيها.`);
  }

  const newMonthKey = cleanDate.slice(0, 7);
  state = ensureBudgetInState(state, newMonthKey, profile.monthlySalary, profile.savingsGoal);
  const newBudget = state.budgets.find((b) => b.monthKey === newMonthKey);
  if (newBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(newMonthKey)} مغلقة ولا يمكن نقل السداد إليها.`);
  }

  const debt = state.debts.find((d) => d.id === tx.debtId);
  if (!debt) throw new Error('سجل الدين المرتبط غير موجود.');
  const store = state.stores.find((s) => s.id === debt.storeId);
  if (!store) throw new Error('المحل المرتبط غير موجود.');

  const otherPayments = roundMoney(
    state.transactions
      .filter((t) => t.debtId === debt.id && t.type === 'payment' && t.id !== tx.id)
      .reduce((s, t) => s + t.amount, 0)
  );
  const maxAllowed = roundMoney(Math.max(0, debt.originalAmount - otherPayments));
  if (newAmount > maxAllowed + 0.01) {
    throw new Error(`المبلغ يتجاوز الرصيد المتبقي للدين (${formatDZD(maxAllowed)}).`);
  }

  const now = new Date().toISOString();
  const nextDebtPaid = roundMoney(Math.min(debt.originalAmount, otherPayments + newAmount));
  const rawRem = roundMoney(Math.max(0, debt.originalAmount - nextDebtPaid));
  const nextDebtRem = rawRem <= 0.01 ? 0 : rawRem;
  const nextDebtStatus: DebtCard['status'] =
    nextDebtRem === 0 ? 'paid' : nextDebtPaid > 0 ? 'partial' : 'unpaid';

  const payDelta = roundMoney(newAmount - tx.amount);
  const nextStorePaid = roundMoney(Math.max(0, store.totalPaid + payDelta));
  const nextStoreRem = roundMoney(Math.max(0, store.totalDebts - nextStorePaid));

  state = {
    ...state,
    transactions: state.transactions.map((t) =>
      t.id === tx.id ? { ...t, amount: newAmount, date: cleanDate, monthKey: newMonthKey } : t
    ),
    debts: state.debts.map((d) =>
      d.id === debt.id
        ? {
            ...d,
            paidAmount: nextDebtPaid,
            remainingAmount: nextDebtRem,
            status: nextDebtStatus,
            updatedAt: now,
          }
        : d
    ),
    stores: state.stores.map((s) =>
      s.id === store.id
        ? {
            ...s,
            totalPaid: nextStorePaid,
            remainingBalance: nextStoreRem,
            updatedAt: now,
          }
        : s
    ),
    budgets: state.budgets.map((b) => {
      let nextPaid = b.totalPaid;
      if (b.monthKey === tx.monthKey) {
        nextPaid = roundMoney(Math.max(0, nextPaid - tx.amount));
      }
      if (b.monthKey === newMonthKey) {
        nextPaid = roundMoney(nextPaid + newAmount);
      }
      if (nextPaid === b.totalPaid) return b;
      return { ...b, totalPaid: nextPaid, updatedAt: now };
    }),
  };

  saveLocalDb(sortState(state));
}

export function recordCashExpenseLocal(
  profile: UserProfile,
  input: {
    amount: number;
    date: string;
    description: string;
    notes: string;
    storeId?: string;
    storeName?: string;
    entryMethod: EntryMethod;
    clientMutationId: string;
  }
): string {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون المبلغ أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const now = new Date().toISOString();

  let state = loadLocalDb();
  if (state.transactions.some((t) => t.id === txId)) return txId;

  state = ensureBudgetInState(state, monthKey, profile.monthlySalary, profile.savingsGoal);
  const budget = state.budgets.find((b) => b.monthKey === monthKey);
  if (budget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة.`);
  }

  const transaction: Transaction = {
    id: txId,
    ownerId: LOCAL_USER_ID,
    clientMutationId: input.clientMutationId.slice(0, 80),
    storeId: input.storeId ?? '',
    storeName: (input.storeName ?? 'مصروف نقدي').slice(0, 80),
    debtId: '',
    type: 'cash_expense',
    amount,
    monthKey,
    date: input.date,
    time: timeStr,
    description: (input.description.trim() || 'مصروف نقدي يومي').slice(0, 240),
    notes: input.notes.trim().slice(0, 500),
    entryMethod: input.entryMethod,
    createdAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      transactions: [transaction, ...state.transactions],
      budgets: state.budgets.map((b) =>
        b.monthKey === monthKey
          ? { ...b, cashExpenses: roundMoney(b.cashExpenses + amount), updatedAt: now }
          : b
      ),
    })
  );

  return txId;
}

export function updateBudgetSettingsLocal(
  monthKey: string,
  salary: number,
  savingsTarget: number
): void {
  let state = loadLocalDb();
  assertMonthOpen(state, monthKey, 'تعديل إعدادات الراتب أو الادخار');
  state = ensureBudgetInState(state, monthKey, salary, savingsTarget);
  const now = new Date().toISOString();
  state = {
    ...state,
    budgets: state.budgets.map((b) =>
      b.monthKey === monthKey
        ? {
            ...b,
            salary: roundMoney(Math.max(0, salary)),
            savingsTarget: roundMoney(Math.max(0, savingsTarget)),
            updatedAt: now,
          }
        : b
    ),
  };
  saveLocalDb(sortState(state));
}

export function executeSafeMonthlyRolloverLocal(
  profile: UserProfile,
  fromMonth: string,
  toMonth: string,
  newMonthSalary: number,
  newMonthSavingsTarget: number,
  options?: { updateProfileSalary?: boolean }
): {
  alreadyCompleted: boolean;
  carriedCount: number;
  carriedAmount: number;
  carriedCashBalance: number;
  carriedCashDeficit: number;
} {
  const rolloverId = `${fromMonth}_to_${toMonth}`;
  let state = loadLocalDb();

  const existingLog = state.rollovers.find((r) => r.id === rolloverId);
  if (existingLog) {
    if (state.profile && state.profile.activeMonthKey !== toMonth) {
      saveLocalDb(
        sortState({
          ...state,
          profile: { ...state.profile, activeMonthKey: toMonth, updatedAt: new Date().toISOString() },
        })
      );
    }
    return {
      alreadyCompleted: true,
      carriedCount: existingLog.carriedDebtsCount,
      carriedAmount: existingLog.carriedAmount,
      carriedCashBalance: existingLog.carriedCashBalance ?? 0,
      carriedCashDeficit: existingLog.carriedCashDeficit ?? 0,
    };
  }

  const now = new Date().toISOString();
  const unpaidToCarry = state.debts.filter(
    (d) => d.status !== 'paid' && d.remainingAmount > 0 && d.currentMonthKey <= fromMonth
  );
  const carriedCount = unpaidToCarry.length;
  const carriedAmount = roundMoney(unpaidToCarry.reduce((s, d) => s + d.remainingAmount, 0));
  const unpaidIds = new Set(unpaidToCarry.map((d) => d.id));

  const unpaidMonthly = state.monthlyDebts.filter(
    (d) => d.remainingAmount > 0 && (d.monthKey || (d.originalDueDate || d.paymentDate).slice(0, 7)) <= fromMonth
  );
  const carriedMonthlyDebtsCount = unpaidMonthly.length;
  const carriedMonthlyDebtsAmount = roundMoney(
    unpaidMonthly.reduce((s, d) => s + d.remainingAmount, 0)
  );

  const unpaidExternal = state.externalDebts.filter((d) => d.remainingAmount > 0);
  const carriedExternalDebtsCount = unpaidExternal.length;
  const carriedExternalDebtsAmount = roundMoney(
    unpaidExternal.reduce((s, d) => s + d.remainingAmount, 0)
  );

  state = ensureBudgetInState(state, fromMonth, profile.monthlySalary, profile.savingsGoal);
  const fromBudget = state.budgets.find((b) => b.monthKey === fromMonth);
  const fromFinancials = computeMonthlyFinancials({
    activeMonthKey: fromMonth,
    salary: fromBudget?.salary ?? profile.monthlySalary,
    savingsGoal: fromBudget?.savingsTarget ?? profile.savingsGoal,
    openingCashBalance: fromBudget?.openingCashBalance ?? 0,
    stores: state.stores,
    debts: state.debts,
    transactions: state.transactions,
    dailyPurchases: state.dailyPurchases,
    externalDebts: state.externalDebts,
    monthlyDebts: state.monthlyDebts,
    otherIncomes: state.otherIncomes,
    budgets: state.budgets,
    rollovers: state.rollovers,
  });

  const carriedCashBalance = fromFinancials.closingCashBalance;
  const carriedCashDeficit = fromFinancials.cashDeficit;
  const closedAt = `${getTodayDateKey()} ${getCurrentTimeString()}`;

  let budgets = state.budgets.map((b) =>
    b.monthKey === fromMonth
      ? {
          ...b,
          status: 'closed' as const,
          closedAt,
          openingCashBalance: fromFinancials.openingCashBalance,
          closingCashBalance: carriedCashBalance,
          cashDeficit: carriedCashDeficit,
          otherIncome: fromFinancials.otherIncome,
          updatedAt: now,
        }
      : b
  );

  if (!budgets.some((b) => b.monthKey === toMonth)) {
    budgets = [
      ...budgets,
      {
        id: toMonth,
        ownerId: LOCAL_USER_ID,
        monthKey: toMonth,
        salary: roundMoney(newMonthSalary),
        cashExpenses: 0,
        newDebts: 0,
        rolledOverDebts: carriedAmount,
        totalPaid: 0,
        savingsTarget: roundMoney(newMonthSavingsTarget),
        status: 'open',
        closedAt: '',
        rolloverFromMonth: fromMonth,
        openingCashBalance: carriedCashBalance,
        closingCashBalance: carriedCashBalance,
        cashDeficit: carriedCashDeficit,
        otherIncome: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];
  } else {
    budgets = budgets.map((b) =>
      b.monthKey === toMonth && b.status !== 'closed'
        ? {
            ...b,
            rolledOverDebts: carriedAmount,
            openingCashBalance: carriedCashBalance,
            rolloverFromMonth: fromMonth,
            updatedAt: now,
          }
        : b
    );
  }

  const debts = state.debts.map((d) =>
    unpaidIds.has(d.id)
      ? {
          ...d,
          currentMonthKey: toMonth,
          isRolledOver: true,
          rolledFromMonth: fromMonth,
          updatedAt: now,
        }
      : d
  );

  const rolloverLog: RolloverLog = {
    id: rolloverId,
    ownerId: LOCAL_USER_ID,
    fromMonth,
    toMonth,
    carriedDebtsCount: carriedCount,
    carriedAmount,
    carriedCashBalance,
    carriedCashDeficit,
    carriedMonthlyDebtsCount,
    carriedMonthlyDebtsAmount,
    carriedExternalDebtsCount,
    carriedExternalDebtsAmount,
    status: 'completed',
    createdAt: now,
  };

  const deficitNote =
    carriedCashDeficit > 0
      ? ` كما تم ترحيل عجز نقدي مستقل بقيمة ${formatDZD(carriedCashDeficit)}.`
      : carriedCashBalance > 0
      ? ` كما تم ترحيل فائض نقدي بقيمة ${formatDZD(carriedCashBalance)}.`
      : '';

  const notifId = `notif-rollover-${rolloverId}`;
  const notif: AppNotification = {
    id: notifId,
    ownerId: LOCAL_USER_ID,
    type: 'rollover',
    title: `تم ترحيل شهر ${formatMonthArabic(fromMonth)} بنجاح`,
    message: `تم فتح ميزانية ${formatMonthArabic(toMonth)} وترحيل ${carriedCount} دين محل غير مسدد بقيمة ${formatDZD(carriedAmount)}.${deficitNote}`,
    storeId: '',
    dedupeKey: notifId,
    read: false,
    createdAt: now,
  };

  const shouldUpdateProfileSalary = Boolean(options?.updateProfileSalary);

  saveLocalDb(
    sortState({
      ...state,
      profile: state.profile
        ? {
            ...state.profile,
            activeMonthKey: toMonth,
            ...(shouldUpdateProfileSalary
              ? {
                  monthlySalary: roundMoney(newMonthSalary),
                  savingsGoal: roundMoney(newMonthSavingsTarget),
                }
              : {}),
            updatedAt: now,
          }
        : null,
      budgets,
      debts,
      rollovers: [rolloverLog, ...state.rollovers],
      notifications: [notif, ...state.notifications.filter((n) => n.id !== notifId)],
    })
  );

  triggerBrowserNotification(
    'اكتمل الترحيل الشهري',
    `تم ترحيل ${carriedCount} دين (${formatDZD(carriedAmount)}) إلى ${formatMonthArabic(toMonth)}.${deficitNote}`,
    profile.browserNotifications
  );

  return {
    alreadyCompleted: false,
    carriedCount,
    carriedAmount,
    carriedCashBalance,
    carriedCashDeficit,
  };
}

/** Audited reopen action for a closed month requiring an explicit reason. */
export function reopenClosedMonthLocal(monthKey: string, reason: string): void {
  const cleanReason = reason.trim().slice(0, 300);
  if (!cleanReason) {
    throw new Error('يرجى إدخال سبب واضح لإعادة فتح الشهر المغلق.');
  }
  const state = loadLocalDb();
  const target = state.budgets.find((b) => b.monthKey === monthKey);
  if (!target) {
    throw new Error('ميزانية الشهر غير موجودة.');
  }
  if (target.status !== 'closed') {
    throw new Error('هذا الشهر مفتوح بالفعل.');
  }
  const now = new Date().toISOString();
  const notifId = `notif-reopen-${monthKey}-${Date.now()}`;
  const notif: AppNotification = {
    id: notifId,
    ownerId: LOCAL_USER_ID,
    type: 'system',
    title: `إعادة فتح شهر ${formatMonthArabic(monthKey)}`,
    message: `تمت إعادة فتح الشهر المغلق للسبب: ${cleanReason}`,
    storeId: '',
    dedupeKey: notifId,
    read: false,
    createdAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      budgets: state.budgets.map((b) =>
        b.monthKey === monthKey
          ? { ...b, status: 'open' as const, reopenedAt: now, reopenReason: cleanReason, updatedAt: now }
          : b
      ),
      rollovers: state.rollovers.map((r) =>
        r.fromMonth === monthKey ? { ...r, reopenedAt: now, reopenReason: cleanReason } : r
      ),
      notifications: [notif, ...state.notifications],
    })
  );
}

export function markNotificationReadLocal(notifId: string): void {
  const state = loadLocalDb();
  saveLocalDb({
    ...state,
    notifications: state.notifications.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
  });
}

export function deleteNotificationLocal(notifId: string): void {
  const state = loadLocalDb();
  saveLocalDb({
    ...state,
    notifications: state.notifications.filter((n) => n.id !== notifId),
  });
}

export function markAllNotificationsReadLocal(): void {
  const state = loadLocalDb();
  saveLocalDb({
    ...state,
    notifications: state.notifications.map((n) => ({ ...n, read: true })),
  });
}

export function ensurePaydayAndOverdueAlertsLocal(): void {
  const state = loadLocalDb();
  const profile = state.profile;
  if (!profile || !profile.notificationsEnabled) return;

  const today = new Date();
  const todayKey = getTodayDateKey();
  const monthKey = getCurrentMonthKey();
  const added: AppNotification[] = [];
  const existingIds = new Set(state.notifications.map((n) => n.id));
  const now = new Date().toISOString();

  if (today.getDate() === profile.payday) {
    const id = `notif-payday-${monthKey}`;
    if (!existingIds.has(id)) {
      added.push({
        id,
        ownerId: LOCAL_USER_ID,
        type: 'payday',
        title: 'اليوم يوم استلام الراتب!',
        message: `تذكير: راتبك الشهري (${formatDZD(profile.monthlySalary)}) يستحق اليوم. يمكنك مراجعة الديون وتخطيط ميزانية الشهر.`,
        storeId: '',
        dedupeKey: id,
        read: false,
        createdAt: now,
      });
    }
  }

  for (const due of listOpenDues(state)) {
    const kind = getDueStage(due, today);
    if (!kind) continue;
    const id = `notif-${kind}-${due.key}-${due.dueDate}`;
    if (existingIds.has(id)) continue;
    const isOverdue = kind === 'overdue';
    added.push({
      id,
      ownerId: LOCAL_USER_ID,
      type: kind,
      title: (isOverdue ? `دين متأخر السداد: ${due.name}` : getDueTitle(due, todayKey)).slice(0, 120),
      message: isOverdue
        ? `المبلغ المتبقي ${formatDZD(due.remaining)} تجاوز تاريخ السداد (${due.dueDate}).`
        : getDueMessage(due),
      storeId: due.storeId,
      dedupeKey: id,
      read: false,
      createdAt: now,
    });
  }

  if (added.length > 0) {
    saveLocalDb(sortState({ ...state, notifications: [...added, ...state.notifications] }));
  }
}

export function submitContactMessageLocal(subject: string, message: string): void {
  const state = loadLocalDb();
  const msg: ContactMessage = {
    id: makeSafeId('msg'),
    ownerId: LOCAL_USER_ID,
    subject: subject.trim().slice(0, 120),
    message: message.trim().slice(0, 1500),
    email: '',
    createdAt: new Date().toISOString(),
  };
  saveLocalDb(sortState({ ...state, contactMessages: [msg, ...state.contactMessages] }));
}

/** Resolves to false when the user cancels the Android save dialog. */
export async function exportFullJsonBackupLocal(): Promise<boolean> {
  const state = loadLocalDb();
  const blob = new Blob(
    [
      JSON.stringify(
        {
          app: 'ميزانيتي',
          exportedAt: new Date().toISOString(),
          version: 1,
          ...state,
        },
        null,
        2
      ),
    ],
    { type: 'application/json;charset=utf-8' }
  );
  return saveFile(blob, `mizaniyati-backup-${getTodayDateKey()}.json`);
}

export function importFullJsonBackupLocal(rawJson: string): void {
  const parsed = JSON.parse(rawJson) as Partial<LocalDatabaseState>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.stores)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح.');
  }
  createLocalDbBackup('pre_json_import');
  const next: LocalDatabaseState = {
    profile: parsed.profile ?? null,
    stores: Array.isArray(parsed.stores) ? parsed.stores : [],
    debts: Array.isArray(parsed.debts) ? parsed.debts : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    rollovers: Array.isArray(parsed.rollovers) ? parsed.rollovers : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
    externalDebts: Array.isArray(parsed.externalDebts) ? parsed.externalDebts : [],
    monthlyDebts: Array.isArray(parsed.monthlyDebts) ? parsed.monthlyDebts : [],
    dailyPurchases: Array.isArray(parsed.dailyPurchases) ? parsed.dailyPurchases : [],
    otherIncomes: Array.isArray(parsed.otherIncomes) ? parsed.otherIncomes : [],
    trash: Array.isArray(parsed.trash) ? parsed.trash : [],
    receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
  };
  saveLocalDb(sortState(next));
}

export function deleteTransactionLocal(txId: string): void {
  const state = loadLocalDb();
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) {
    throw new Error('العملية غير موجودة أو تم حذفها بالفعل.');
  }

  const budget = state.budgets.find((b) => b.monthKey === tx.monthKey);
  if (budget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(tx.monthKey)} مغلقة ولا يمكن حذف عمليات منها.`);
  }

  const now = new Date().toISOString();
  let nextTransactions = state.transactions.filter((t) => t.id !== txId);
  let nextDebts = state.debts;
  let nextStores = state.stores;
  let nextBudgets = state.budgets;

  if (tx.type === 'debt') {
    const linkedDebt = tx.debtId ? state.debts.find((d) => d.id === tx.debtId) : undefined;
    if (linkedDebt) {
      const hasPayments =
        linkedDebt.paidAmount > 0 ||
        nextTransactions.some((t) => t.type === 'payment' && t.debtId === linkedDebt.id);
      if (hasPayments) {
        throw new Error('لا يمكن حذف هذا الدين لأنه مرتبط بعمليات سداد. يرجى حذف عمليات السداد الخاصة به أولاً.');
      }
      nextDebts = state.debts.filter((d) => d.id !== linkedDebt.id);
    }

    if (tx.storeId) {
      const latestStoreTx = nextTransactions
        .filter((t) => t.storeId === tx.storeId)
        .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
      nextStores = state.stores.map((s) => {
        if (s.id !== tx.storeId) return s;
        const totalDebts = roundMoney(Math.max(0, s.totalDebts - tx.amount));
        const remainingBalance = roundMoney(Math.max(0, totalDebts - s.totalPaid));
        return {
          ...s,
          totalDebts,
          remainingBalance,
          lastTransactionAt: latestStoreTx ? `${latestStoreTx.date} ${latestStoreTx.time}` : '',
          updatedAt: now,
        };
      });
    }

    nextBudgets = state.budgets.map((b) =>
      b.monthKey === tx.monthKey
        ? { ...b, newDebts: roundMoney(Math.max(0, b.newDebts - tx.amount)), updatedAt: now }
        : b
    );
  } else if (tx.type === 'payment') {
    if (tx.debtId) {
      nextDebts = state.debts.map((d) => {
        if (d.id !== tx.debtId) return d;
        const paidAmount = roundMoney(Math.max(0, d.paidAmount - tx.amount));
        const rawRem = roundMoney(Math.max(0, d.originalAmount - paidAmount));
        const remainingAmount = rawRem <= 0.01 ? 0 : rawRem;
        const status: DebtCard['status'] =
          paidAmount <= 0.01 ? 'unpaid' : remainingAmount === 0 ? 'paid' : 'partial';
        return {
          ...d,
          paidAmount,
          remainingAmount,
          status,
          updatedAt: now,
        };
      });
    }

    if (tx.storeId) {
      const latestStoreTx = nextTransactions
        .filter((t) => t.storeId === tx.storeId)
        .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
      nextStores = state.stores.map((s) => {
        if (s.id !== tx.storeId) return s;
        const totalPaid = roundMoney(Math.max(0, s.totalPaid - tx.amount));
        const remainingBalance = roundMoney(Math.max(0, s.totalDebts - totalPaid));
        return {
          ...s,
          totalPaid,
          remainingBalance,
          lastTransactionAt: latestStoreTx ? `${latestStoreTx.date} ${latestStoreTx.time}` : '',
          updatedAt: now,
        };
      });
    }

    nextBudgets = state.budgets.map((b) =>
      b.monthKey === tx.monthKey
        ? { ...b, totalPaid: roundMoney(Math.max(0, b.totalPaid - tx.amount)), updatedAt: now }
        : b
    );
  } else if (tx.type === 'cash_expense') {
    nextBudgets = state.budgets.map((b) =>
      b.monthKey === tx.monthKey
        ? { ...b, cashExpenses: roundMoney(Math.max(0, b.cashExpenses - tx.amount)), updatedAt: now }
        : b
    );
  }

  const trashEntry: TrashItem = {
    id: makeSafeId('trash'),
    entityType: 'transaction',
    label: tx.description || tx.storeName || (tx.type === 'payment' ? 'سداد' : tx.type === 'debt' ? 'دين' : 'مصروف'),
    amount: tx.amount,
    date: tx.date,
    deletedAt: now,
    payload: {
      tx,
      linkedDebt:
        tx.type === 'debt' && tx.debtId
          ? state.debts.find((d) => d.id === tx.debtId) ?? null
          : null,
    },
  };

  saveLocalDb(
    sortState({
      ...state,
      stores: nextStores,
      debts: nextDebts,
      transactions: nextTransactions,
      budgets: nextBudgets,
      trash: [trashEntry, ...state.trash].slice(0, 200),
    })
  );
}

export function deleteDebtLocal(debtId: string): void {
  const state = loadLocalDb();
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) {
    throw new Error('سجل الدين غير موجود أو تم حذفه بالفعل.');
  }

  const originBudget = state.budgets.find((b) => b.monthKey === debt.originMonthKey);
  if (originBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(debt.originMonthKey)} مغلقة ولا يمكن حذف ديون منها.`);
  }

  const linkedTxs = state.transactions.filter((t) => t.debtId === debt.id);
  for (const tx of linkedTxs) {
    const b = state.budgets.find((mb) => mb.monthKey === tx.monthKey);
    if (b?.status === 'closed') {
      throw new Error(`توجد عملية مرتبطة ضمن شهر مغلق (${formatMonthArabic(tx.monthKey)}) ولا يمكن حذفها.`);
    }
  }

  const linkedTxIds = new Set(linkedTxs.map((t) => t.id));
  const nextTransactions = state.transactions.filter((t) => !linkedTxIds.has(t.id));
  const nextDebts = state.debts.filter((d) => d.id !== debt.id);
  const now = new Date().toISOString();

  // Reverse store totals accurately from linked transactions/debt
  const removedPaymentsTotal = roundMoney(
    linkedTxs.filter((t) => t.type === 'payment').reduce((sum, t) => sum + t.amount, 0)
  );
  const latestStoreTx = nextTransactions
    .filter((t) => t.storeId === debt.storeId)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];

  const nextStores = state.stores.map((s) => {
    if (s.id !== debt.storeId) return s;
    const totalDebts = roundMoney(Math.max(0, s.totalDebts - debt.originalAmount));
    const totalPaid = roundMoney(Math.max(0, s.totalPaid - removedPaymentsTotal));
    const remainingBalance = roundMoney(Math.max(0, totalDebts - totalPaid));
    return {
      ...s,
      totalDebts,
      totalPaid,
      remainingBalance,
      lastTransactionAt: latestStoreTx ? `${latestStoreTx.date} ${latestStoreTx.time}` : '',
      updatedAt: now,
    };
  });

  // Reverse monthly budget totals for the debt origin month and any payment months
  const paymentsByMonth = new Map<string, number>();
  for (const tx of linkedTxs) {
    if (tx.type === 'payment') {
      paymentsByMonth.set(tx.monthKey, roundMoney((paymentsByMonth.get(tx.monthKey) ?? 0) + tx.amount));
    }
  }

  const nextBudgets = state.budgets.map((b) => {
    const debtDelta = b.monthKey === debt.originMonthKey ? debt.originalAmount : 0;
    const payDelta = paymentsByMonth.get(b.monthKey) ?? 0;
    if (debtDelta === 0 && payDelta === 0) return b;
    return {
      ...b,
      newDebts: roundMoney(Math.max(0, b.newDebts - debtDelta)),
      totalPaid: roundMoney(Math.max(0, b.totalPaid - payDelta)),
      updatedAt: now,
    };
  });

  const trashEntry: TrashItem = {
    id: makeSafeId('trash'),
    entityType: 'debt',
    label: `${debt.storeName} — دين #${String(debt.debtNumber).padStart(3, '0')}`,
    amount: debt.originalAmount,
    date: debt.originalDate,
    deletedAt: now,
    payload: { debt, linkedTxs },
  };

  saveLocalDb(
    sortState({
      ...state,
      stores: nextStores,
      debts: nextDebts,
      transactions: nextTransactions,
      budgets: nextBudgets,
      trash: [trashEntry, ...state.trash].slice(0, 200),
    })
  );
}

export function createExternalDebtLocal(input: {
  personName: string;
  debtName: string;
  amount: number;
  dueDate: string;
}): ExternalDebt {
  const personName = input.personName.trim().slice(0, 80);
  const debtName = input.debtName.trim().slice(0, 120);
  const amount = roundMoney(input.amount);
  if (!personName) throw new Error('يرجى إدخال اسم الشخص.');
  if (amount <= 0) throw new Error('يجب أن يكون المبلغ أكبر من صفر.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) throw new Error('يرجى اختيار تاريخ سداد صحيح.');

  const now = new Date().toISOString();
  const entry: ExternalDebt = {
    id: makeSafeId('ext'),
    personName,
    debtName: debtName || 'دين خارجي',
    amount,
    paidAmount: 0,
    remainingAmount: amount,
    dueDate: input.dueDate,
    status: 'unpaid',
    createdAt: now,
    updatedAt: now,
  };

  const state = loadLocalDb();
  saveLocalDb(sortState({ ...state, externalDebts: [...state.externalDebts, entry] }));
  return entry;
}

export function recordExternalDebtPaymentLocal(
  id: string,
  paymentAmount: number,
  options?: {
    paymentDate?: string;
    fundingSource?: FundingSource;
    clientMutationId?: string;
    note?: string;
  }
): void {
  const pay = roundMoney(paymentAmount);
  if (pay <= 0) throw new Error('يجب أن يكون مبلغ السداد أكبر من صفر.');

  const state = loadLocalDb();
  const target = state.externalDebts.find((d) => d.id === id);
  if (!target) throw new Error('الدين الخارجي غير موجود.');

  const mutationId = options?.clientMutationId || makeSafeId('extpay-mut');
  const existingHistory = Array.isArray(target.paymentHistory) ? target.paymentHistory : [];
  if (existingHistory.some((p) => p.clientMutationId === mutationId)) {
    return; // Idempotent duplicate guard
  }

  const paymentDate =
    options?.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(options.paymentDate)
      ? options.paymentDate
      : getTodayDateKey();
  const paymentMonthKey = paymentDate.slice(0, 7);
  assertMonthOpen(state, paymentMonthKey, 'تسجيل سداد دين خارجي');

  if (target.remainingAmount <= 0) throw new Error('هذا الدين مسدد بالكامل بالفعل.');
  if (pay > target.remainingAmount + 0.01) {
    throw new Error(`مبلغ السداد يتجاوز المبلغ المتبقي (${formatDZD(target.remainingAmount)}).`);
  }

  const paidAmount = roundMoney(Math.min(target.amount, target.paidAmount + pay));
  const rawRem = roundMoney(Math.max(0, target.amount - paidAmount));
  const remainingAmount = rawRem <= 0.01 ? 0 : rawRem;
  const status: ExternalDebt['status'] =
    remainingAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

  const now = new Date().toISOString();
  const record: DebtPaymentRecord = {
    id: makeSafeId('extpay'),
    clientMutationId: mutationId,
    amount: pay,
    date: paymentDate,
    monthKey: paymentMonthKey,
    fundingSource: options?.fundingSource === 'external' ? 'external' : 'salary',
    ...(options?.note ? { note: options.note.trim().slice(0, 200) } : {}),
    createdAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      externalDebts: state.externalDebts.map((d) =>
        d.id === id
          ? {
              ...d,
              paidAmount,
              remainingAmount,
              status,
              paymentHistory: [...existingHistory, record],
              updatedAt: now,
            }
          : d
      ),
    })
  );
}

export function deleteExternalDebtLocal(id: string): void {
  const state = loadLocalDb();
  const target = state.externalDebts.find((d) => d.id === id);
  if (target && Array.isArray(target.paymentHistory)) {
    for (const p of target.paymentHistory) {
      assertMonthOpen(state, p.monthKey, 'حذف دين خارجي مسدد في هذا الشهر');
    }
  }
  const trashList = target
    ? [
        {
          id: makeSafeId('trash'),
          entityType: 'external_debt' as const,
          label: `${target.personName} — ${target.debtName}`,
          amount: target.amount,
          date: target.dueDate,
          deletedAt: new Date().toISOString(),
          payload: target,
        },
        ...state.trash,
      ].slice(0, 200)
    : state.trash;
  saveLocalDb(
    sortState({
      ...state,
      externalDebts: state.externalDebts.filter((d) => d.id !== id),
      trash: trashList,
    })
  );
}

// =========================================================================
// Independent Monthly Debts (paid directly from the monthly salary)
// =========================================================================

export function createMonthlyDebtLocal(input: {
  name: string;
  amount: number;
  paymentDate: string;
  monthKey?: string;
  notes?: string;
}): MonthlyDebt {
  const name = input.name.trim().slice(0, 100);
  const amount = roundMoney(input.amount);
  const notes = (input.notes || '').trim().slice(0, 200);
  if (!name) throw new Error('يرجى إدخال اسم الدين الشهري.');
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('يجب أن يكون المبلغ أكبر من صفر.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)) {
    throw new Error('يرجى اختيار تاريخ سداد صحيح.');
  }

  const monthKey =
    input.monthKey && /^\d{4}-\d{2}$/.test(input.monthKey)
      ? input.monthKey
      : input.paymentDate.slice(0, 7);

  const state = loadLocalDb();
  assertMonthOpen(state, monthKey, 'إضافة دين شهري جديد');

  const now = new Date().toISOString();
  const entry: MonthlyDebt = {
    id: makeSafeId('mdebt'),
    name,
    amount,
    paidAmount: 0,
    remainingAmount: amount,
    paymentDate: input.paymentDate,
    originalDueDate: input.paymentDate,
    monthKey,
    status: 'unpaid',
    notes,
    paymentHistory: [],
    createdAt: now,
    updatedAt: now,
  };

  saveLocalDb(sortState({ ...state, monthlyDebts: [...state.monthlyDebts, entry] }));
  return entry;
}

export function recordMonthlyDebtPaymentLocal(
  id: string,
  paymentAmount: number,
  paymentDate?: string,
  options?: {
    fundingSource?: FundingSource;
    clientMutationId?: string;
    note?: string;
  }
): void {
  const pay = roundMoney(paymentAmount);
  if (!Number.isFinite(pay) || pay <= 0) {
    throw new Error('يجب أن يكون مبلغ السداد أكبر من صفر.');
  }

  const state = loadLocalDb();
  const target = state.monthlyDebts.find((d) => d.id === id);
  if (!target) throw new Error('الدين الشهري غير موجود.');

  const mutationId = options?.clientMutationId || makeSafeId('mdpay-mut');
  const existingHistory = Array.isArray(target.paymentHistory) ? target.paymentHistory : [];
  if (existingHistory.some((p) => p.clientMutationId === mutationId)) {
    return; // Idempotent duplicate guard
  }

  const actualPayDate =
    paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ? paymentDate : getTodayDateKey();
  const payMonthKey = actualPayDate.slice(0, 7);
  assertMonthOpen(state, payMonthKey, 'تسجيل سداد دين شهري');

  if (target.remainingAmount <= 0) throw new Error('هذا الدين مسدد بالكامل بالفعل.');
  if (pay > target.remainingAmount + 0.01) {
    throw new Error(`مبلغ السداد يتجاوز المبلغ المتبقي (${formatDZD(target.remainingAmount)}).`);
  }

  const paidAmount = roundMoney(Math.min(target.amount, target.paidAmount + pay));
  const rawRem = roundMoney(Math.max(0, target.amount - paidAmount));
  const remainingAmount = rawRem <= 0.01 ? 0 : rawRem;
  const status: MonthlyDebt['status'] =
    remainingAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

  // Preserve original due date so partial/full payments never erase due date history.
  const preservedDueDate = target.originalDueDate || target.paymentDate;
  const now = new Date().toISOString();
  const record: DebtPaymentRecord = {
    id: makeSafeId('mdpay'),
    clientMutationId: mutationId,
    amount: pay,
    date: actualPayDate,
    monthKey: payMonthKey,
    fundingSource: options?.fundingSource === 'external' ? 'external' : 'salary',
    ...(options?.note ? { note: options.note.trim().slice(0, 200) } : {}),
    createdAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      monthlyDebts: state.monthlyDebts.map((d) =>
        d.id === id
          ? {
              ...d,
              paidAmount,
              remainingAmount,
              status,
              originalDueDate: preservedDueDate,
              paymentDate: preservedDueDate,
              paymentHistory: [...existingHistory, record],
              updatedAt: now,
            }
          : d
      ),
    })
  );
}

export function deleteMonthlyDebtLocal(id: string): void {
  const state = loadLocalDb();
  const target = state.monthlyDebts.find((d) => d.id === id);
  if (target) {
    assertMonthOpen(
      state,
      target.monthKey || (target.originalDueDate || target.paymentDate).slice(0, 7),
      'حذف دين شهري'
    );
    if (Array.isArray(target.paymentHistory)) {
      for (const p of target.paymentHistory) {
        assertMonthOpen(state, p.monthKey, 'حذف دين شهري مسدد في هذا الشهر');
      }
    }
  }
  const trashList = target
    ? [
        {
          id: makeSafeId('trash'),
          entityType: 'monthly_debt' as const,
          label: target.name,
          amount: target.amount,
          date: target.originalDueDate || target.paymentDate,
          deletedAt: new Date().toISOString(),
          payload: target,
        },
        ...state.trash,
      ].slice(0, 200)
    : state.trash;
  saveLocalDb(
    sortState({
      ...state,
      monthlyDebts: state.monthlyDebts.filter((d) => d.id !== id),
      trash: trashList,
    })
  );
}

export function setScopePaidAmountLocal(
  profile: UserProfile,
  input: {
    storeId?: string;
    monthKey?: string;
    targetPaid: number;
  }
): void {
  const desiredRaw = roundMoney(input.targetPaid);
  if (!Number.isFinite(desiredRaw) || desiredRaw < 0) {
    throw new Error('يرجى إدخال مبلغ مسدد صحيح.');
  }

  let state = loadLocalDb();
  const scopeDebts = state.debts
    .filter((d) => {
      if (input.storeId && input.storeId !== 'all' && d.storeId !== input.storeId) return false;
      if (input.monthKey && d.originMonthKey !== input.monthKey) return false;
      return true;
    })
    .sort((a, b) => a.originalDate.localeCompare(b.originalDate) || a.debtNumber - b.debtNumber);

  const totalDebtAmount = roundMoney(scopeDebts.reduce((s, d) => s + d.originalAmount, 0));
  if (totalDebtAmount <= 0) {
    throw new Error('لا توجد ديون مسجلة لتسجيل مبلغ مسدد عليها.');
  }

  const targetPaid = roundMoney(Math.min(totalDebtAmount, desiredRaw));
  const scopePayments = state.transactions
    .filter((t) => {
      if (t.type !== 'payment') return false;
      if (input.storeId && input.storeId !== 'all' && t.storeId !== input.storeId) return false;
      if (input.monthKey && t.monthKey !== input.monthKey) return false;
      return true;
    })
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const currentPaid = roundMoney(scopePayments.reduce((s, t) => s + t.amount, 0));
  const diff = roundMoney(targetPaid - currentPaid);
  if (Math.abs(diff) <= 0.01) return;

  const targetMonth = input.monthKey || getCurrentMonthKey();
  const targetBudget = state.budgets.find((b) => b.monthKey === targetMonth);
  if (targetBudget?.status === 'closed') {
    throw new Error(`ميزانية شهر ${formatMonthArabic(targetMonth)} مغلقة ولا يمكن تعديل السداد فيها.`);
  }

  const now = new Date().toISOString();
  const today = getTodayDateKey();
  const timeStr = getCurrentTimeString();

  if (diff > 0) {
    // Increase paid amount FIFO across unpaid/partial debts
    let remainingToPay = diff;
    const payDate = input.monthKey && input.monthKey !== getCurrentMonthKey() ? `${input.monthKey}-01` : today;
    const payMonth = payDate.slice(0, 7);

    state = ensureBudgetInState(state, payMonth, profile.monthlySalary, profile.savingsGoal);
    const createdTxs: Transaction[] = [];
    const debtUpdates = new Map<string, { paidAmount: number; remainingAmount: number; status: DebtCard['status'] }>();
    const storePayDeltas = new Map<string, number>();

    for (const debt of scopeDebts) {
      if (remainingToPay <= 0.01) break;
      if (debt.remainingAmount <= 0) continue;

      const payChunk = roundMoney(Math.min(debt.remainingAmount, remainingToPay));
      if (payChunk <= 0) continue;

      const newPaid = roundMoney(Math.min(debt.originalAmount, debt.paidAmount + payChunk));
      const rawRem = roundMoney(Math.max(0, debt.originalAmount - newPaid));
      const newRem = rawRem <= 0.01 ? 0 : rawRem;
      const newStatus: DebtCard['status'] = newRem === 0 ? 'paid' : 'partial';

      debtUpdates.set(debt.id, { paidAmount: newPaid, remainingAmount: newRem, status: newStatus });
      storePayDeltas.set(debt.storeId, roundMoney((storePayDeltas.get(debt.storeId) ?? 0) + payChunk));

      const mutId = makeSafeId('payedit');
      createdTxs.push({
        id: `tx-${mutId}`,
        ownerId: LOCAL_USER_ID,
        clientMutationId: mutId,
        storeId: debt.storeId,
        storeName: debt.storeName,
        debtId: debt.id,
        type: 'payment',
        amount: payChunk,
        monthKey: payMonth,
        date: payDate,
        time: timeStr,
        description:
          newStatus === 'paid'
            ? `سداد كلي - دين #${String(debt.debtNumber).padStart(3, '0')}`
            : `سداد جزئي - دين #${String(debt.debtNumber).padStart(3, '0')}`,
        notes: 'تعديل مباشر من السجل اليومي',
        entryMethod: 'manual',
        createdAt: now,
      });

      remainingToPay = roundMoney(remainingToPay - payChunk);
    }

    const totalApplied = roundMoney(createdTxs.reduce((s, t) => s + t.amount, 0));
    if (totalApplied <= 0) {
      throw new Error('جميع الديون في هذا النطاق مسددة بالكامل بالفعل.');
    }

    saveLocalDb(
      sortState({
        ...state,
        debts: state.debts.map((d) => {
          const upd = debtUpdates.get(d.id);
          return upd ? { ...d, ...upd, updatedAt: now } : d;
        }),
        stores: state.stores.map((s) => {
          const delta = storePayDeltas.get(s.id);
          if (!delta) return s;
          const totalPaid = roundMoney(s.totalPaid + delta);
          return {
            ...s,
            totalPaid,
            remainingBalance: roundMoney(Math.max(0, s.totalDebts - totalPaid)),
            lastTransactionAt: `${payDate} ${timeStr}`,
            updatedAt: now,
          };
        }),
        transactions: [...createdTxs, ...state.transactions],
        budgets: state.budgets.map((b) =>
          b.monthKey === payMonth
            ? { ...b, totalPaid: roundMoney(b.totalPaid + totalApplied), updatedAt: now }
            : b
        ),
      })
    );
  } else {
    // Decrease paid amount by reversing newest payments in scope
    let remainingToReverse = roundMoney(Math.abs(diff));
    const removedTxIds = new Set<string>();
    const txUpdates = new Map<string, number>();
    const debtReverse = new Map<string, number>();
    const storeReverse = new Map<string, number>();
    const budgetReverse = new Map<string, number>();

    for (const tx of scopePayments) {
      if (remainingToReverse <= 0.01) break;
      const b = state.budgets.find((mb) => mb.monthKey === tx.monthKey);
      if (b?.status === 'closed') continue;

      const revChunk = roundMoney(Math.min(tx.amount, remainingToReverse));
      if (revChunk <= 0) continue;

      if (revChunk >= tx.amount - 0.01) {
        removedTxIds.add(tx.id);
      } else {
        txUpdates.set(tx.id, roundMoney(tx.amount - revChunk));
      }

      if (tx.debtId) {
        debtReverse.set(tx.debtId, roundMoney((debtReverse.get(tx.debtId) ?? 0) + revChunk));
      }
      if (tx.storeId) {
        storeReverse.set(tx.storeId, roundMoney((storeReverse.get(tx.storeId) ?? 0) + revChunk));
      }
      budgetReverse.set(tx.monthKey, roundMoney((budgetReverse.get(tx.monthKey) ?? 0) + revChunk));
      remainingToReverse = roundMoney(remainingToReverse - revChunk);
    }

    saveLocalDb(
      sortState({
        ...state,
        transactions: state.transactions
          .filter((t) => !removedTxIds.has(t.id))
          .map((t) => (txUpdates.has(t.id) ? { ...t, amount: txUpdates.get(t.id)! } : t)),
        debts: state.debts.map((d) => {
          const rev = debtReverse.get(d.id);
          if (!rev) return d;
          const paidAmount = roundMoney(Math.max(0, d.paidAmount - rev));
          const rawRem = roundMoney(Math.max(0, d.originalAmount - paidAmount));
          const remainingAmount = rawRem <= 0.01 ? 0 : rawRem;
          const status: DebtCard['status'] =
            paidAmount <= 0.01 ? 'unpaid' : remainingAmount === 0 ? 'paid' : 'partial';
          return { ...d, paidAmount, remainingAmount, status, updatedAt: now };
        }),
        stores: state.stores.map((s) => {
          const rev = storeReverse.get(s.id);
          if (!rev) return s;
          const totalPaid = roundMoney(Math.max(0, s.totalPaid - rev));
          return {
            ...s,
            totalPaid,
            remainingBalance: roundMoney(Math.max(0, s.totalDebts - totalPaid)),
            updatedAt: now,
          };
        }),
        budgets: state.budgets.map((b) => {
          const rev = budgetReverse.get(b.monthKey);
          if (!rev) return b;
          return {
            ...b,
            totalPaid: roundMoney(Math.max(0, b.totalPaid - rev)),
            updatedAt: now,
          };
        }),
      })
    );
  }
}

export function resetAllLocalData(): void {
  saveLocalDb(emptyState());
}

// =========================================================================
// Independent Daily Purchases (Date + Amount ONLY — Zero Store/Debt Links)
// =========================================================================

export function createDailyPurchaseLocal(input: {
  date: string;
  amount: number;
  entryMethod?: 'manual' | 'voice' | 'scan';
  receiptId?: string;
}): DailyPurchase {
  const date = input.date.trim();
  const amount = roundMoney(input.amount);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('يرجى اختيار تاريخ صحيح.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('المبلغ إلزامي ويجب أن يكون أكبر من صفر.');
  }
  const state = loadLocalDb();
  assertMonthOpen(state, date.slice(0, 7), 'إضافة مشتريات يومية');

  const now = new Date().toISOString();
  const entry: DailyPurchase = {
    id: makeSafeId('dp'),
    date,
    amount,
    entryMethod: input.entryMethod ?? 'manual',
    ...(input.receiptId ? { receiptId: input.receiptId } : {}),
    createdAt: now,
    updatedAt: now,
  };
  saveLocalDb(
    sortState({
      ...state,
      dailyPurchases: [entry, ...state.dailyPurchases],
    })
  );
  return entry;
}

export function updateDailyPurchaseLocal(
  id: string,
  input: { date: string; amount: number }
): DailyPurchase {
  const date = input.date.trim();
  const amount = roundMoney(input.amount);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('يرجى اختيار تاريخ صحيح.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('المبلغ إلزامي ويجب أن يكون أكبر من صفر.');
  }
  const state = loadLocalDb();
  const existing = state.dailyPurchases.find((p) => p.id === id);
  if (!existing) {
    throw new Error('عملية الشراء غير موجودة.');
  }
  assertMonthOpen(state, existing.date.slice(0, 7), 'تعديل مشتريات يومية');
  assertMonthOpen(state, date.slice(0, 7), 'نقل مشتريات يومية إلى شهر مغلق');

  const updated: DailyPurchase = {
    ...existing,
    date,
    amount,
    updatedAt: new Date().toISOString(),
  };
  saveLocalDb(
    sortState({
      ...state,
      dailyPurchases: state.dailyPurchases.map((p) => (p.id === id ? updated : p)),
    })
  );
  return updated;
}

export function deleteDailyPurchaseLocal(id: string): void {
  const state = loadLocalDb();
  const target = state.dailyPurchases.find((p) => p.id === id);
  if (target) {
    assertMonthOpen(state, target.date.slice(0, 7), 'حذف مشتريات يومية');
  }
  const trashList = target
    ? [
        {
          id: makeSafeId('trash'),
          entityType: 'daily_purchase' as const,
          label: `مشتريات يومية (${target.date})`,
          amount: target.amount,
          date: target.date,
          deletedAt: new Date().toISOString(),
          payload: target,
        },
        ...state.trash,
      ].slice(0, 200)
    : state.trash;
  saveLocalDb(
    sortState({
      ...state,
      dailyPurchases: state.dailyPurchases.filter((p) => p.id !== id),
      trash: trashList,
    })
  );
}

// =========================================================================
// Other Actual Cash Income (Distinct from Monthly Salary)
// =========================================================================

export function createOtherIncomeLocal(input: {
  label: string;
  amount: number;
  date: string;
  source?: string;
  notes?: string;
  clientMutationId?: string;
}): OtherIncomeEntry {
  const label = input.label.trim().slice(0, 120);
  const amount = roundMoney(input.amount);
  const date = input.date.trim();
  if (!label) throw new Error('يرجى إدخال وصف الإيراد.');
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('يجب أن يكون مبلغ الإيراد أكبر من صفر.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('يرجى اختيار تاريخ صحيح.');
  }
  const monthKey = date.slice(0, 7);
  const state = loadLocalDb();
  assertMonthOpen(state, monthKey, 'تسجيل إيراد إضافي');

  const mutationId = input.clientMutationId || makeSafeId('inc-mut');
  const existing = (state.otherIncomes ?? []).find((x) => x.clientMutationId === mutationId);
  if (existing) return existing;

  const now = new Date().toISOString();
  const entry: OtherIncomeEntry = {
    id: makeSafeId('inc'),
    clientMutationId: mutationId,
    label,
    amount,
    date,
    monthKey,
    ...(input.source ? { source: input.source.trim().slice(0, 80) } : {}),
    ...(input.notes ? { notes: input.notes.trim().slice(0, 240) } : {}),
    createdAt: now,
    updatedAt: now,
  };

  saveLocalDb(
    sortState({
      ...state,
      otherIncomes: [entry, ...(state.otherIncomes ?? [])],
    })
  );
  return entry;
}

export function updateOtherIncomeLocal(
  id: string,
  input: { label: string; amount: number; date: string; source?: string; notes?: string }
): OtherIncomeEntry {
  const label = input.label.trim().slice(0, 120);
  const amount = roundMoney(input.amount);
  const date = input.date.trim();
  if (!label) throw new Error('يرجى إدخال وصف الإيراد.');
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('يجب أن يكون مبلغ الإيراد أكبر من صفر.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('يرجى اختيار تاريخ صحيح.');
  }

  const state = loadLocalDb();
  const list = state.otherIncomes ?? [];
  const existing = list.find((x) => x.id === id);
  if (!existing) throw new Error('الإيراد الإضافي غير موجود.');

  assertMonthOpen(state, existing.monthKey, 'تعديل إيراد إضافي');
  assertMonthOpen(state, date.slice(0, 7), 'نقل إيراد إضافي إلى شهر مغلق');

  const updated: OtherIncomeEntry = {
    ...existing,
    label,
    amount,
    date,
    monthKey: date.slice(0, 7),
    source: input.source !== undefined ? input.source.trim().slice(0, 80) : existing.source,
    notes: input.notes !== undefined ? input.notes.trim().slice(0, 240) : existing.notes,
    updatedAt: new Date().toISOString(),
  };

  saveLocalDb(
    sortState({
      ...state,
      otherIncomes: list.map((x) => (x.id === id ? updated : x)),
    })
  );
  return updated;
}

export function deleteOtherIncomeLocal(id: string): void {
  const state = loadLocalDb();
  const list = state.otherIncomes ?? [];
  const target = list.find((x) => x.id === id);
  if (target) {
    assertMonthOpen(state, target.monthKey, 'حذف إيراد إضافي');
  }
  const trashList = target
    ? [
        {
          id: makeSafeId('trash'),
          entityType: 'other_income' as const,
          label: target.label,
          amount: target.amount,
          date: target.date,
          deletedAt: new Date().toISOString(),
          payload: target,
        },
        ...state.trash,
      ].slice(0, 200)
    : state.trash;

  saveLocalDb(
    sortState({
      ...state,
      otherIncomes: list.filter((x) => x.id !== id),
      trash: trashList,
    })
  );
}

// =========================================================================
// Trash Bin Restore / Permanent Delete (Balance & Relation Safe)
// =========================================================================

export function restoreTrashItemLocal(trashId: string): void {
  let state = loadLocalDb();
  const item = state.trash.find((t) => t.id === trashId);
  if (!item) throw new Error('العنصر غير موجود في سلة المحذوفات.');
  const now = new Date().toISOString();

  if (item.entityType === 'daily_purchase') {
    const dp = item.payload as DailyPurchase;
    assertMonthOpen(state, dp.date.slice(0, 7), 'استعادة مشتريات يومية');
    if (state.dailyPurchases.some((p) => p.id === dp.id)) {
      throw new Error('هذه العملية موجودة بالفعل.');
    }
    saveLocalDb(
      sortState({
        ...state,
        dailyPurchases: [dp, ...state.dailyPurchases],
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
    return;
  }

  if (item.entityType === 'other_income') {
    const inc = item.payload as OtherIncomeEntry;
    assertMonthOpen(state, inc.monthKey || inc.date.slice(0, 7), 'استعادة إيراد إضافي');
    if ((state.otherIncomes ?? []).some((x) => x.id === inc.id)) {
      throw new Error('هذا الإيراد موجود بالفعل.');
    }
    saveLocalDb(
      sortState({
        ...state,
        otherIncomes: [inc, ...(state.otherIncomes ?? [])],
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
    return;
  }

  if (item.entityType === 'external_debt') {
    const ext = item.payload as ExternalDebt;
    if (Array.isArray(ext.paymentHistory)) {
      for (const p of ext.paymentHistory) {
        assertMonthOpen(state, p.monthKey, 'استعادة دين خارجي مرتبط بشهر مغلق');
      }
    }
    if (state.externalDebts.some((d) => d.id === ext.id)) {
      throw new Error('هذا الدين الخارجي موجود بالفعل.');
    }
    saveLocalDb(
      sortState({
        ...state,
        externalDebts: [ext, ...state.externalDebts],
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
    return;
  }

  if (item.entityType === 'monthly_debt') {
    const md = item.payload as MonthlyDebt;
    assertMonthOpen(
      state,
      md.monthKey || (md.originalDueDate || md.paymentDate).slice(0, 7),
      'استعادة دين شهري'
    );
    if (Array.isArray(md.paymentHistory)) {
      for (const p of md.paymentHistory) {
        assertMonthOpen(state, p.monthKey, 'استعادة دين شهري مرتبط بسداد في شهر مغلق');
      }
    }
    if (state.monthlyDebts.some((d) => d.id === md.id)) {
      throw new Error('هذا الدين الشهري موجود بالفعل.');
    }
    saveLocalDb(
      sortState({
        ...state,
        monthlyDebts: [md, ...state.monthlyDebts],
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
    return;
  }

  if (item.entityType === 'transaction') {
    const { tx, linkedDebt } = item.payload as { tx: Transaction; linkedDebt?: DebtCard | null };
    if (state.transactions.some((t) => t.id === tx.id)) {
      throw new Error('هذه العملية موجودة بالفعل.');
    }
    assertMonthOpen(state, tx.monthKey, 'استعادة عملية مالية');

    let nextDebts = state.debts;
    let nextStores = state.stores;
    let nextBudgets = state.budgets;

    if (tx.type === 'debt') {
      if (linkedDebt && !state.debts.some((d) => d.id === linkedDebt.id)) {
        nextDebts = [linkedDebt, ...state.debts];
      }
      if (tx.storeId) {
        nextStores = state.stores.map((s) => {
          if (s.id !== tx.storeId) return s;
          const totalDebts = roundMoney(s.totalDebts + tx.amount);
          return {
            ...s,
            totalDebts,
            remainingBalance: roundMoney(Math.max(0, totalDebts - s.totalPaid)),
            updatedAt: now,
          };
        });
      }
      nextBudgets = state.budgets.map((b) =>
        b.monthKey === tx.monthKey
          ? { ...b, newDebts: roundMoney(b.newDebts + tx.amount), updatedAt: now }
          : b
      );
    } else if (tx.type === 'payment') {
      if (tx.debtId) {
        nextDebts = state.debts.map((d) => {
          if (d.id !== tx.debtId) return d;
          const paidAmount = roundMoney(Math.min(d.originalAmount, d.paidAmount + tx.amount));
          const rawRem = roundMoney(Math.max(0, d.originalAmount - paidAmount));
          const remainingAmount = rawRem <= 0.01 ? 0 : rawRem;
          const status: DebtCard['status'] =
            remainingAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
          return { ...d, paidAmount, remainingAmount, status, updatedAt: now };
        });
      }
      if (tx.storeId) {
        nextStores = state.stores.map((s) => {
          if (s.id !== tx.storeId) return s;
          const totalPaid = roundMoney(s.totalPaid + tx.amount);
          return {
            ...s,
            totalPaid,
            remainingBalance: roundMoney(Math.max(0, s.totalDebts - totalPaid)),
            updatedAt: now,
          };
        });
      }
      nextBudgets = state.budgets.map((b) =>
        b.monthKey === tx.monthKey
          ? { ...b, totalPaid: roundMoney(b.totalPaid + tx.amount), updatedAt: now }
          : b
      );
    } else if (tx.type === 'cash_expense') {
      nextBudgets = state.budgets.map((b) =>
        b.monthKey === tx.monthKey
          ? { ...b, cashExpenses: roundMoney(b.cashExpenses + tx.amount), updatedAt: now }
          : b
      );
    }

    saveLocalDb(
      sortState({
        ...state,
        stores: nextStores,
        debts: nextDebts,
        transactions: [tx, ...state.transactions],
        budgets: nextBudgets,
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
    return;
  }

  if (item.entityType === 'debt') {
    const { debt, linkedTxs } = item.payload as { debt: DebtCard; linkedTxs: Transaction[] };
    assertMonthOpen(state, debt.originMonthKey, 'استعادة بطاقة دين');
    for (const t of linkedTxs) {
      assertMonthOpen(state, t.monthKey, 'استعادة عمليات مرتبطة ببطاقة دين');
    }
    if (state.debts.some((d) => d.id === debt.id)) {
      throw new Error('بطاقة الدين موجودة بالفعل.');
    }
    const existingTxIds = new Set(state.transactions.map((t) => t.id));
    const restoreTxs = linkedTxs.filter((t) => !existingTxIds.has(t.id));
    const addedPaymentsTotal = roundMoney(
      restoreTxs.filter((t) => t.type === 'payment').reduce((s, t) => s + t.amount, 0)
    );
    const paymentsByMonth = new Map<string, number>();
    restoreTxs.forEach((t) => {
      if (t.type === 'payment') {
        paymentsByMonth.set(t.monthKey, roundMoney((paymentsByMonth.get(t.monthKey) ?? 0) + t.amount));
      }
    });

    const nextStores = state.stores.map((s) => {
      if (s.id !== debt.storeId) return s;
      const totalDebts = roundMoney(s.totalDebts + debt.originalAmount);
      const totalPaid = roundMoney(s.totalPaid + addedPaymentsTotal);
      return {
        ...s,
        totalDebts,
        totalPaid,
        remainingBalance: roundMoney(Math.max(0, totalDebts - totalPaid)),
        updatedAt: now,
      };
    });

    const nextBudgets = state.budgets.map((b) => {
      const dDelta = b.monthKey === debt.originMonthKey ? debt.originalAmount : 0;
      const pDelta = paymentsByMonth.get(b.monthKey) ?? 0;
      if (!dDelta && !pDelta) return b;
      return {
        ...b,
        newDebts: roundMoney(b.newDebts + dDelta),
        totalPaid: roundMoney(b.totalPaid + pDelta),
        updatedAt: now,
      };
    });

    saveLocalDb(
      sortState({
        ...state,
        stores: nextStores,
        debts: [debt, ...state.debts],
        transactions: [...restoreTxs, ...state.transactions],
        budgets: nextBudgets,
        trash: state.trash.filter((t) => t.id !== trashId),
      })
    );
  }
}

export function permanentlyDeleteTrashItemLocal(trashId: string): void {
  const state = loadLocalDb();
  saveLocalDb(
    sortState({
      ...state,
      trash: state.trash.filter((t) => t.id !== trashId),
    })
  );
}

export function emptyTrashLocal(): void {
  const state = loadLocalDb();
  saveLocalDb(sortState({ ...state, trash: [] }));
}

// =========================================================================
// Receipt Archive Metadata (paired with IndexedDB images in receiptStore.ts)
// =========================================================================

export function addArchivedReceiptMetaLocal(meta: ArchivedReceiptMeta): void {
  const state = loadLocalDb();
  saveLocalDb(
    sortState({
      ...state,
      receipts: [meta, ...state.receipts.filter((r) => r.id !== meta.id)],
    })
  );
}

export function deleteArchivedReceiptMetaLocal(id: string): void {
  const state = loadLocalDb();
  saveLocalDb(
    sortState({
      ...state,
      receipts: state.receipts.filter((r) => r.id !== id),
    })
  );
}


