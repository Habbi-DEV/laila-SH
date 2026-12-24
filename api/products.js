import supabase from './_utils/db-client.js';
import { requireAdmin, verifyAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { logEvent } from './_utils/events.js';
import { logStock, saveVariant, setStock } from './_utils/stock.js';

function assertValidPrice(price, discount) {
  if (!(Number(price) > 0)) throw new HttpError(400, 'Prix invalide');
  const d = Number(discount || 0);
  if (!(d >= 0 && d < 100)) throw new HttpError(400, 'La remise doit être comprise entre 0 et 99 %');
}

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const validStock = v => Number.isInteger(v) && v >= 0 && v <= 99999;
const validImage = u => typeof u === 'string' && u.length < 500 && /^(https:\/\/|\/(?!\/))/.test(u);

// Seuls ces champs peuvent être écrits, quoi qu'envoie le navigateur.
function readProduct(b) {
  assertValidPrice(b.price, b.discount);
  const name = text(b.name, 150);
  if (!name) throw new HttpError(400, 'Nom requis');
  return {
    name, description: text(b.description, 5000), category_id: Number(b.category_id) || null,
    price: Number(b.price), discount: Number(b.discount || 0),
    status: b.status === 'active' ? 'active' : 'draft', featured: !!b.featured,
  };
}

function readVariant(v) {
  const color_name = text(v?.color_name, 60);
  const color_hex = v?.color_hex || '#000000';
  if (!color_name || !/^#[0-9a-f]{3,8}$/i.test(color_hex)) throw new HttpError(400, 'Couleur invalide');
  const images = v.images || [], sizes = v.sizes || [];
  if (!Array.isArray(images) || images.length > 20 || !images.every(validImage)) throw new HttpError(400, 'Photo invalide');
  if (!Array.isArray(sizes) || sizes.length > 40) throw new HttpError(400, 'Tailles invalides');
  return {
    color_name, color_hex, images, color_type: v.color_type === 'primary' ? 'primary' : 'other', is_default: !!v.is_default,
    sizes: sizes.map(s => {
      const size = text(s?.size, 20), stock = Number(s?.stock);
      if (!size || !validStock(stock)) throw new HttpError(400, 'Stock invalide');
      return validStock(s.was) ? { size, stock, was: s.was } : { size, stock };
    }),
  };
}

// --- دوال مساعدة (من ملف products القديم) ---
function withCategoryName(products, categories) {
  const cmap = new Map(categories.map(c => [c.id, c]));
  return products.map(p => ({
    ...p,
    category_name: cmap.get(p.category_id)?.name || null,
    category_slug: cmap.get(p.category_id)?.slug || null,
  }));
}

function attachVariantsSummary(products, variants) {
  const byPid = new Map();
  for (const v of variants) {
    if (!byPid.has(v.product_id)) byPid.set(v.product_id, []);
    byPid.get(v.product_id).push(v);
  }
  return products.map(p => {
    const pv = byPid.get(p.id) || [];
    const def = pv.find(v => v.is_default) || pv[0];
    const cover = def?.images?.[0] || pv[0]?.images?.[0] || null;
    const colors = pv.map(v => ({ hex: v.color_hex, name: v.color_name, type: v.color_type }));
    const totalStock = pv.reduce((s, v) => s + ((v.sizes || []).reduce((q, sz) => q + Number(sz.stock || 0), 0)), 0);
    const sizeSet = new Set();
    for (const v of pv) {
      for (const sz of (v.sizes || [])) {
        if (Number(sz.stock) > 0) sizeSet.add(sz.size);
      }
    }
    const sizes = [...sizeSet].sort((a, b) => Number(a) - Number(b));
    return { ...p, cover_image: cover, colors, in_stock: totalStock > 0, sizes };
  });
}

// --- الدالة الرئيسية للـ API ---
export default async function handler(req, res) {

  // تحديد نوع العملية المطلوبة (افتراضياً product)
  // الأنواع المتاحة: 'product', 'category', 'variant', 'inventory'
  const type = req.query.type || 'product';

  // Réponses publiques gardées 1 min par le CDN de Vercel, puis rafraîchies en arrière-plan.
  // Prix et stock sont revérifiés à la commande. L'admin (`fresh`) lit toujours la base.
  const cachePublic = () => res.setHeader('Cache-Control', req.headers.authorization || req.query.fresh
    ? 'private, no-store'
    : 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');

  try {
    // ==========================================
    // 1. طلبات الجلب (GET)
    // ==========================================
    if (req.method === 'GET') {
      // Les brouillons ne sont visibles que par l'administrateur.
      const isAdmin = req.headers.authorization ? !!(await verifyAdmin(req)) : false;

      // --- الجرد (Inventory) [يتطلب صلاحيات مدير] ---
      if (type === 'inventory') {
        await requireAdmin(req);
        cachePublic();

        // Une lecture ratée doit se voir, pas s'afficher comme un stock vide.
        const read = async q => { const { data, error } = await q; if (error) throw error; return data; };
        const [categories, products, variants, logs] = await Promise.all([
          read(supabase.from('categories').select('*')),
          read(supabase.from('products').select('*').order('name', { ascending: true })),
          read(supabase.from('product_variants').select('*').order('product_id', { ascending: true })),
          read(supabase.from('stock_logs').select('*').order('created_at', { ascending: false }).limit(40)),
        ]);
        const catMap = new Map(categories.map(c => [c.id, c.name]));

        const variantsByProduct = new Map();
        for (const v of variants || []) {
          if (!variantsByProduct.has(v.product_id)) variantsByProduct.set(v.product_id, []);
          variantsByProduct.get(v.product_id).push(v);
        }

        const result = (products || []).map(p => {
          const pvars = variantsByProduct.get(p.id) || [];
          const def = pvars.find(v => v.is_default) || pvars[0];
          const cover = def?.images?.[0] || pvars[0]?.images?.[0] || null;
          return {
            id: p.id,
            name: p.name,
            category_name: catMap.get(p.category_id) || null,
            price: Number(p.price), discount: Number(p.discount || 0), status: p.status,
            cover_image: cover,
            variants: pvars.map(v => ({
              id: v.id, color_name: v.color_name, color_hex: v.color_hex, sizes: v.sizes || [], images: v.images || [],
            })),
          };
        });
        return res.status(200).json({ products: result, logs: logs || [] });
      }

      // --- التصنيفات (Categories) ---
      if (type === 'category') {
        const { data, error } = await supabase.from('categories').select('*').order('id', { ascending: true });
        if (error) throw error;
        cachePublic();
        return res.status(200).json(data);
      }

      // --- المتغيرات (Variants) ---
      if (type === 'variant') {
        const pid = req.query.product_id;
        if (!isAdmin) {
          const { data: p } = await supabase.from('products').select('status').eq('id', Number(pid)).maybeSingle();
          if (p?.status !== 'active') throw new HttpError(404, 'Produit introuvable');
        }
        const { data, error } = await supabase.from('product_variants').select('*').eq('product_id', Number(pid)).order('is_default', { ascending: false });
        if (error) throw error;
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(200).json(data);
      }

      // --- المنتجات (Products) [الافتراضي] ---
      if (type === 'product') {
        // Le client envoie le paramètre sous le nom "cat" (voir ProductsAPI.getProducts
        // dans src/lib/api.ts : params.append('cat', filters.category)). Lire "category"
        // ici ne matchait jamais aucune clé de req.query → le filtre de catégorie était
        // silencieusement ignoré et l'API renvoyait toujours tous les produits, quelle
        // que soit la catégorie sélectionnée côté client.
        const { id, cat, featured } = req.query;
        const rows = async query => {
          const { data, error } = await query;
          if (error) throw error;
          return data;
        };
        const categoriesQuery = rows(supabase.from('categories').select('*'));

        let q = supabase.from('products').select('*');
        if (!isAdmin) q = q.eq('status', 'active');
        if (id) q = q.eq('id', Number(id) || 0);
        else if (cat) {
          const cid = (await categoriesQuery).find(c => c.slug === cat)?.id;
          q = q.eq('category_id', cid || 0); // catégorie inconnue : aucun produit
        }
        if (featured === 'true' && !id) q = q.eq('featured', true);

        // Les trois lectures partent ensemble : un seul aller-retour vers la base.
        let vq = supabase.from('product_variants').select('*');
        if (id) vq = vq.eq('product_id', Number(id) || 0);
        const [categories, products, variants] = await Promise.all([
          categoriesQuery,
          rows(q.order('created_at', { ascending: false })),
          rows(vq.order('is_default', { ascending: false })),
        ]);
        const out = withCategoryName(products, categories);

        if (id) {
          if (!out.length) throw new HttpError(404, 'Produit introuvable');
          cachePublic();
          return res.status(200).json({ product: out[0], variants });
        }
        cachePublic();
        return res.status(200).json(attachVariantsSummary(out, variants));
      }
    }

    // ==========================================
    // حماية التعديلات: جميع عمليات POST, PUT, DELETE تتطلب مدير
    // ==========================================
    const admin = await requireAdmin(req);
    res.setHeader('Cache-Control', 'private, no-store');
    const body = req.body || {};

    if (req.method === 'POST' && type === 'product') {
      const { data, error } = await supabase.from('products').insert(readProduct(body)).select().single();
      if (error) throw error;
      await logEvent(admin, 'product.create', { target: data.name });
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      if (type === 'inventory') {
        const size = text(body.size, 20), stock = Number(body.stock);
        if (!Number(body.variant_id) || !size) throw new HttpError(400, 'variant_id et size requis');
        if (!validStock(stock)) throw new HttpError(400, 'Stock invalide');
        const { data: variant, error: verr } = await supabase.from('product_variants').select('id,color_name,product_id').eq('id', Number(body.variant_id)).maybeSingle();
        if (verr) throw verr;
        if (!variant) throw new HttpError(404, 'Couleur introuvable');
        const { data: product } = await supabase.from('products').select('name').eq('id', variant.product_id).maybeSingle();
        const r = await setStock(variant.id, size, stock, validStock(body.expected) ? body.expected : undefined);
        if (r.before !== r.after) {
          await logStock([{ variant_id: variant.id, product_name: product?.name || '', color_name: variant.color_name || '', size, old_stock: r.before, new_stock: r.after }], 'manual');
        }
        return res.status(200).json({ ok: true, stock: r.after });
      }

      if (type === 'variant') {
        const pid = Number(body.product_id);
        if (!pid || !Array.isArray(body.variants) || !body.variants.length) throw new HttpError(400, 'Ajoutez au moins une couleur');
        const wanted = body.variants.slice(0, 30).map(v => ({ id: Number(v?.id), row: readVariant(v) }));

        // Les couleurs existantes gardent leur id (paniers et commandes y font référence).
        // La suppression vient en dernier : un échec ne fait jamais perdre les couleurs.
        const { data: existing, error: eerr } = await supabase.from('product_variants').select('id').eq('product_id', pid);
        if (eerr) throw eerr;
        const { data: product } = await supabase.from('products').select('name').eq('id', pid).maybeSingle();
        if (!product) throw new HttpError(404, 'Produit introuvable');
        const known = new Set(existing.map(v => v.id));
        const kept = [];
        for (const { id, row } of wanted) {
          if (known.has(id)) {
            const saved = await saveVariant(id, row);
            await logStock(saved.moves.map(m => ({ ...m, product_name: product.name })), 'manual');
            kept.push(saved.row);
          } else {
            const { data, error } = await supabase.from('product_variants')
              .insert({ ...row, product_id: pid, sizes: row.sizes.map(({ size, stock }) => ({ size, stock })) }).select().single();
            if (error) throw error;
            kept.push(data);
          }
        }
        const removed = [...known].filter(vid => !kept.some(v => v.id === vid));
        if (removed.length) {
          const { error } = await supabase.from('product_variants').delete().in('id', removed);
          if (error) throw error;
        }
        return res.status(200).json(kept);
      }

      if (type === 'product') {
        const values = readProduct(body);
        const { data: old } = await supabase.from('products').select('*').eq('id', Number(body.id)).maybeSingle();
        if (!old) throw new HttpError(404, 'Produit introuvable');
        const { data, error } = await supabase.from('products').update(values).eq('id', old.id).select().single();
        if (error) throw error;
        const detail = {};
        for (const k of ['price', 'discount', 'status']) if (String(old[k]) !== String(values[k])) detail[k] = [old[k], values[k]];
        await logEvent(admin, 'product.update', { target: data.name, detail });
        return res.status(200).json(data);
      }
    }

    if (req.method === 'DELETE' && type === 'product') {
      const id = Number(req.query.id);
      const { data: old } = await supabase.from('products').select('name').eq('id', id).maybeSingle();
      if (!old) throw new HttpError(404, 'Produit introuvable');
      const { error: verr } = await supabase.from('product_variants').delete().eq('product_id', id);
      if (verr) throw verr;
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      await logEvent(admin, 'product.delete', { target: old.name });
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return sendError(res, err, `products:${type}`);
  }
}
