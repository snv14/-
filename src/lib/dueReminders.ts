import { formatDZD } from './calculations';
import type { DebtCard, ExternalDebt, MonthlyDebt } from '../types/finance';

/** Debts only store a day, so noon is taken as the payment deadline. */
export const DUE_HOUR = 12;
const HOURS_BEFORE = [24, 3];
/** Android allows a limited number of pending alarms per app. */
const MAX_REMINDERS = 100;

export interface OpenDue {
  key: string;
  name: string;
  storeId: string;
  remaining: number;
  dueDate: string; // YYYY-MM-DD
}

export interface DueReminder {
  id: number;
  title: string;
  body: string;
  at: Date;
}

interface DebtSources {
  debts: DebtCard[];
  monthlyDebts: MonthlyDebt[];
  externalDebts: ExternalDebt[];
}

/** Every unpaid debt that has a payment date, whatever its section. */
export function listOpenDues({ debts, monthlyDebts, externalDebts }: DebtSources): OpenDue[] {
  return [
    ...debts.map((d) => ({
      key: `store-${d.id}`,
      name: d.storeName,
      storeId: d.storeId,
      remaining: d.remainingAmount,
      dueDate: d.dueDate,
    })),
    ...monthlyDebts.map((d) => ({
      key: `monthly-${d.id}`,
      name: d.name,
      storeId: '',
      remaining: d.remainingAmount,
      dueDate: d.originalDueDate || d.paymentDate,
    })),
    ...externalDebts.map((d) => ({
      key: `external-${d.id}`,
      name: d.personName || d.debtName,
      storeId: '',
      remaining: d.remainingAmount,
      dueDate: d.dueDate,
    })),
  ].filter((d) => d.remaining > 0.01 && /^\d{4}-\d{2}-\d{2}$/.test(d.dueDate || ''));
}

function getDueTime(dueDate: string): number {
  const [y, m, d] = dueDate.split('-').map(Number);
  return new Date(y, m - 1, d, DUE_HOUR).getTime();
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getDueStage(due: OpenDue, now: Date): 'due_soon' | 'overdue' | null {
  if (due.dueDate < toDateKey(now)) return 'overdue';
  return getDueTime(due.dueDate) - now.getTime() <= 24 * 3600_000 ? 'due_soon' : null;
}

export function getDueTitle(due: OpenDue, todayKey: string): string {
  return due.dueDate === todayKey ? `موعد السداد اليوم: ${due.name}` : `موعد السداد غداً: ${due.name}`;
}

export function getDueMessage(due: OpenDue): string {
  return `المبلغ المتبقي ${formatDZD(due.remaining)} — تاريخ السداد ${due.dueDate}.`;
}

/** Stable positive 31-bit id, as required by Android notifications. */
function hashId(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return (h & 0x7fffffff) || 1;
}

/** Reminders still ahead of `now`: 24 hours and 3 hours before each deadline. */
export function buildDueReminders(sources: DebtSources, now: Date): DueReminder[] {
  return listOpenDues(sources)
    .flatMap((due) =>
      HOURS_BEFORE.map((hours) => {
        const at = new Date(getDueTime(due.dueDate) - hours * 3600_000);
        return {
          id: hashId(`${due.key}:${hours}`),
          title: getDueTitle(due, toDateKey(at)),
          body: getDueMessage(due),
          at,
        };
      })
    )
    .filter((r) => r.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_REMINDERS);
}
