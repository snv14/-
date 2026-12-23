import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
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
import { CATEGORY_IMAGES, CATEGORY_MAP, DEFAULT_STORES_PRESET } from './constants';
import type {
  AppNotification,
  AppTheme,
  ContactMessage,
  DebtCard,
  EntryMethod,
  MonthlyBudget,
  NotificationType,
  RolloverLog,
  Store,
  StoreCategory,
  Transaction,
  UserProfile,
} from '../types/finance';

function userDocRef(uid: string) {
  return doc(db, 'users', uid);
}

function storeDocRef(uid: string, storeId: string) {
  return doc(db, 'users', uid, 'stores', storeId);
}

function debtDocRef(uid: string, debtId: string) {
  return doc(db, 'users', uid, 'debts', debtId);
}

function txDocRef(uid: string, txId: string) {
  return doc(db, 'users', uid, 'transactions', txId);
}

function budgetDocRef(uid: string, monthKey: string) {
  return doc(db, 'users', uid, 'budgets', monthKey);
}

function rolloverDocRef(uid: string, rolloverId: string) {
  return doc(db, 'users', uid, 'rollovers', rolloverId);
}

function notifDocRef(uid: string, notifId: string) {
  return doc(db, 'users', uid, 'notifications', notifId);
}

export function triggerBrowserNotification(title: string, body: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png', dir: 'rtl', lang: 'ar' });
    } catch {
      // Ignore browser notification errors in restricted iframes
    }
  }
}

