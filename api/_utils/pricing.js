import supabase from './db-client.js';
import { HttpError } from './http.js';

const MAX_QTY_PER_ITEM = 10;
const MAX_LINES = 20;
// Boutique en ligne (mêmes limites que src/lib/cart.ts) : une fausse commande ne peut pas vider le stock.
export const PUBLIC_LIMITS = { perItem: 2, total: 5 };

// Même formule que src/lib/cart.ts
export function effectivePrice(price, discount) {
  return discount > 0 ? Math.round(price * (1 - discount / 100) * 100) / 100 : price;
}

export function productsTotal(items) {
  return (items || []).reduce((s, it) => s + Number(it.qty || 0) * Number(it.price || 0), 0);
}

// Reconstruit les articles à partir de la base. Du navigateur, on ne garde que
// l'identité (produit, variante, taille) et la quantité.
// `kept` : articles déjà dans la commande modifiée. Ils gardent leur nom et leur prix, même si
// le produit a changé ou n'est plus en vente.
export async function buildTrustedItems(clientItems, { kept = [], checkPrice = true, limits = { perItem: MAX_QTY_PER_ITEM, total: Infinity } } = {}) {
  if (!Array.isArray(clientItems) || !clientItems.length) throw new HttpError(400, 'Votre panier est vide.');
  if (clientItems.length > MAX_LINES) throw new HttpError(400, 'Trop d’articles dans le panier.');

  const lines = new Map();
  for (const it of clientItems) {
    const productId = Number(it?.productId), variantId = Number(it?.variantId), qty = Number(it?.qty);
    const size = String(it?.size ?? '');
    if (!Number.isInteger(productId) || !Number.isInteger(variantId) || !size) throw new HttpError(400, 'Article invalide dans le panier.');
    if (!Number.isInteger(qty) || qty < 1) throw new HttpError(400, 'Quantité invalide.');
    const key = `${productId}-${variantId}-${size}`;
    const line = lines.get(key) || { key, productId, variantId, size, qty: 0, clientPrice: Number(it.price) };
    line.qty += qty;
    if (line.qty > limits.perItem) throw new HttpError(400, `Maximum ${limits.perItem} pièces par article.`, { code: 'TOO_MANY' });
    lines.set(key, line);
  }

  const list = [...lines.values()];
  if (list.reduce((n, l) => n + l.qty, 0) > limits.total) throw new HttpError(400, `Maximum ${limits.total} pièces par commande.`, { code: 'TOO_MANY' });
  const [{ data: products, error: perr }, { data: variants, error: verr }] = await Promise.all([
    supabase.from('products').select('id,name,price,discount,status').in('id', [...new Set(list.map(l => l.productId))]),
    supabase.from('product_variants').select('id,product_id,color_name,color_hex,images,sizes').in('id', [...new Set(list.map(l => l.variantId))]),
  ]);
  if (perr) throw perr;
  if (verr) throw verr;

  let priceChanged = false;
  const items = list.map(({ clientPrice, ...l }) => {
    const old = kept.find(k => k.variantId === l.variantId && k.size === l.size) || kept.find(k => k.variantId === l.variantId);
    if (old) return { ...old, ...l };
    const p = (products || []).find(x => x.id === l.productId);
    const v = (variants || []).find(x => x.id === l.variantId && x.product_id === l.productId);
    if (!p || p.status !== 'active' || !v) {
      throw new HttpError(409, 'Un article de votre panier n’est plus disponible. Retirez-le puis réessayez.', { code: 'UNAVAILABLE', key: l.key });
    }
    const price = effectivePrice(Number(p.price), Number(p.discount || 0));
    if (Math.abs(price - clientPrice) > 0.01) priceChanged = true;
    return { ...l, name: p.name, colorName: v.color_name, colorHex: v.color_hex, price, image: v.images?.[0] || '' };
  });

  // Le client doit voir et accepter le nouveau prix avant que la commande soit créée.
  if (priceChanged && checkPrice) {
    throw new HttpError(409, 'Le prix d’un article a changé. Votre panier est à jour : vérifiez le total puis confirmez.', {
      code: 'PRICE_CHANGED', prices: Object.fromEntries(items.map(i => [i.key, i.price])),
    });
  }
  return items;
}
