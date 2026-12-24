import supabase from './db-client.js';
import { HttpError } from './http.js';

const MAX_ATTEMPTS = 5;

// Lit les tailles, calcule la suite, puis n'écrit que si `sizes` n'a pas changé depuis la
// lecture : deux commandes simultanées ne peuvent pas vendre la même paire.
async function guardedUpdate(variantId, compute) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { data: variant, error } = await supabase
      .from('product_variants').select('id,sizes').eq('id', variantId).maybeSingle();
    if (error) throw error;
    const sizes = Array.isArray(variant?.sizes) ? variant.sizes : [];
    const result = variant && compute(sizes);
    if (!result) return null;

    const write = () => supabase.from('product_variants').update(result.values).eq('id', variantId);
    let { data: updated, error: uerr } = await write().eq('sizes', JSON.stringify(sizes)).select();
    // 42883 : colonne `json` (et non `jsonb`), non comparable. On écrit alors sans la garde.
    if (uerr?.code === '42883') ({ data: updated, error: uerr } = await write().select());
    if (uerr) throw uerr;
    if (updated?.length) return { ...result, row: updated[0] };
  }
  throw new HttpError(409, 'Le stock vient de changer. Veuillez réessayer.', { code: 'STOCK_CHANGED' });
}

// Applique `change(stockActuel)` à une taille. null si la taille n'existe pas.
function changeSizeStock(variantId, size, change) {
  return guardedUpdate(variantId, sizes => {
    const current = sizes.find(s => s.size === size);
    if (!current) return null;
    const before = Number(current.stock || 0);
    const after = change(before);
    return { before, after, values: { sizes: sizes.map(s => (s.size === size ? { ...s, stock: after } : s)) } };
  });
}

const stockItems = items => (items || []).filter(it => it.variantId && it.size && Number(it.qty) > 0);
const move = (it, r) => ({ variant_id: it.variantId, product_name: it.name || '', color_name: it.colorName || '', size: it.size, old_stock: r.before, new_stock: r.after });

// Historique des mouvements : utile, mais jamais bloquant.
export async function logStock(moves, change_type) {
  if (!moves.length) return;
  const { error } = await supabase.from('stock_logs').insert(moves.map(m => ({ ...m, change_type })));
  if (error) console.error('stock_logs', error);
}

export async function releaseStock(items) {
  const moves = [];
  for (const it of stockItems(items)) {
    const r = await changeSizeStock(it.variantId, it.size, s => s + Number(it.qty));
    if (r) moves.push(move(it, r));
    else console.warn(`Stock non restauré : variante ${it.variantId} taille ${it.size} introuvable`);
  }
  return moves;
}

// Tout ou rien : si un article manque, ceux déjà réservés sont remis en stock.
export async function reserveStock(items) {
  const done = [], moves = [];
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
      if (!r) throw new HttpError(409, `« ${it.name} » (taille ${it.size}) n'est plus disponible.`, { code: 'OUT_OF_STOCK' });
      done.push(it);
      moves.push(move(it, r));
    }
  } catch (err) {
    await releaseStock(done);
    throw err;
  }
  return moves;
}

// Correction manuelle : refusée si le stock a bougé depuis l'affichage.
export async function setStock(variantId, size, stock, expected) {
  const r = await changeSizeStock(variantId, size, s => {
    if (expected !== undefined && s !== expected) {
      throw new HttpError(409, `Le stock vient de changer (${s} maintenant). Vérifiez puis recommencez.`, { code: 'STOCK_CHANGED' });
    }
    return stock;
  });
  if (!r) throw new HttpError(404, 'Taille introuvable');
  return r;
}

// Enregistre une couleur depuis la fiche produit. `was` est le stock affiché à l'ouverture :
// seule la différence saisie est appliquée, les ventes faites entre-temps sont conservées.
export async function saveVariant(variantId, { sizes, ...values }) {
  const r = await guardedUpdate(variantId, current => ({
    before: current,
    values: {
      ...values,
      sizes: sizes.map(({ size, stock, was }) => {
        const now = current.find(s => s.size === size);
        return { size, stock: now && was !== undefined ? Math.max(0, Number(now.stock || 0) + stock - was) : stock };
      }),
    },
  }));
  if (!r) throw new HttpError(404, 'Couleur introuvable');
  const moves = r.values.sizes.map(s => ({ size: s.size, old_stock: Number(r.before.find(x => x.size === s.size)?.stock || 0), new_stock: s.stock }))
    .filter(m => m.old_stock !== m.new_stock)
    .map(m => ({ ...m, variant_id: variantId, color_name: values.color_name }));
  return { row: r.row, moves };
}
