import { useSyncExternalStore } from 'react';

export type Lang = 'ar' | 'fr';
const KEY = 'laila_lang';
const listeners = new Set<() => void>();

let lang: Lang = (() => {
  try { return localStorage.getItem(KEY) === 'fr' ? 'fr' : 'ar'; } catch { return 'ar'; }
})();

export function setLang(next: Lang) {
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* navigation privée : le choix dure le temps de la visite */ }
  listeners.forEach(l => l());
}

// Textes hors composants (erreurs…) : langue au moment de l'appel.
export const tr = (fr: string, ar: string) => (lang === 'fr' ? fr : ar);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useLang() {
  const current = useSyncExternalStore(subscribe, () => lang);
  return {
    lang: current,
    dir: current === 'ar' ? 'rtl' : 'ltr',
    t: <T,>(fr: T, ar: T): T => (current === 'fr' ? fr : ar),
  } as const;
}

// La base ne contient que les noms français.
const CATEGORY_AR: Record<string, string> = { 'Souliers & Sandales': 'أحذية وصنادل', Sacs: 'حقائب' };
export const categoryAr = (name = '') => CATEGORY_AR[name] || name;