export async function upsertInitialProfile(
  uid: string,
  payload: {
    fullName: string;
    email: string;
    avatarId: string;
    monthlySalary: number;
    payday: number;
    savingsGoal: number;
    notificationsEnabled: boolean;
    browserNotifications: boolean;
    theme: AppTheme;
    securityPinHash?: string;
    onboardingComplete: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const monthKey = getCurrentMonthKey();
  try {
    const existingSnap = await getDoc(userDocRef(uid));
    if (existingSnap.exists()) {
      await updateDoc(userDocRef(uid), {
        fullName: payload.fullName.trim().slice(0, 120),
        email: payload.email.trim().slice(0, 160),
        avatarId: payload.avatarId.slice(0, 40),
        monthlySalary: roundMoney(payload.monthlySalary),
        payday: Math.min(31, Math.max(1, Math.round(payload.payday))),
        savingsGoal: roundMoney(payload.savingsGoal),
        notificationsEnabled: payload.notificationsEnabled,
        browserNotifications: payload.browserNotifications,
        theme: payload.theme,
        ...(payload.securityPinHash !== undefined
          ? { securityPinHash: payload.securityPinHash.slice(0, 128) }
          : {}),
        onboardingComplete: payload.onboardingComplete,
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.set(userDocRef(uid), {
        uid,
        fullName: payload.fullName.trim().slice(0, 120),
        email: payload.email.trim().slice(0, 160),
        avatarId: payload.avatarId.slice(0, 40),
        monthlySalary: roundMoney(payload.monthlySalary),
        payday: Math.min(31, Math.max(1, Math.round(payload.payday))),
        currency: 'DZD',
        savingsGoal: roundMoney(payload.savingsGoal),
        onboardingComplete: payload.onboardingComplete,
        notificationsEnabled: payload.notificationsEnabled,
        browserNotifications: payload.browserNotifications,
        theme: payload.theme,
        securityPinHash: (payload.securityPinHash ?? '').slice(0, 128),
        activeMonthKey: monthKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      // Create current month budget automatically
      batch.set(budgetDocRef(uid, monthKey), {
        id: monthKey,
        ownerId: uid,
        monthKey,
        salary: roundMoney(payload.monthlySalary),
        cashExpenses: 0,
        newDebts: 0,
        rolledOverDebts: 0,
        totalPaid: 0,
        savingsTarget: roundMoney(payload.savingsGoal),
        status: 'open',
        closedAt: '',
        rolloverFromMonth: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProfileFields(
  uid: string,
  fields: Partial<
    Pick<
      UserProfile,
      | 'fullName'
      | 'avatarId'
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
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (fields.fullName !== undefined) clean.fullName = fields.fullName.trim().slice(0, 120);
    if (fields.avatarId !== undefined) clean.avatarId = fields.avatarId.slice(0, 40);
    if (fields.monthlySalary !== undefined) clean.monthlySalary = roundMoney(fields.monthlySalary);
    if (fields.payday !== undefined) clean.payday = Math.min(31, Math.max(1, Math.round(fields.payday)));
    if (fields.savingsGoal !== undefined) clean.savingsGoal = roundMoney(fields.savingsGoal);
    if (fields.notificationsEnabled !== undefined) clean.notificationsEnabled = fields.notificationsEnabled;
    if (fields.browserNotifications !== undefined) clean.browserNotifications = fields.browserNotifications;
    if (fields.theme !== undefined) clean.theme = fields.theme;
    if (fields.securityPinHash !== undefined) clean.securityPinHash = fields.securityPinHash.slice(0, 128);
    if (fields.activeMonthKey !== undefined) clean.activeMonthKey = fields.activeMonthKey;
    await updateDoc(userDocRef(uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStore(
  uid: string,
  input: {
    name: string;
    category: StoreCategory;
    ownerName?: string;
    phone?: string;
    address?: string;
    debtCap: number;
    customId?: string;
  }
): Promise<string> {
  const storeId = input.customId ?? makeSafeId('store');
  const path = `users/${uid}/stores/${storeId}`;
  const cat = CATEGORY_MAP[input.category];
  try {
    await setDoc(storeDocRef(uid, storeId), {
      id: storeId,
      ownerId: uid,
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return storeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedDefaultStoresOnce(uid: string): Promise<number> {
  const path = `users/${uid}/stores`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'stores'), where('ownerId', '==', uid), limit(100))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);
    let added = 0;

    for (const preset of DEFAULT_STORES_PRESET) {
      if (existingIds.has(preset.id)) continue;
      const cat = CATEGORY_MAP[preset.category];
      batch.set(storeDocRef(uid, preset.id), {
        id: preset.id,
        ownerId: uid,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStoreDetails(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/stores/${storeId}`;
  const cat = CATEGORY_MAP[fields.category];
  try {
    await updateDoc(storeDocRef(uid, storeId), {
      name: fields.name.trim().slice(0, 80),
      category: fields.category,
      icon: cat.emoji,
      imageUrl: CATEGORY_IMAGES[fields.category] ?? '',
      ownerName: fields.ownerName.trim().slice(0, 80),
      phone: fields.phone.trim().slice(0, 30),
      address: fields.address.trim().slice(0, 160),
      debtCap: roundMoney(Math.max(0, fields.debtCap)),
      ...(fields.isArchived !== undefined ? { isArchived: fields.isArchived } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function safeDeleteStore(uid: string, store: Store): Promise<void> {
  if (store.totalDebts > 0 || store.totalPaid > 0) {
    throw new Error('لا يمكن حذف محل لديه سجلات مالية أو ديون مسجلة لحماية دقة حساباتك.');
  }
  const path = `users/${uid}/stores/${store.id}`;
  try {
    await deleteDoc(storeDocRef(uid, store.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function emitCapAlertIfNeeded(
  uid: string,
  storeName: string,
  storeId: string,
  newRemaining: number,
  debtCap: number,
  monthKey: string,
  prefs: { notificationsEnabled: boolean; browserNotifications: boolean }
) {
  if (!prefs.notificationsEnabled || debtCap <= 0) return;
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

  if (!type) return;
  const dedupeId = `notif-${storeId}-${monthKey}-${levelKey}`;
  try {
    const ref = notifDocRef(uid, dedupeId);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      id: dedupeId,
      ownerId: uid,
      type,
      title: title.slice(0, 120),
      message: message.slice(0, 360),
      storeId,
      dedupeKey: dedupeId.slice(0, 100),
      read: false,
      createdAt: serverTimestamp(),
    });
    triggerBrowserNotification(title, message, prefs.browserNotifications);
  } catch {
    // Non-critical alert failure should not roll back valid financial write
  }
}

export async function ensureMonthBudget(
  uid: string,
  monthKey: string,
  salary: number,
  savingsTarget: number
): Promise<void> {
  const ref = budgetDocRef(uid, monthKey);
  const path = `users/${uid}/budgets/${monthKey}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: monthKey,
        ownerId: uid,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordNewDebt(
  uid: string,
  profile: UserProfile,
  input: {
    store: Store;
    amount: number;
    date: string;
    description: string;
    notes: string;
    dueDate?: string;
    entryMethod: EntryMethod;
    nextDebtNumber: number;
    clientMutationId: string;
  }
): Promise<{ debtId: string; txId: string }> {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون مبلغ الدين أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const debtId = `debt-${input.clientMutationId}`;
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const path = `users/${uid}/debts/${debtId}`;

  try {
    await ensureMonthBudget(uid, monthKey, profile.monthlySalary, profile.savingsGoal);
    let newStoreRemaining = 0;

    await runTransaction(db, async (tx) => {
      const txCheck = await tx.get(txDocRef(uid, txId));
      if (txCheck.exists()) return; // Idempotency guard against duplicate submissions

      const storeSnap = await tx.get(storeDocRef(uid, input.store.id));
      if (!storeSnap.exists()) throw new Error('المحل المحدد غير موجود.');
      const sData = storeSnap.data() as Store;

      const updatedTotalDebts = roundMoney(sData.totalDebts + amount);
      const updatedRemaining = roundMoney(Math.max(0, updatedTotalDebts - sData.totalPaid));
      newStoreRemaining = updatedRemaining;

      const budgetSnap = await tx.get(budgetDocRef(uid, monthKey));
      if (budgetSnap.exists() && budgetSnap.data().status === 'closed') {
        throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة ولا يمكن إضافة ديون جديدة لها.`);
      }

      tx.set(debtDocRef(uid, debtId), {
        id: debtId,
        ownerId: uid,
        debtNumber: Math.max(1, Math.round(input.nextDebtNumber)),
        storeId: input.store.id,
        storeName: sData.name,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txDocRef(uid, txId), {
        id: txId,
        ownerId: uid,
        clientMutationId: input.clientMutationId.slice(0, 80),
        storeId: input.store.id,
        storeName: sData.name,
        debtId,
        type: 'debt',
        amount,
        monthKey,
        date: input.date,
        time: timeStr,
        description: (input.description.trim() || `دين جديد - ${sData.name}`).slice(0, 240),
        notes: input.notes.trim().slice(0, 500),
        entryMethod: input.entryMethod,
        createdAt: serverTimestamp(),
      });

      tx.update(storeDocRef(uid, input.store.id), {
        totalDebts: updatedTotalDebts,
        remainingBalance: updatedRemaining,
        lastTransactionAt: `${input.date} ${timeStr}`,
        updatedAt: serverTimestamp(),
      });

      if (budgetSnap.exists()) {
        tx.update(budgetDocRef(uid, monthKey), {
          newDebts: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }
    });

    await emitCapAlertIfNeeded(
      uid,
      input.store.name,
      input.store.id,
      newStoreRemaining,
      input.store.debtCap,
      monthKey,
      {
        notificationsEnabled: profile.notificationsEnabled,
        browserNotifications: profile.browserNotifications,
      }
    );

    return { debtId, txId };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('مغلقة') || error.message.includes('أكبر من صفر') || error.message.includes('غير موجود'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordDebtPayment(
  uid: string,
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
): Promise<{ txId: string }> {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون مبلغ السداد أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const path = `users/${uid}/debts/${input.debt.id}`;

  try {
    await ensureMonthBudget(uid, monthKey, profile.monthlySalary, profile.savingsGoal);

    await runTransaction(db, async (tx) => {
      const txCheck = await tx.get(txDocRef(uid, txId));
      if (txCheck.exists()) return; // Idempotency guard

      const debtSnap = await tx.get(debtDocRef(uid, input.debt.id));
      if (!debtSnap.exists()) throw new Error('بطاقة الدين غير موجودة.');
      const dData = debtSnap.data() as DebtCard;

      if (dData.status === 'paid' || dData.remainingAmount <= 0) {
        throw new Error('هذا الدين مسدد بالكامل بالفعل.');
      }

      if (amount > dData.remainingAmount + 0.01) {
        throw new Error(`مبلغ السداد يتجاوز الرصيد المتبقي للدين (${formatDZD(dData.remainingAmount)}).`);
      }

      const storeSnap = await tx.get(storeDocRef(uid, dData.storeId));
      if (!storeSnap.exists()) throw new Error('المحل المرتبط غير موجود.');
      const sData = storeSnap.data() as Store;

      const budgetSnap = await tx.get(budgetDocRef(uid, monthKey));
      if (budgetSnap.exists() && budgetSnap.data().status === 'closed') {
        throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة ولا يمكن تسجيل سداد بها.`);
      }

      const newPaid = roundMoney(Math.min(dData.originalAmount, dData.paidAmount + amount));
      const newRemaining = roundMoney(Math.max(0, dData.originalAmount - newPaid));
      const newStatus = newRemaining <= 0.01 ? 'paid' : 'partial';

      const newStorePaid = roundMoney(sData.totalPaid + amount);
      const newStoreRemaining = roundMoney(Math.max(0, sData.totalDebts - newStorePaid));

      tx.update(debtDocRef(uid, dData.id), {
        paidAmount: newPaid,
        remainingAmount: newRemaining <= 0.01 ? 0 : newRemaining,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });

      tx.set(txDocRef(uid, txId), {
        id: txId,
        ownerId: uid,
        clientMutationId: input.clientMutationId.slice(0, 80),
        storeId: dData.storeId,
        storeName: dData.storeName,
        debtId: dData.id,
        type: 'payment',
        amount,
        monthKey,
        date: input.date,
        time: timeStr,
        description: (
          input.description?.trim() ||
          (newStatus === 'paid' ? `سداد كلي - دين #${String(dData.debtNumber).padStart(3, '0')}` : `سداد جزئي - دين #${String(dData.debtNumber).padStart(3, '0')}`)
        ).slice(0, 240),
        notes: (input.notes ?? '').trim().slice(0, 500),
        entryMethod: input.entryMethod,
        createdAt: serverTimestamp(),
      });

      tx.update(storeDocRef(uid, dData.storeId), {
        totalPaid: newStorePaid,
        remainingBalance: newStoreRemaining,
        lastTransactionAt: `${input.date} ${timeStr}`,
        updatedAt: serverTimestamp(),
      });

      if (budgetSnap.exists()) {
        tx.update(budgetDocRef(uid, monthKey), {
          totalPaid: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { txId };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firestore Error')) {
      if (
        error.message.includes('يتجاوز') ||
        error.message.includes('مسدد بالكامل') ||
        error.message.includes('مغلقة') ||
        error.message.includes('أكبر من صفر') ||
        error.message.includes('غير موجود')
      ) {
        throw error;
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordCashExpense(
  uid: string,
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
): Promise<string> {
  const amount = roundMoney(input.amount);
  if (amount <= 0) throw new Error('يجب أن يكون المبلغ أكبر من صفر.');

  const monthKey = input.date.slice(0, 7);
  const txId = `tx-${input.clientMutationId}`;
  const timeStr = getCurrentTimeString();
  const path = `users/${uid}/transactions/${txId}`;

  try {
    await ensureMonthBudget(uid, monthKey, profile.monthlySalary, profile.savingsGoal);

    await runTransaction(db, async (tx) => {
      const txCheck = await tx.get(txDocRef(uid, txId));
      if (txCheck.exists()) return;

      const budgetSnap = await tx.get(budgetDocRef(uid, monthKey));
      if (budgetSnap.exists() && budgetSnap.data().status === 'closed') {
        throw new Error(`ميزانية شهر ${formatMonthArabic(monthKey)} مغلقة.`);
      }

      tx.set(txDocRef(uid, txId), {
        id: txId,
        ownerId: uid,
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
        createdAt: serverTimestamp(),
      });

      if (budgetSnap.exists()) {
        tx.update(budgetDocRef(uid, monthKey), {
          cashExpenses: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }
    });

    return txId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('مغلقة') || error.message.includes('أكبر من صفر'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBudgetSettings(
  uid: string,
  monthKey: string,
  salary: number,
  savingsTarget: number
): Promise<void> {
  const path = `users/${uid}/budgets/${monthKey}`;
  try {
    await ensureMonthBudget(uid, monthKey, salary, savingsTarget);
    await updateDoc(budgetDocRef(uid, monthKey), {
      salary: roundMoney(Math.max(0, salary)),
      savingsTarget: roundMoney(Math.max(0, savingsTarget)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Idempotent, safe month-end rollover: never duplicates debts, preserves original dates & payments
export async function executeSafeMonthlyRollover(
  uid: string,
  profile: UserProfile,
  fromMonth: string,
  toMonth: string,
  newMonthSalary: number,
  newMonthSavingsTarget: number
): Promise<{ alreadyCompleted: boolean; carriedCount: number; carriedAmount: number }> {
  const rolloverId = `${fromMonth}_to_${toMonth}`;
  const path = `users/${uid}/rollovers/${rolloverId}`;
  try {
    const existingLog = await getDoc(rolloverDocRef(uid, rolloverId));
    if (existingLog.exists()) {
      const log = existingLog.data() as RolloverLog;
      // Ensure activeMonthKey points forward safely
      if (profile.activeMonthKey !== toMonth) {
        await updateProfileFields(uid, { activeMonthKey: toMonth });
      }
      return {
        alreadyCompleted: true,
        carriedCount: log.carriedDebtsCount,
        carriedAmount: log.carriedAmount,
      };
    }

    const debtsSnap = await getDocs(
      query(collection(db, 'users', uid, 'debts'), where('ownerId', '==', uid), limit(500))
    );
    const unpaidToCarry = debtsSnap.docs
      .map((d) => d.data() as DebtCard)
      .filter((d) => d.status !== 'paid' && d.remainingAmount > 0 && d.currentMonthKey <= fromMonth);

    const carriedAmount = roundMoney(unpaidToCarry.reduce((s, d) => s + d.remainingAmount, 0));
    const carriedCount = unpaidToCarry.length;

    const batch = writeBatch(db);

    // Ensure fromMonth budget is marked closed
    const fromBudgetSnap = await getDoc(budgetDocRef(uid, fromMonth));
    if (fromBudgetSnap.exists() && fromBudgetSnap.data().status !== 'closed') {
      batch.update(budgetDocRef(uid, fromMonth), {
        status: 'closed',
        closedAt: `${getTodayDateKey()} ${getCurrentTimeString()}`,
        updatedAt: serverTimestamp(),
      });
    } else if (!fromBudgetSnap.exists()) {
      batch.set(budgetDocRef(uid, fromMonth), {
        id: fromMonth,
        ownerId: uid,
        monthKey: fromMonth,
        salary: roundMoney(profile.monthlySalary),
        cashExpenses: 0,
        newDebts: 0,
        rolledOverDebts: 0,
        totalPaid: 0,
        savingsTarget: roundMoney(profile.savingsGoal),
        status: 'closed',
        closedAt: `${getTodayDateKey()} ${getCurrentTimeString()}`,
        rolloverFromMonth: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Create next month budget with separated rolledOverDebts
    const toBudgetSnap = await getDoc(budgetDocRef(uid, toMonth));
    if (!toBudgetSnap.exists()) {
      batch.set(budgetDocRef(uid, toMonth), {
        id: toMonth,
        ownerId: uid,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (toBudgetSnap.data().status !== 'closed') {
      batch.update(budgetDocRef(uid, toMonth), {
        rolledOverDebts: carriedAmount,
        updatedAt: serverTimestamp(),
      });
    }

    // Update each unpaid debt's currentMonthKey while preserving originalDate, originMonthKey, originalAmount & paidAmount
    for (const debt of unpaidToCarry) {
      batch.update(debtDocRef(uid, debt.id), {
        currentMonthKey: toMonth,
        isRolledOver: true,
        rolledFromMonth: fromMonth,
        updatedAt: serverTimestamp(),
      });
    }

    // Immutable idempotency log
    batch.set(rolloverDocRef(uid, rolloverId), {
      id: rolloverId,
      ownerId: uid,
      fromMonth,
      toMonth,
      carriedDebtsCount: carriedCount,
      carriedAmount,
      status: 'completed',
      createdAt: serverTimestamp(),
    });

    // Update activeMonthKey on profile
    batch.update(userDocRef(uid), {
      activeMonthKey: toMonth,
      monthlySalary: roundMoney(newMonthSalary),
      savingsGoal: roundMoney(newMonthSavingsTarget),
      updatedAt: serverTimestamp(),
    });

    // Add notification
    const notifId = `notif-rollover-${rolloverId}`;
    batch.set(notifDocRef(uid, notifId), {
      id: notifId,
      ownerId: uid,
      type: 'rollover',
      title: `تم ترحيل شهر ${formatMonthArabic(fromMonth)} بنجاح`,
      message: `تم فتح ميزانية ${formatMonthArabic(toMonth)} وترحيل ${carriedCount} دين غير مسدد بقيمة ${formatDZD(carriedAmount)} مع حفظ تواريخها الأصلية.`,
      storeId: '',
      dedupeKey: notifId,
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    triggerBrowserNotification(
      'اكتمل الترحيل الشهري',
      `تم ترحيل ${carriedCount} دين (${formatDZD(carriedAmount)}) إلى ${formatMonthArabic(toMonth)}.`,
      profile.browserNotifications
    );

    return { alreadyCompleted: false, carriedCount, carriedAmount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(notifDocRef(uid, notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function deleteNotification(uid: string, notifId: string): Promise<void> {
  try {
    await deleteDoc(notifDocRef(uid, notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(uid: string, items: AppNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(notifDocRef(uid, n.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

export async function ensurePaydayAndOverdueAlerts(
  uid: string,
  profile: UserProfile,
  debts: DebtCard[]
): Promise<void> {
  if (!profile.notificationsEnabled) return;
  const today = new Date();
  const todayKey = getTodayDateKey();
  const monthKey = getCurrentMonthKey();

  // Payday alert
  if (today.getDate() === profile.payday) {
    const id = `notif-payday-${monthKey}`;
    try {
      const snap = await getDoc(notifDocRef(uid, id));
      if (!snap.exists()) {
        await setDoc(notifDocRef(uid, id), {
          id,
          ownerId: uid,
          type: 'payday',
          title: 'اليوم يوم استلام الراتب!',
          message: `تذكير: راتبك الشهري (${formatDZD(profile.monthlySalary)}) يستحق اليوم. يمكنك مراجعة الديون وتخطيط ميزانية الشهر.`,
          storeId: '',
          dedupeKey: id,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore non-critical reminder error
    }
  }

  // Overdue debts alert
  const overdue = debts.filter(
    (d) => d.status !== 'paid' && d.dueDate && d.dueDate < todayKey
  );
  for (const debt of overdue.slice(0, 3)) {
    const id = `notif-overdue-${debt.id}-${monthKey}`;
    try {
      const snap = await getDoc(notifDocRef(uid, id));
      if (!snap.exists()) {
        await setDoc(notifDocRef(uid, id), {
          id,
          ownerId: uid,
          type: 'overdue',
          title: `دين متأخر السداد: ${debt.storeName}`,
          message: `الدين رقم #${String(debt.debtNumber).padStart(3, '0')} بمبلغ متبقي ${formatDZD(debt.remainingAmount)} تجاوز تاريخ الاستحقاق (${debt.dueDate}).`,
          storeId: debt.storeId,
          dedupeKey: id,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore non-critical reminder error
    }
  }
}

export async function submitContactMessage(
  uid: string,
  subject: string,
  message: string,
  email: string
): Promise<void> {
  const id = makeSafeId('msg');
  const path = `users/${uid}/contactMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'contactMessages', id), {
      id,
      ownerId: uid,
      subject: subject.trim().slice(0, 120),
      message: message.trim().slice(0, 1500),
      email: email.trim().slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchContactMessages(uid: string): Promise<ContactMessage[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'contactMessages'),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(20)
      )
    );
    return snap.docs.map((d) => d.data() as ContactMessage);
  } catch {
    return [];
  }
}

export function exportFullJsonBackup(data: {
  profile: UserProfile | null;
  stores: Store[];
  debts: DebtCard[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];
  rollovers: RolloverLog[];
}) {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          app: 'ميزانيتي',
          exportedAt: new Date().toISOString(),
          version: 1,
          ...data,
        },
        null,
        2
      ),
    ],
    { type: 'application/json;charset=utf-8' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mizaniyati-backup-${getTodayDateKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
