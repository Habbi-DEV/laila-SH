import supabase from './_utils/db-client.js';
import { verifyAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError, rateLimit, clientIp } from './_utils/http.js';
import { buildTrustedItems, productsTotal } from './_utils/pricing.js';
import { reserveStock, releaseStock } from './_utils/stock.js';
import { createZrParcel, getZrLabel, checkZr, isFakeTracking } from './_utils/zrexpress.js';
import { normalizePhone } from './_utils/phone.js';

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
const RELEASED = ['cancelled', 'returned']; // statuts pour lesquels le stock est rendu
const MERGEABLE = ['pending', 'confirmed'];
// Illizi, Tindouf, Bordj Badji Mokhtar, Djanet : ZR Express n'y livre pas.
const CLOSED_WILAYAS = [33, 37, 50, 56];
const openOnly = wilayas => wilayas.filter(w => !CLOSED_WILAYAS.includes(w.id));
const HOUR = 60 * 60 * 1000;
const MAX_ORDERS_PER_PHONE_PER_HOUR = 3;

const text = (v, max) => String(v ?? '').trim().slice(0, max);

async function requireAdmin(req) {
  const admin = await verifyAdmin(req);
  if (!admin) throw new HttpError(403, 'Accès administrateur requis');
  return admin;
}

async function getOrder(id) {
  const { data, error } = await supabase.from('orders').select('*').eq('id', Number(id)).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'Commande introuvable');
  return data;
}

// Comparaison sur le numéro normalisé : d'anciens clients sont enregistrés avec espaces ou +213.
async function blacklistedPhones() {
  const { data, error } = await supabase.from('customers').select('phone').eq('is_blacklisted', true);
  if (error) throw error;
  return new Set(data.map(c => normalizePhone(c.phone) || c.phone));
}

// Ajoute livraison, suivi et liste noire aux commandes (vue administrateur).
async function withDetails(orders) {
  if (!orders.length) return orders;
  const ids = orders.map(o => o.id);
  const [ship, track, black] = await Promise.all([
    supabase.from('order_shipping').select('*').in('order_id', ids),
    supabase.from('order_tracking').select('*').in('order_id', ids),
    blacklistedPhones(),
  ]);
  for (const r of [ship, track]) if (r.error) throw r.error;
  const smap = new Map(ship.data.map(s => [s.order_id, s]));
  const tmap = new Map(track.data.map(t => [t.order_id, t]));
  return orders.map(o => {
    const t = tmap.get(o.id);
    return {
      ...o,
      shipping: smap.get(o.id) || null,
      tracking_number: t?.tracking_number || null,
      tracking_is_fake: isFakeTracking(o.id, t?.tracking_number),
      is_blacklisted: black.has(normalizePhone(o.phone) || o.phone),
    };
  });
}

async function listOrders() {
  const all = [];
  const PAGE = 200;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('orders').select('*')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...await withDetails(data));
    if (data.length < PAGE) return all;
  }
}

