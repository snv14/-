export const LOCAL_DB_STORAGE_KEY = 'mizaniyati_local_db_v1';
export const BACKUP_PREFIX = `${LOCAL_DB_STORAGE_KEY}_backup_`;
export const BACKUP_SCHEMA_VERSION = 2;

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export interface BackupMetadata {
  key: string;
  schemaVersion: number;
  createdAt: string;
  reason: string;
  counts: {
    stores: number;
    debts: number;
    transactions: number;
    budgets: number;
    rollovers: number;
    externalDebts: number;
    monthlyDebts: number;
    dailyPurchases: number;
    otherIncomes: number;
    trash: number;
  };
  byteSize: number;
}

export interface BackupPayload {
  schemaVersion: number;
  sourceKey: string;
  createdAt: string;
  reason: string;
  data: Record<string, unknown>;
}

function defaultStorage(): StorageAdapter | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

function countArray(obj: Record<string, unknown>, field: string): number {
  return Array.isArray(obj[field]) ? (obj[field] as unknown[]).length : 0;
}

export function buildBackupCounts(data: Record<string, unknown>): BackupMetadata['counts'] {
  return {
    stores: countArray(data, 'stores'),
    debts: countArray(data, 'debts'),
    transactions: countArray(data, 'transactions'),
    budgets: countArray(data, 'budgets'),
    rollovers: countArray(data, 'rollovers'),
    externalDebts: countArray(data, 'externalDebts'),
    monthlyDebts: countArray(data, 'monthlyDebts'),
    dailyPurchases: countArray(data, 'dailyPurchases'),
    otherIncomes: countArray(data, 'otherIncomes'),
    trash: countArray(data, 'trash'),
  };
}

/**
 * Creates an immutable timestamped backup snapshot of the current local DB
 * without modifying or deleting the original storage key.
 */
export function createLocalDbBackup(
  reason = 'manual_backup',
  storage: StorageAdapter | null = defaultStorage(),
  now: Date = new Date()
): BackupMetadata | null {
  if (!storage) return null;
  const raw = storage.getItem(LOCAL_DB_STORAGE_KEY);
  if (!raw) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }

  const createdAt = now.toISOString();
  const safeStamp = createdAt.replace(/[:.]/g, '-');
  let key = `${BACKUP_PREFIX}${safeStamp}`;
  let suffix = 1;
  while (storage.getItem(key) !== null) {
    key = `${BACKUP_PREFIX}${safeStamp}_${suffix++}`;
  }

  const payload: BackupPayload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    sourceKey: LOCAL_DB_STORAGE_KEY,
    createdAt,
    reason,
    data: parsed,
  };
  const serialized = JSON.stringify(payload);
  storage.setItem(key, serialized);

  return {
    key,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt,
    reason,
    counts: buildBackupCounts(parsed),
    byteSize: serialized.length,
  };
}

/** Ensures at least one pre-migration backup snapshot exists for the given reason tag. */
export function ensurePreMigrationBackup(
  reason: string,
  storage: StorageAdapter | null = defaultStorage()
): BackupMetadata | null {
  if (!storage) return null;
  const existing = listLocalDbBackups(storage).find((b) => b.reason === reason);
  if (existing) return existing;
  return createLocalDbBackup(reason, storage);
}

/** Lists all stored backup snapshots sorted newest first. */
export function listLocalDbBackups(
  storage: StorageAdapter | null = defaultStorage()
): BackupMetadata[] {
  if (!storage) return [];
  const items: BackupMetadata[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !key.startsWith(BACKUP_PREFIX)) continue;
    const raw = storage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as Partial<BackupPayload>;
      const data =
        parsed && typeof parsed.data === 'object' && parsed.data !== null
          ? (parsed.data as Record<string, unknown>)
          : {};
      items.push({
        key,
        schemaVersion: Number(parsed.schemaVersion) || 1,
        createdAt: String(parsed.createdAt ?? ''),
        reason: String(parsed.reason ?? 'unknown'),
        counts: buildBackupCounts(data),
        byteSize: raw.length,
      });
    } catch {
      // Skip corrupted backup entry without deleting it
    }
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Restores a backup snapshot after automatically creating a safety snapshot of current state. */
export function restoreLocalDbBackup(
  backupKey: string,
  storage: StorageAdapter | null = defaultStorage()
): { restored: boolean; safetyBackupKey: string | null; error?: string } {
  if (!storage) return { restored: false, safetyBackupKey: null, error: 'storage_unavailable' };
  const raw = storage.getItem(backupKey);
  if (!raw) return { restored: false, safetyBackupKey: null, error: 'backup_not_found' };

  let parsed: BackupPayload;
  try {
    parsed = JSON.parse(raw) as BackupPayload;
  } catch {
    return { restored: false, safetyBackupKey: null, error: 'backup_corrupted' };
  }
  if (!parsed || typeof parsed.data !== 'object' || parsed.data === null) {
    return { restored: false, safetyBackupKey: null, error: 'backup_invalid_shape' };
  }

  const safety = createLocalDbBackup('pre_restore_safety', storage);
  storage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(parsed.data));
  return { restored: true, safetyBackupKey: safety?.key ?? null };
}

/** Exports current raw local database as a pretty JSON string for download. */
export function serializeBackupForDownload(
  storage: StorageAdapter | null = defaultStorage(),
  reason = 'user_export'
): string | null {
  if (!storage) return null;
  const raw = storage.getItem(LOCAL_DB_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const payload: BackupPayload = {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      sourceKey: LOCAL_DB_STORAGE_KEY,
      createdAt: new Date().toISOString(),
      reason,
      data: parsed,
    };
    return JSON.stringify(payload, null, 2);
  } catch {
    return null;
  }
}
