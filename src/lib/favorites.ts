const KEY = 'laila_favorites';

const read = (): number[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
};
export const isFavorite = (id: number) => read().includes(id);
export function toggleFavorite(id: number): boolean {
  const list = read();
  const on = !list.includes(id);
  localStorage.setItem(KEY, JSON.stringify(on ? [...list, id] : list.filter(x => x !== id)));
  return on;
}