async function createOrder(req) {
  const b = req.body || {};
  // Large : les abonnés mobiles partagent souvent une IP. La vraie limite est celle par téléphone.
  rateLimit(`order:${clientIp(req)}`, 40, HOUR);

  const customer_name = text(b.customer_name, 100);
  const phone = normalizePhone(b.phone);
  const address = text(b.address, 250);
  const delivery_type = b.delivery_type === 'desk' ? 'desk' : 'home';
  if (customer_name.length < 2) throw new HttpError(400, 'Veuillez indiquer votre nom.');
  if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide (ex. 0550 12 34 56).');
  if (delivery_type === 'home' && !address) throw new HttpError(400, 'Veuillez indiquer votre adresse.');
  if (!b.wilaya_id || !b.commune_id) throw new HttpError(400, 'Veuillez sélectionner votre wilaya et votre commune.');

  const [wilaya, commune, blacklist, recent] = await Promise.all([
    supabase.from('wilayas').select('*').eq('id', Number(b.wilaya_id)).maybeSingle(),
    supabase.from('communes').select('id,name,wilaya_id').eq('id', Number(b.commune_id)).maybeSingle(),
    blacklistedPhones(),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('phone', phone)
      .gte('created_at', new Date(Date.now() - HOUR).toISOString()),
  ]);
  for (const r of [wilaya, commune, recent]) if (r.error) throw r.error;
  if (!wilaya.data) throw new HttpError(400, 'Wilaya invalide.');
  if (CLOSED_WILAYAS.includes(wilaya.data.id)) throw new HttpError(400, `La livraison n’est pas disponible à ${wilaya.data.name} pour le moment.`);
  if (!commune.data || commune.data.wilaya_id !== wilaya.data.id) throw new HttpError(400, 'Commune invalide pour cette wilaya.');
  if (blacklist.has(phone)) throw new HttpError(403, 'Commande impossible en ligne. Veuillez contacter la boutique.');
  if ((recent.count || 0) >= MAX_ORDERS_PER_PHONE_PER_HOUR) {
    throw new HttpError(429, 'Plusieurs commandes viennent d’être passées avec ce numéro. Réessayez dans une heure.');
  }

  const items = await buildTrustedItems(b.items);
  const shipping_price = Number(delivery_type === 'desk' ? wilaya.data.desk_shipping_price : wilaya.data.home_shipping_price);

  await reserveStock(items);
  let order = null;
  try {
    const { data, error } = await supabase.from('orders').insert({
      customer_name, phone, address: address || `Stopdesk ${commune.data.name}`,
      city: commune.data.name, commune_id: commune.data.id,
      total: productsTotal(items) + shipping_price, payment_method: 'cod', status: 'pending', items,
    }).select().single();
    if (error) throw error;
    order = data;
    const { error: serr } = await supabase.from('order_shipping').insert({
      order_id: order.id, wilaya_id: wilaya.data.id, wilaya_name: wilaya.data.name, delivery_type, shipping_price,
    });
    if (serr) throw serr;
  } catch (err) {
    // Jamais de commande incomplète ni de stock bloqué.
    if (order) await supabase.from('orders').delete().eq('id', order.id);
    await releaseStock(items);
    throw err;
  }

  // Non bloquant : la commande est déjà enregistrée.
  const { error: cerr } = await supabase.from('customers').upsert({ phone, name: customer_name }, { onConflict: 'phone' });
  if (cerr) console.error('customers upsert', cerr);

  return { id: order.id, phone, total: order.total, status: order.status, created_at: order.created_at };
}

// Suivi public : il faut le numéro de commande ET le téléphone. Ni nom ni adresse en réponse.
async function trackOrder(req) {
  rateLimit(`track:${clientIp(req)}`, 120, 10 * 60 * 1000);
  const id = Number(req.body?.id);
  const phone = normalizePhone(req.body?.phone);
  if (!Number.isInteger(id) || id < 1 || !phone) throw new HttpError(400, 'Indiquez le numéro de commande et le téléphone utilisé.');

  const { data: order, error } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  // Les anciennes commandes ont pu être enregistrées avec des espaces ou +213.
  if (!order || normalizePhone(order.phone) !== phone) throw new HttpError(404, 'Aucune commande ne correspond à ces informations.');

  const [o] = await withDetails([order]);
  return {
    id: o.id, status: o.status, created_at: o.created_at, total: Number(o.total), city: o.city,
    items: (o.items || []).map(({ name, colorName, size, qty, price, image }) => ({ name, colorName, size, qty, price, image })),
    delivery_type: o.shipping?.delivery_type || null,
    shipping_price: Number(o.shipping?.shipping_price || 0),
    tracking_number: o.tracking_is_fake ? null : o.tracking_number,
  };
}

