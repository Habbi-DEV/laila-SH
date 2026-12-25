import supabase from './_utils/db-client.js';
import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError, clientIp } from './_utils/http.js';
import { rateLimit } from './_utils/limit.js';
import { fetchAll, logEvent } from './_utils/events.js';
import { normalizePhone } from './_utils/phone.js';
import { findPromo, publicSettings, readSettings, validateSettings } from './_utils/settings.js';

const text = (v, max) => String(v ?? '').trim().slice(0, max);
// Court et sans copie périmée : un changement enregistré se voit au chargement suivant.
const CDN = 'public, max-age=0, s-maxage=10';

// Seule une cliente livrée peut donner son avis, une fois par produit. Il attend l'accord de la boutique.
async function addReview(req) {
  await rateLimit(`review:${clientIp(req)}`, 30, 3600);
  const b = req.body || {};
  const orderId = Number(b.order_id), productId = Number(b.product_id), rating = Number(b.rating), phone = normalizePhone(b.phone);
  if (!Number.isInteger(orderId) || !Number.isInteger(productId) || !phone) throw new HttpError(400, 'Avis invalide.');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Choisissez une note.');
  const { data: order, error } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
  if (error) throw error;
  if (!order || normalizePhone(order.phone) !== phone) throw new HttpError(404, 'Aucune commande ne correspond à ces informations.');
  if (order.status !== 'delivered' || !(order.items || []).some(i => Number(i.productId) === productId)) throw new HttpError(400, 'Avis possible après la livraison du produit.');
  const { data: old, error: oerr } = await supabase.from('reviews').select('id').eq('order_id', orderId).eq('product_id', productId);
  if (oerr) throw oerr;
  if (old.length) return { ok: true }; // double clic : l'avis est déjà là
  const { error: ierr } = await supabase.from('reviews').insert({ order_id: orderId, product_id: productId, rating, name: text(b.name, 40), text: text(b.text, 600), approved: false });
  if (ierr && ierr.code !== '23505') throw ierr;
  return { ok: true };
}

async function manage() {
  const [settings, reviews, products] = await Promise.all([
    readSettings(),
    fetchAll(() => supabase.from('reviews').select('*').order('id', { ascending: false })),
    fetchAll(() => supabase.from('products').select('id,name').order('id', { ascending: true })),
  ]);
  const names = new Map(products.map(p => [p.id, p.name]));
  return { settings, reviews: reviews.map(r => ({ ...r, product_name: names.get(r.product_id) || '' })) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const type = req.query.type || '';
  try {
    if (req.method === 'GET' && type === 'settings') {
      const settings = publicSettings(await readSettings());
      if (!req.query.fresh) res.setHeader('Cache-Control', CDN);
      return res.status(200).json(settings);
    }
    if (req.method === 'GET' && type === 'reviews') {
      const { data, error } = await supabase.from('reviews').select('id,name,rating,text,created_at').eq('product_id', Number(req.query.product_id) || 0)
        .eq('approved', true).order('id', { ascending: false }).limit(50);
      if (error) throw error;
      res.setHeader('Cache-Control', CDN);
      return res.status(200).json(data);
    }
    if (req.method === 'POST' && type === 'promo') {
      await rateLimit(`promo:${clientIp(req)}`, 30, 600);
      const { code, percent } = findPromo(await readSettings(), req.body?.code);
      return res.status(200).json({ code, percent });
    }
    if (req.method === 'POST' && type === 'review') return res.status(201).json(await addReview(req));

    const admin = await requireAdmin(req);
    if (req.method === 'GET' && type === 'manage') return res.status(200).json(await manage());
    if (req.method === 'PUT' && type === 'settings') {
      const data = validateSettings(req.body || {});
      const { error } = await supabase.from('shop_settings').upsert({ id: 1, data, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (error) throw error;
      await logEvent(admin, 'settings.update', { detail: { free_from: data.free_from, promos: data.promos.map(p => `${p.code} ${p.percent}%`) } });
      return res.status(200).json(data);
    }
    if (req.method === 'PUT' && type === 'review') {
      const id = Number(req.body?.id), approved = !!req.body?.approved;
      const { data, error } = await supabase.from('reviews').update({ approved }).eq('id', id).select();
      if (error) throw error;
      if (!data.length) throw new HttpError(404, 'Avis introuvable.');
      await logEvent(admin, approved ? 'review.show' : 'review.hide', { target: data[0].name });
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE' && type === 'review') {
      const { data, error } = await supabase.from('reviews').delete().eq('id', Number(req.query.id)).select();
      if (error) throw error;
      if (data.length) await logEvent(admin, 'review.delete', { target: data[0].name });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, `shop:${type}`);
  }
}
