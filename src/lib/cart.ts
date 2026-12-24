import type { CartItem } from './types';

const KEY = 'laila_cart';
const MAX_QTY = 10; // même limite que le serveur

export const maxQtyOf = (i: CartItem) => Math.min(MAX_QTY, i.maxQty ?? MAX_QTY);

export function getCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function saveCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('cart-changed'));
}

// Renvoie false si tout le stock disponible est déjà dans le panier.
export function addToCart(item: CartItem): boolean {
  const items = getCart();
  const idx = items.findIndex(i => i.key === item.key);
  const qty = (idx >= 0 ? items[idx].qty : 0) + item.qty;
  if (qty > maxQtyOf(item)) return false;
  if (idx >= 0) items[idx] = { ...item, qty };
  else items.push(item);
  saveCart(items);
  return true;
}

export function updatePrices(prices: Record<string, number>) {
  saveCart(getCart().map(i => (i.key in prices ? { ...i, price: prices[i.key] } : i)));
}

export function updateQty(key: string, qty: number) {
  const items = getCart().map(i => i.key === key ? { ...i, qty: Math.min(maxQtyOf(i), Math.max(1, qty)) } : i);
  saveCart(items);
}

export function removeItem(key: string) {
  saveCart(getCart().filter(i => i.key !== key));
}

export function clearCart() { saveCart([]); }

export function cartCount(): number {
  return getCart().reduce((s, i) => s + i.qty, 0);
}

export function cartTotal(): number {
  return getCart().reduce((s, i) => s + i.qty * i.price, 0);
}

// Même arrondi que api/_utils/settings.js
export const promoPrice = (price: number, percent: number) => Math.round(price * (100 - percent) / 100);

export function effectivePrice(price: number, discount: number): number {
  return discount > 0 ? Math.round(price * (1 - discount / 100) * 100) / 100 : price;
}
