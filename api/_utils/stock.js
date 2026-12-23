import supabase from './db-client.js';
import { HttpError } from './http.js';

const MAX_ATTEMPTS = 5;

// Applique `change(stockActuel)` à une taille. L'écriture n'a lieu que si `sizes` n'a pas
// changé depuis la lecture : deux commandes simultanées ne peuvent pas vendre la même paire.
async function changeSizeStock(variantId, size, change) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { data: variant, error } = await supabase
      .from('product_variants').select('id,sizes').eq('id', variantId).maybeSingle();
    if (error) throw error;
    const sizes = Array.isArray(variant?.sizes) ? variant.sizes : [];
    const current = sizes.find(s => s.size === size);
    if (!current) return { found: false };

    const before = Number(current.stock || 0);
    const after = change(before);
    const next = sizes.map(s => (s.size === size ? { ...s, stock: after } : s));
    const write = () => supabase.from('product_variants').update({ sizes: next }).eq('id', variantId);
    let { data: updated, error: uerr } = await write().eq('sizes', JSON.stringify(sizes)).select('id');
    // 42883 : colonne `json` (et non `jsonb`), non comparable. On écrit alors sans la garde.
    if (uerr?.code === '42883') ({ data: updated, error: uerr } = await write().select('id'));
    if (uerr) throw uerr;
    if (updated?.length) return { found: true, before, after };
  }
  throw new HttpError(409, 'Le stock vient de changer. Veuillez réessayer.');
}

const stockItems = items => (items || []).filter(it => it.variantId && it.size && Number(it.qty) > 0);

export async function releaseStock(items) {
  for (const it of stockItems(items)) {
    const r = await changeSizeStock(it.variantId, it.size, s => s + Number(it.qty));
    if (!r.found) console.warn(`Stock non restauré : variante ${it.variantId} taille ${it.size} introuvable`);
  }
}

// Tout ou rien : si un article manque, ceux déjà réservés sont remis en stock.
export async function reserveStock(items) {
  const done = [];
  try {
    for (const it of stockItems(items)) {
      const r = await changeSizeStock(it.variantId, it.size, s => {
        if (s < Number(it.qty)) {
          throw new HttpError(409, s > 0
            ? `« ${it.name} » (taille ${it.size}) : il n'en reste que ${s}.`
            : `« ${it.name} » (taille ${it.size}) est épuisé.`, { code: 'OUT_OF_STOCK' });
        }
        return s - Number(it.qty);
      });
      if (!r.found) throw new HttpError(409, `« ${it.name} » (taille ${it.size}) n'est plus disponible.`, { code: 'OUT_OF_STOCK' });
      done.push(it);
    }
  } catch (err) {
    await releaseStock(done);
    throw err;
  }
}
