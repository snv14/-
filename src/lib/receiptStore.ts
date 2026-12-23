/**
 * Lightweight IndexedDB storage for scanned receipt photos (keeps localStorage lean and fast)
 * plus client-side receipt image enhancement and offline Algerian/French/English amount/date parser.
 */

const DB_NAME = 'mizaniyati_media_v1';
const STORE_NAME = 'receipts';
const DB_VERSION = 1;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface StoredReceiptImage {
  id: string;
  imageDataUrl: string;
  createdAt: string;
}

export async function saveReceiptImageIdb(id: string, imageDataUrl: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id,
        imageDataUrl,
        createdAt: new Date().toISOString(),
      } as StoredReceiptImage);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully ignore if browser forbids IndexedDB in private iframe
  }
}

export async function getReceiptImageIdb(id: string): Promise<string | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const res = req.result as StoredReceiptImage | undefined;
        resolve(res?.imageDataUrl ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteReceiptImageIdb(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

/**
 * Local client-side canvas enhancement for receipt photos (resizes down + gentle contrast boost
 * + optional high-contrast scan look) — runs 100% offline in the browser.
 */
export function enhanceReceiptImage(
  dataUrl: string,
  options: { highContrast?: boolean; maxWidth?: number; rotateDeg?: number } = {}
): Promise<string> {
  const { highContrast = false, maxWidth = 1280, rotateDeg = 0 } = options;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const rotated = Math.abs(rotateDeg) % 180 === 90;
      const canvas = document.createElement('canvas');
      canvas.width = rotated ? h : w;
      canvas.height = rotated ? w : h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      if (highContrast) {
        ctx.filter = 'grayscale(1) contrast(1.45) brightness(1.08)';
      } else {
        ctx.filter = 'contrast(1.12) brightness(1.03)';
      }
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export { parseLocalDateAndAmount } from './localVoiceParser';
