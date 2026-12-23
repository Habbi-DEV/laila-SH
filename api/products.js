import supabase from './_utils/db-client.js';
import { verifyAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';

function assertValidPrice(price, discount) {
  if (!(Number(price) > 0)) throw new HttpError(400, 'Prix invalide');
  const d = Number(discount || 0);
  if (!(d >= 0 && d < 100)) throw new HttpError(400, 'La remise doit être comprise entre 0 et 99 %');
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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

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
        if (!isAdmin) return res.status(403).json({ error: 'Accès administrateur requis' });

        const { data: categories } = await supabase.from('categories').select('*');
        const catMap = new Map((categories || []).map(c => [c.id, c.name]));

        const { data: products } = await supabase.from('products').select('*').order('name', { ascending: true });
        const { data: variants } = await supabase.from('product_variants').select('*').order('product_id', { ascending: true });
        const { data: logs } = await supabase.from('stock_logs').select('*').order('created_at', { ascending: false }).limit(20);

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
    const admin = await verifyAdmin(req);
    if (!admin) return res.status(403).json({ error: 'Accès administrateur requis' });

    // 2. طلبات الإضافة (POST)
    if (req.method === 'POST') {
      if (type === 'category') {
        const { name, slug, image } = req.body;
        const { data, error } = await supabase.from('categories').insert({ name, slug, image }).select().single();
        if (error) throw error;
        return res.status(201).json(data);
      }
      
      if (type === 'variant') {
        const rows = Array.isArray(req.body) ? req.body : [req.body];
        const { data, error } = await supabase.from('product_variants').insert(rows).select();
        if (error) throw error;
        return res.status(201).json(data);
      }
      
      if (type === 'product') {
        const { name, description, category_id, price, discount, status, featured } = req.body;
        assertValidPrice(price, discount);
        const { data, error } = await supabase.from('products').insert({
          name, description, category_id, price, discount: discount || 0, status: status || 'draft', featured: !!featured,
        }).select().single();
        if (error) throw error;
        return res.status(201).json(data);
      }
    }

    // 3. طلبات التحديث (PUT)
    if (req.method === 'PUT') {
      if (type === 'inventory') {
        const { variant_id, size, stock } = req.body;
        if (!variant_id || !size) throw new HttpError(400, 'variant_id et size requis');
        if (!Number.isInteger(Number(stock)) || Number(stock) < 0) throw new HttpError(400, 'Stock invalide');

        const { data: variant, error: verr } = await supabase.from('product_variants').select('id,sizes,color_name,product_id').eq('id', Number(variant_id)).single();
        if (verr) throw verr;

        const { data: product } = await supabase.from('products').select('name').eq('id', variant.product_id).single();

        const sizes = Array.isArray(variant.sizes) ? variant.sizes : [];
        const oldStock = sizes.find(s => s.size === size)?.stock || 0;
        const updated = sizes.map(s => s.size === size ? { ...s, stock: Number(stock) } : s);
        if (!updated.some(s => s.size === size)) updated.push({ size, stock: Number(stock) });

        const { error: uerr } = await supabase.from('product_variants').update({ sizes: updated }).eq('id', variant.id);
        if (uerr) throw uerr;

        await supabase.from('stock_logs').insert({
          variant_id: variant.id, product_name: product?.name || '', color_name: variant.color_name || '',
          size, old_stock: oldStock, new_stock: Number(stock), change_type: 'manual',
        });
        return res.status(200).json({ ok: true });
      }

      if (type === 'variant') {
        const { product_id, variants } = req.body;
        const pid = Number(product_id);
        if (!pid || !Array.isArray(variants) || !variants.length) throw new HttpError(400, 'Ajoutez au moins une couleur');

        // Les couleurs existantes gardent leur id (paniers et commandes y font référence).
        // La suppression vient en dernier : un échec ne fait jamais perdre les couleurs.
        const { data: existing, error: eerr } = await supabase.from('product_variants').select('id').eq('product_id', pid);
        if (eerr) throw eerr;
        const known = new Set(existing.map(v => v.id));
        const kept = [];
        for (const { id, ...row } of variants) {
          const values = { ...row, product_id: pid };
          const { data, error } = known.has(Number(id))
            ? await supabase.from('product_variants').update(values).eq('id', Number(id)).select().single()
            : await supabase.from('product_variants').insert(values).select().single();
          if (error) throw error;
          kept.push(data);
        }
        const removed = [...known].filter(vid => !kept.some(v => v.id === vid));
        if (removed.length) {
          const { error } = await supabase.from('product_variants').delete().in('id', removed);
          if (error) throw error;
        }
        return res.status(200).json(kept);
      }

      if (type === 'product') {
        const { id, name, description, category_id, price, discount, status, featured } = req.body;
        assertValidPrice(price, discount);
        const { data, error } = await supabase.from('products').update({
          name, description, category_id, price, discount, status, featured,
        }).eq('id', id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }
    }

    // 4. طلبات الحذف (DELETE)
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      
      if (type === 'variant') {
        const { error } = await supabase.from('product_variants').delete().eq('id', Number(id));
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      
      if (type === 'product') {
        await supabase.from('product_variants').delete().eq('product_id', Number(id));
        const { error } = await supabase.from('products').delete().eq('id', Number(id));
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return sendError(res, err, `products:${type}`);
  }
}
