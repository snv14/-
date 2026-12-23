export type StoreCategory =
  | 'vegetables'
  | 'fruits'
  | 'pharmacy'
  | 'groceries'
  | 'dairy'
  | 'meat'
  | 'clothing'
  | 'fuel'
  | 'books'
  | 'other';

export type TransactionType = 'debt' | 'payment' | 'cash_expense';
export type DebtStatus = 'unpaid' | 'partial' | 'paid';
export type EntryMethod = 'manual' | 'voice';
export type AppTheme = 'light' | 'dark';

export type NotificationType =
  | 'cap_70'
  | 'cap_85'
  | 'cap_100'
  | 'cap_exceeded'
  | 'overdue'
  | 'due_soon'
  | 'payday'
  | 'rollover'
  | 'system';

export type AppPage =
  | 'dashboard'
  | 'stores'
  | 'store-detail'
  | 'daily-log'
  | 'debts'
  | 'monthly-debts'
  | 'external-debts'
  | 'payments'
  | 'budget'
  | 'rollover'
  | 'reports'
  | 'notifications'
  | 'trash'
  | 'profile'
  | 'settings'
  | 'about'
  | 'contact';

export type AppLanguage = 'ar' | 'fr' | 'en';
export type FontScale = 'sm' | 'md' | 'lg';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  avatarId: string;
  /** Own picture as a small JPEG data URL; empty when a ready-made avatar is used. */
  avatarPhoto?: string;
  monthlySalary: number;
  payday: number;
  currency: 'DZD';
  savingsGoal: number;
  onboardingComplete: boolean;
  notificationsEnabled: boolean;
  browserNotifications: boolean;
  theme: AppTheme;
  securityPinHash: string;
  /** Random salt for the PIN hash (legacy profiles may lack it). */
  securityPinSalt?: string;
  activeMonthKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Store {
  id: string;
  ownerId: string;
  name: string;
  category: StoreCategory;
  icon: string;
  imageUrl: string;
  ownerName: string;
  phone: string;
  address: string;
  debtCap: number;
  totalDebts: number;
  totalPaid: number;
  remainingBalance: number;
  isArchived: boolean;
  lastTransactionAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DebtCard {
  id: string;
  ownerId: string;
  debtNumber: number;
  storeId: string;
  storeName: string;
  debtorName?: string;
  originalDate: string;
  originMonthKey: string;
  currentMonthKey: string;
  isRolledOver: boolean;
  rolledFromMonth: string;
  originalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: DebtStatus;
  description: string;
  notes: string;
  dueDate: string;
  entryMethod: EntryMethod;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  ownerId: string;
  clientMutationId: string;
  storeId: string;
  storeName: string;
  debtId: string;
  type: TransactionType;
  amount: number;
  monthKey: string;
  date: string;
  time: string;
  description: string;
  notes: string;
  entryMethod: EntryMethod;
  createdAt?: unknown;
}

export interface MonthlyBudget {
  id: string;
  ownerId: string;
  monthKey: string;
  salary: number;
  cashExpenses: number;
  newDebts: number;
  rolledOverDebts: number;
  totalPaid: number;
  savingsTarget: number;
  status: 'open' | 'closed';
  closedAt: string;
  rolloverFromMonth: string;
  /** Opening cash balance carried from the previous month (negative = cash deficit). */
  openingCashBalance?: number;
  /** Closing cash balance computed when closing the month. */
  closingCashBalance?: number;
  /** Non-negative cash deficit carried forward when closingCashBalance < 0. */
  cashDeficit?: number;
  /** Sum of actual other income entries recorded in this month. */
  otherIncome?: number;
  /** ISO timestamp if a closed month was reopened via audited action. */
  reopenedAt?: string;
  /** Explicit reason recorded when reopening a closed month. */
  reopenReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RolloverLog {
  id: string;
  ownerId: string;
  fromMonth: string;
  toMonth: string;
  carriedDebtsCount: number;
  carriedAmount: number;
  status: 'completed';
  /** Cash surplus (+) or deficit (-) carried from fromMonth into toMonth. */
  carriedCashBalance?: number;
  /** Explicit non-negative cash deficit kept separate from unpaid debts. */
  carriedCashDeficit?: number;
  carriedMonthlyDebtsCount?: number;
  carriedMonthlyDebtsAmount?: number;
  carriedExternalDebtsCount?: number;
  carriedExternalDebtsAmount?: number;
  reopenedAt?: string;
  reopenReason?: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  type: NotificationType;
  title: string;
  message: string;
  storeId: string;
  dedupeKey: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ContactMessage {
  id: string;
  ownerId: string;
  subject: string;
  message: string;
  email: string;
  createdAt?: unknown;
}

export interface VoiceParsedDraft {
  rawTranscript: string;
  type: TransactionType;
  storeName: string;
  amount: number;
  date: string;
  description: string;
  notes: string;
  confidence: number;
}

/** Soft-deleted record kept in the trash until restored or purged. */
export type TrashKind = 'transaction' | 'debt' | 'store' | 'external_debt' | 'purchase';

export interface TrashEntry {
  id: string;
  kind: TrashKind;
  deletedAt: string;
  record: Transaction | DebtCard | Store | ExternalDebt | Purchase;
  /** Debt card removed together with its debt transaction. */
  linkedDebt?: DebtCard;
  /** Transactions removed together with a debt card. */
  linkedTransactions?: Transaction[];
}

/** A purchase: independent of stores — only a date and an amount are required. */
export interface Purchase {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD (required)
  amount: number; // required, > 0
  note: string; // optional free text
  createdAt: string;
  updatedAt: string;
}

/** Indicates whether an external debt cash payment was funded from salary or an external source. */
export type FundingSource = 'salary' | 'external';

/** Dated cash payment record attached to a monthly or external debt so history is never overwritten. */
export interface DebtPaymentRecord {
  id: string;
  clientMutationId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  fundingSource: FundingSource;
  note?: string;
  createdAt: string;
}

/** Actual additional cash income received during a month (distinct from monthly salary). */
export interface OtherIncomeEntry {
  id: string;
  clientMutationId: string;
  label: string;
  amount: number; // DZD > 0
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  source?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalDebt {
  id: string;
  personName: string;
  debtName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: DebtStatus;
  /** Optional dated payment log (legacy records without dates are preserved via paidAmount). */
  paymentHistory?: DebtPaymentRecord[];
  createdAt: string;
  updatedAt: string;
}

/** Independent monthly debt paid directly from the monthly salary. */
export interface MonthlyDebt {
  id: string;
  name: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentDate: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  status: DebtStatus;
  notes: string;
  /** Original due date preserved across partial/full payments. */
  originalDueDate?: string;
  /** Optional dated payment log (legacy records without dates are preserved via paidAmount). */
  paymentHistory?: DebtPaymentRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyPurchase {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // DZD > 0
  entryMethod?: 'manual' | 'voice' | 'scan';
  receiptId?: string;
  createdAt: string;
  updatedAt: string;
}

export type TrashEntityType =
  | 'daily_purchase'
  | 'transaction'
  | 'debt'
  | 'external_debt'
  | 'monthly_debt'
  | 'other_income';

export interface TrashItem {
  id: string;
  entityType: TrashEntityType;
  label: string;
  amount: number;
  date: string;
  deletedAt: string;
  payload: unknown;
}

export interface ArchivedReceiptMeta {
  id: string;
  date: string;
  amount: number;
  source: 'daily_purchase' | 'transaction';
  linkedId?: string;
  label: string;
  createdAt: string;
}

export type LedgerEntryType =
  | 'salary'
  | 'other_income'
  | 'cash_expense'
  | 'daily_purchase'
  | 'store_debt_obligation'
  | 'store_debt_payment'
  | 'monthly_debt_obligation'
  | 'monthly_debt_payment'
  | 'external_debt_obligation'
  | 'external_debt_payment'
  | 'rollover_cash_balance'
  | 'rollover_debt_notice';

export type LedgerEntrySource =
  | 'budget'
  | 'other_income'
  | 'transactions'
  | 'daily_purchases'
  | 'debts'
  | 'monthly_debts'
  | 'external_debts'
  | 'rollovers';

export interface LedgerEntry {
  /** Deterministic unique ID derived from source + sourceId + entry kind. */
  id: string;
  /** Deduplication key used during rendering and optional sync reconciliation. */
  dedupeKey: string;
  type: LedgerEntryType;
  source: LedgerEntrySource;
  sourceId: string;
  date: string; // YYYY-MM-DD or '' for undated legacy records
  monthKey: string; // YYYY-MM or '' for undated legacy records
  amount: number; // Positive DZD amount (direction defined by cashDelta)
  /** Signed cash impact on net cash balance (0 for obligations and informational rollovers). */
  cashDelta: number;
  /** Whether this entry represents an actual cash inflow/outflow. */
  affectsCash: boolean;
  /** Whether this entry records a debt obligation rather than a cash payment. */
  isObligation: boolean;
  /** Whether an external payment draws from salary or an external funding source. */
  fundingSource?: FundingSource;
  /** Entity name (store name, debtor/person name, income source, or purchase label). */
  entityName: string;
  description: string;
  /** True when reconstructed from legacy paidAmount > 0 without a stored payment date. */
  legacyUndated?: boolean;
}

export type AuditIssueSeverity = 'error' | 'warning';

export type AuditIssueCode =
  | 'store_totals_mismatch'
  | 'duplicate_mutation_id'
  | 'debt_overpayment'
  | 'debt_remaining_mismatch'
  | 'external_debt_overpayment'
  | 'external_debt_remaining_mismatch'
  | 'monthly_debt_overpayment'
  | 'monthly_debt_remaining_mismatch'
  | 'closed_month_activity_warning'
  | 'legacy_undated_payment'
  | 'negative_amount_detected'
  | 'missing_ledger_link';

export interface AccountingAuditIssue {
  id: string;
  code: AuditIssueCode;
  severity: AuditIssueSeverity;
  entityType: string;
  entityId: string;
  message: string;
  expected?: number;
  actual?: number;
}

export interface AccountingAuditReport {
  healthy: boolean;
  checkedAt: string;
  errorsCount: number;
  warningsCount: number;
  issues: AccountingAuditIssue[];
}



