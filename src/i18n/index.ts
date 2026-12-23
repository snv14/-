/**
 * Minimal i18n layer. The Arabic source string is the key: tr('نص') returns it as-is in
 * Arabic, or its French / English entry from ./dict. Placeholders are {0}, {1}…
 * Changing the language remounts the page tree (see App.tsx), so plain calls to tr()
 * are enough – no hook is needed at each call site.
 */
import { useSyncExternalStore } from 'react';
import { DICT } from './dict';

export type Lang = 'ar' | 'fr' | 'en';

export const LANGUAGES: Array<{ id: Lang; label: string; dir: 'rtl' | 'ltr' }> = [
  { id: 'ar', label: 'العربية', dir: 'rtl' },
  { id: 'fr', label: 'Français', dir: 'ltr' },
  { id: 'en', label: 'English', dir: 'ltr' },
];

export const LANG_STORAGE_KEY = 'mizaniyati-lang';

function readSaved(): Lang {
  try {
    const v = globalThis.localStorage?.getItem(LANG_STORAGE_KEY);
    if (v === 'ar' || v === 'fr' || v === 'en') return v;
  } catch {
    // storage unavailable
  }
  return 'ar';
}

let current: Lang = readSaved();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function isRtl(): boolean {
  return current === 'ar';
}

export function getDir(): 'rtl' | 'ltr' {
  return current === 'ar' ? 'rtl' : 'ltr';
}

/** BCP-47 locale used for number and date formatting. */
export function getLocale(): string {
  return current === 'ar' ? 'ar-DZ' : current === 'fr' ? 'fr-FR' : 'en-GB';
}

export function applyDocumentLang(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
  document.documentElement.dir = getDir();
  document.title = tr('ميزانيتي — إدارة الراتب والمصاريف والديون');
}

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  try {
    globalThis.localStorage?.setItem(LANG_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  applyDocumentLang();
  listeners.forEach((fn) => fn());
}

export function subscribeLang(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, () => 'ar' as Lang);
}

export function translate(lang: Lang, key: string): string {
  if (lang === 'ar') return key;
  const entry = DICT[key];
  if (!entry) return key;
  return lang === 'fr' ? entry[0] : entry[1];
}

export function tr(key: string, ...args: unknown[]): string {
  const template = translate(current, key);
  if (args.length === 0) return template;
  return template.replace(/\{(\d+)\}/g, (m, i) => {
    const v = args[Number(i)];
    return v === undefined || v === null ? '' : String(v);
  });
}

/** Marks a key defined outside render code (translated later with tr()). */
export function trk<T extends string>(key: T): T {
  return key;
}
