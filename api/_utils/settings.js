import supabase from './db-client.js';
import { HttpError } from './http.js';

const EMPTY = { free_from: 0, meta_pixel: '', tiktok_pixel: '', promo_on: true, promos: [] };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date());
export const cleanCode = v => String(v ?? '').trim().toUpperCase().slice(0, 30);

export async function readSettings() {
  const { data, error } = await supabase.from('shop_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return { ...EMPTY, ...data?.data };
}

const active = p => !p.until || p.until >= today();
export const publicSettings = s => ({
  free_from: s.free_from, meta_pixel: s.meta_pixel, tiktok_pixel: s.tiktok_pixel,
  promo: s.promo_on && s.promos.some(active), // les codes eux-mêmes ne sont jamais envoyés
});

export function findPromo(settings, code) {
  const promo = settings.promos.find(p => p.code === cleanCode(code));
  if (!settings.promo_on || !promo || !active(promo)) throw new HttpError(409, 'Ce code promo n’est pas valable.', { code: 'PROMO_INVALID' });
  return promo;
}

// Le rabais est inscrit dans le prix de chaque article : totaux, colis et statistiques suivent.
// Même arrondi que src/lib/cart.ts
export const withPromo = (items, { code, percent }) =>
  items.map(i => ({ ...i, price: Math.round(i.price * (100 - percent) / 100), promo: code }));

export function validateSettings(b) {
  const free_from = Number(b.free_from || 0);
  if (!Number.isInteger(free_from) || free_from < 0 || free_from > 1_000_000) throw new HttpError(400, 'Montant de livraison offerte invalide.');
  const meta_pixel = String(b.meta_pixel ?? '').trim(), tiktok_pixel = String(b.tiktok_pixel ?? '').trim().toUpperCase();
  if (meta_pixel && !/^\d{10,20}$/.test(meta_pixel)) throw new HttpError(400, 'Numéro de Pixel Facebook invalide.');
  if (tiktok_pixel && !/^[A-Z0-9]{15,30}$/.test(tiktok_pixel)) throw new HttpError(400, 'Numéro de Pixel TikTok invalide.');
  if (!Array.isArray(b.promos) || b.promos.length > 20) throw new HttpError(400, 'Liste de codes promo invalide.');
  const promos = b.promos.map(p => {
    const code = cleanCode(p?.code), percent = Number(p?.percent), until = String(p?.until || '');
    if (!/^[A-Z0-9]{3,20}$/.test(code)) throw new HttpError(400, 'Code promo invalide.');
    if (!Number.isInteger(percent) || percent < 1 || percent > 70) throw new HttpError(400, 'Pourcentage du code invalide.');
    if (until && !(/^\d{4}-\d{2}-\d{2}$/.test(until) && !Number.isNaN(Date.parse(until)))) throw new HttpError(400, 'Date du code invalide.');
    return { code, percent, until };
  });
  if (new Set(promos.map(p => p.code)).size !== promos.length) throw new HttpError(400, 'Code promo en double.');
  return { free_from, meta_pixel, tiktok_pixel, promo_on: b.promo_on !== false, promos };
}