async function mergeOrders({ primary_id, secondary_ids }) {
  const primaryId = Number(primary_id);
  const ids = [...new Set((Array.isArray(secondary_ids) ? secondary_ids : []).map(Number))].filter(i => i && i !== primaryId);
  if (!primaryId || !ids.length) throw new HttpError(400, 'Choisissez la commande principale et celles à fusionner.');

  const primary = await getOrder(primaryId);
  const { data: secondaries, error } = await supabase.from('orders').select('*').in('id', ids);
  if (error) throw error;
  if (secondaries.length !== ids.length) throw new HttpError(404, 'Une des commandes est introuvable.');
  if ([primary, ...secondaries].some(o => !MERGEABLE.includes(o.status))) {
    throw new HttpError(409, 'Seules les commandes en attente ou confirmées peuvent être fusionnées.');
  }
  if (secondaries.some(o => normalizePhone(o.phone) !== normalizePhone(primary.phone))) {
    throw new HttpError(409, 'Ces commandes n’ont pas le même numéro de téléphone.');
  }

  // Réclamer d'abord les secondaires : un double clic ne peut pas ajouter leurs articles deux fois.
  const { data: claimed, error: cerr } = await supabase.from('orders').update({ status: 'merged' })
    .in('id', ids).in('status', MERGEABLE).select('id,items');
  if (cerr) throw cerr;
  const undo = async () => {
    for (const s of secondaries.filter(x => claimed.some(c => c.id === x.id))) {
      await supabase.from('orders').update({ status: s.status }).eq('id', s.id);
    }
  };
  if (claimed.length !== ids.length) { await undo(); throw new HttpError(409, 'Ces commandes viennent de changer. Actualisez la page.'); }

  const { data: ship } = await supabase.from('order_shipping').select('*').eq('order_id', primary.id).maybeSingle();
  const items = [...(primary.items || []), ...secondaries.flatMap(s => s.items || [])];
  const { data: updated, error: uerr } = await supabase.from('orders')
    .update({ items, total: productsTotal(items) + Number(ship?.shipping_price || 0) }).eq('id', primary.id).select().single();
  if (uerr) { await undo(); throw uerr; }

  const { error: merr } = await supabase.from('order_merges')
    .insert(ids.map(sid => ({ primary_order_id: primary.id, merged_order_id: sid })));
  if (merr) console.error('order_merges', merr); // historique seulement, la fusion est faite
  return { primary: { ...updated, shipping: ship || null }, merged_count: ids.length };
}

async function shipOrder({ order_id, hub_id }) {
  const order = await getOrder(order_id);
  if (['cancelled', 'returned', 'merged'].includes(order.status)) throw new HttpError(409, 'Cette commande ne peut pas être expédiée.');
  const [ship, track] = await Promise.all([
    supabase.from('order_shipping').select('*').eq('order_id', order.id).maybeSingle(),
    supabase.from('order_tracking').select('*').eq('order_id', order.id),
  ]);
  if (ship.error) throw ship.error;
  if (track.error) throw track.error;
  if (!ship.data) throw new HttpError(409, 'Informations de livraison manquantes pour cette commande.');
  const existing = track.data || [];
  if (existing.some(t => !isFakeTracking(order.id, t.tracking_number))) throw new HttpError(409, 'Un colis existe déjà pour cette commande.');

  // En cas d'échec on s'arrête ici : ni faux numéro, ni changement de statut.
  const communes = await supabase.from('communes').select('name').eq('wilaya_id', ship.data.wilaya_id);
  if (communes.error) throw communes.error;
  const result = await createZrParcel(order, ship.data, { siteNames: communes.data.map(c => c.name), hubId: hub_id ? String(hub_id) : null });

  const row = { tracking_number: result.tracking_number, shipping_voucher_url: null };
  const { error } = existing.length
    ? await supabase.from('order_tracking').update(row).eq('order_id', order.id)
    : await supabase.from('order_tracking').insert({ order_id: order.id, ...row });
  if (error) {
    console.error('order_tracking', error);
    throw new HttpError(500, `Colis créé chez ZR Express (${result.tracking_number}) mais non enregistré ici. Cliquez de nouveau : il ne sera pas créé deux fois.`);
  }
  if (MERGEABLE.includes(order.status)) {
    const { error: serr } = await supabase.from('orders').update({ status: 'shipped' }).eq('id', order.id);
    if (serr) throw serr;
  }
  return result;
}

