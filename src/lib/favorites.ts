import { useSyncExternalStore } from 'react';

const KEY = 'laila_favorites';
const listeners = new Set<() => void>();
const parse = (raw: string): number[] => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } };
const raw = () => { try { return localStorage.getItem(KEY) || '[]'; } catch { return '[]'; } };

export function toggleFavorite(id: number) {
  const list = parse(raw());
  localStorage.setItem(KEY, JSON.stringify(list.includes(id) ? list.filter(x => x !== id) : [id, ...list]));
  listeners.forEach(l => l());
}

export function useFavorites(): number[] {
  return parse(useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, raw));
}