async function orderLabel({ order_id }) {
  const { data, error } = await supabase.from('order_tracking').select('*').eq('order_id', Number(order_id));
  if (error) throw error;
  const t = data.find(x => !isFakeTracking(x.order_id, x.tracking_number));
  if (!t) throw new HttpError(404, 'Aucun colis pour cette commande.');
  return getZrLabel(t.tracking_number);
}

async function checkCarrier() {
  const { data: wilayas, error } = await supabase.from('wilayas').select('*').order('id', { ascending: true });
  if (error) throw error;
  const communes = [];
  const PAGE = 1000; // Supabase ne renvoie jamais plus de 1000 lignes à la fois
  for (let from = 0; ; from += PAGE) {
    const { data, error: cerr } = await supabase.from('communes').select('id,name,wilaya_id').order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (cerr) throw cerr;
    communes.push(...data);
    if (data.length < PAGE) break;
  }
  return checkZr(openOnly(wilayas), communes);
}

async function updateStatus({ id, status }) {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Statut invalide');
  const order = await getOrder(id);
  if (order.status === status) return order;
  if (order.status === 'merged') throw new HttpError(409, 'Cette commande a été fusionnée : modifiez la commande principale.');

  const wasReleased = RELEASED.includes(order.status);
  const willRelease = RELEASED.includes(status);
  // Le stock ne bouge qu'en changeant de camp : annulée → retournée ne le rend pas deux fois.
  if (wasReleased && !willRelease) await reserveStock(order.items);

  const { data, error } = await supabase.from('orders').update({ status })
    .eq('id', order.id).eq('status', order.status).select();
  if (error || !data.length) {
    if (wasReleased && !willRelease) await releaseStock(order.items);
    throw error || new HttpError(409, 'Cette commande vient d’être modifiée. Actualisez la page.');
  }
  if (!wasReleased && willRelease) await releaseStock(order.items);
  return data[0];
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const type = req.query.type || 'order';

  try {
    if (req.method === 'GET') {
      if (type === 'wilayas') {
        const { data, error } = await supabase.from('wilayas').select('*').order('id', { ascending: true });
        if (error) throw error;
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
        return res.status(200).json(openOnly(data));
      }
      if (type === 'communes') {
        if (!Number(req.query.wilaya_id)) throw new HttpError(400, 'wilaya_id requis');
        const { data, error } = await supabase.from('communes').select('*').eq('wilaya_id', Number(req.query.wilaya_id)).order('name', { ascending: true });
        if (error) throw error;
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
        return res.status(200).json(data);
      }
      if (type === 'order') {
        await requireAdmin(req);
        if (req.query.id) return res.status(200).json((await withDetails([await getOrder(req.query.id)]))[0]);
        return res.status(200).json(await listOrders());
      }
    }

    if (req.method === 'POST') {
      if (type === 'order') return res.status(201).json(await createOrder(req));
      if (type === 'track') return res.status(200).json(await trackOrder(req));
      await requireAdmin(req);
      if (type === 'merge') return res.status(200).json(await mergeOrders(req.body || {}));
      if (type === 'shipping') return res.status(200).json(await shipOrder(req.body || {}));
      if (type === 'label') return res.status(200).json(await orderLabel(req.body || {}));
      if (type === 'carrier-check') return res.status(200).json(await checkCarrier());
    }

    if (req.method === 'PUT' && type === 'order') {
      await requireAdmin(req);
      return res.status(200).json(await updateStatus(req.body || {}));
    }

    return res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, `orders:${type}`);
  }
}
