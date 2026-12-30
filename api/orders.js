import supabase from './_utils/db-client.js';
import { requireAdmin } from './_utils/verify-admin.js';
import { fetchAll, logEvent } from './_utils/events.js';
import { HttpError, sendError, clientIp } from './_utils/http.js';
import { rateLimit } from './_utils/limit.js';
import { PUBLIC_LIMITS, buildTrustedItems, productsTotal } from './_utils/pricing.js';
import { reserveStock, releaseStock, logStock } from './_utils/stock.js';
import { TO_CONFIRM, createZrParcel, getZrLabel, checkZr, planCommunes, isFakeTracking } from './_utils/zrexpress.js';
import { normalizePhone } from './_utils/phone.js';
import { CLOSED_WILAYAS, openOnly } from './_utils/wilayas.js';
import { findPromo, readSettings, withPromo } from './_utils/settings.js';
import { notifyOrder } from './_utils/telegram.js';

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
const RELEASED = ['cancelled', 'returned']; // statuts pour lesquels le stock est rendu
const MERGEABLE = ['pending', 'confirmed'];
const HOUR = 3600; // secondes
const MAX_ORDERS_PER_PHONE_PER_HOUR = 3;
const MAX_PENDING_PER_PHONE = 2;

const text = (v, max) => String(v ?? '').trim().slice(0, max);

// `rev` augmente à chaque changement d'articles : on n'agit jamais sur une version périmée.
const sameRev = (query, order) => (order.rev === undefined ? query : query.eq('rev', order.rev));
const nextRev = order => (order.rev === undefined ? {} : { rev: order.rev + 1 });
const CHANGED = 'Cette commande vient d’être modifiée. Actualisez la page.';
const CALL_RESULTS = ['no_answer', 'later', 'reached', 'wrong_number'];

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
  const [ship, track, black, events] = await Promise.all([
    supabase.from('order_shipping').select('*').in('order_id', ids),
    supabase.from('order_tracking').select('*').in('order_id', ids),
    blacklistedPhones(),
    supabase.from('admin_events').select('order_id,action,detail,created_at').in('order_id', ids).in('action', ['order.call', 'order.note'])
      .order('created_at', { ascending: true }).limit(1000),
  ]);
  if (events.error) console.error('admin_events', events.error); // les commandes restent lisibles
  const notes = events.data || [];
  for (const r of [ship, track]) if (r.error) throw r.error;
  const smap = new Map(ship.data.map(s => [s.order_id, s]));
  const tmap = new Map(track.data.map(t => [t.order_id, t]));
  return orders.map(o => {
    const t = tmap.get(o.id);
    const calls = notes.filter(e => e.order_id === o.id && e.action === 'order.call');
    const last = calls.at(-1);
    return {
      ...o,
      shipping: smap.get(o.id) || null,
      tracking_number: t?.tracking_number || null,
      tracking_is_fake: isFakeTracking(o.id, t?.tracking_number),
      is_blacklisted: black.has(normalizePhone(o.phone) || o.phone),
      calls: calls.length,
      last_call: last ? { result: last.detail?.result, at: last.created_at } : null,
      note: notes.filter(e => e.order_id === o.id && e.action === 'order.note').at(-1)?.detail?.text || null,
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

// Coordonnées et livraison, vérifiées avec la base (création et modification).
async function readDelivery(b) {
  const customer_name = text(b.customer_name, 100);
  const phone = normalizePhone(b.phone);
  const address = text(b.address, 250);
  const delivery_type = b.delivery_type === 'desk' ? 'desk' : 'home';
  if (customer_name.length < 2) throw new HttpError(400, 'Veuillez indiquer votre nom.');
  if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide (ex. 0550 12 34 56).');
  if (!b.wilaya_id || !b.commune_id) throw new HttpError(400, 'Veuillez sélectionner votre wilaya et votre commune.');

  const [wilaya, commune] = await Promise.all([
    supabase.from('wilayas').select('*').eq('id', Number(b.wilaya_id)).maybeSingle(),
    supabase.from('communes').select('id,name,wilaya_id').eq('id', Number(b.commune_id)).maybeSingle(),
  ]);
  for (const r of [wilaya, commune]) if (r.error) throw r.error;
  if (!wilaya.data) throw new HttpError(400, 'Wilaya invalide.');
  if (CLOSED_WILAYAS.includes(wilaya.data.id)) throw new HttpError(400, `La livraison n’est pas disponible à ${wilaya.data.name} pour le moment.`);
  if (!commune.data || commune.data.wilaya_id !== wilaya.data.id) throw new HttpError(400, 'Commune invalide pour cette wilaya.');
  return {
    phone,
    customer: {
      customer_name, phone, city: commune.data.name, commune_id: commune.data.id,
      address: address || (delivery_type === 'desk' ? `Stopdesk ${commune.data.name}` : `${commune.data.name}${TO_CONFIRM}`),
    },
    shipping: {
      wilaya_id: wilaya.data.id, wilaya_name: wilaya.data.name, delivery_type,
      shipping_price: Number(delivery_type === 'desk' ? wilaya.data.desk_shipping_price : wilaya.data.home_shipping_price),
    },
  };
}

// `admin` : commande saisie par la boutique (téléphone, Instagram…), sans les limites du public.
async function createOrder(req, admin = null) {
  const b = req.body || {};
  // Assez large : les abonnés mobiles partagent souvent une IP.
  if (!admin) await rateLimit(`order:${clientIp(req)}`, 20, HOUR);
  const { phone, customer, shipping } = await readDelivery(b);

  if (!admin) {
    const count = () => supabase.from('orders').select('id', { count: 'exact', head: true }).eq('phone', phone);
    const [blacklist, recent, pending] = await Promise.all([
      blacklistedPhones(),
      count().gte('created_at', new Date(Date.now() - HOUR * 1000).toISOString()),
      count().eq('status', 'pending'),
    ]);
    for (const r of [recent, pending]) if (r.error) throw r.error;
    if (blacklist.has(phone)) throw new HttpError(403, 'Commande impossible en ligne. Veuillez contacter la boutique.');
    if ((pending.count || 0) >= MAX_PENDING_PER_PHONE) {
      throw new HttpError(409, 'Des commandes avec ce numéro attendent déjà notre appel.', { code: 'PENDING_LIMIT' });
    }
    if ((recent.count || 0) >= MAX_ORDERS_PER_PHONE_PER_HOUR) {
      throw new HttpError(429, 'Plusieurs commandes viennent d’être passées avec ce numéro. Réessayez dans une heure.');
    }
  }
  let items = await buildTrustedItems(b.items, admin ? {} : { limits: PUBLIC_LIMITS });
  // Offres de la boutique en ligne. Une commande saisie à la main garde les prix affichés à l'administrateur.
  if (!admin) {
    let settings = null;
    try { settings = await readSettings(); } catch (err) { console.error('settings', err); } // vendre passe avant les offres
    if (b.promo) {
      const promo = findPromo(settings || { promos: [] }, b.promo.code);
      if (Number(b.promo.percent) !== promo.percent) throw new HttpError(409, 'Ce code promo a changé. Saisissez-le de nouveau.', { code: 'PROMO_INVALID' });
      items = withPromo(items, promo);
    }
    if (settings?.free_from > 0 && productsTotal(items) >= settings.free_from) shipping.shipping_price = 0;
  }
  // Le client paie le prix de livraison qu'il a vu, sinon on lui montre d'abord le nouveau (sauf s'il devient gratuit).
  if (b.shipping_price != null && shipping.shipping_price > 0 && Number(b.shipping_price) !== shipping.shipping_price) {
    throw new HttpError(409, 'Le prix de la livraison a changé. Vérifiez le total puis confirmez.', { code: 'SHIPPING_CHANGED' });
  }

  // Les comptes plus haut ne voient pas des commandes envoyées au même instant ; ce compteur, si.
  if (!admin) await rateLimit(`phone:${phone}`, 8, HOUR);
  const moves = await reserveStock(items);
  let order = null;
  try {
    const { data, error } = await supabase.from('orders').insert({
      ...customer, total: productsTotal(items) + shipping.shipping_price, payment_method: 'cod', status: 'pending', items,
    }).select().single();
    if (error) throw error;
    order = data;
    const { error: serr } = await supabase.from('order_shipping').insert({ order_id: order.id, ...shipping });
    if (serr) throw serr;
  } catch (err) {
    // Jamais de commande incomplète ni de stock bloqué.
    if (order) await supabase.from('orders').delete().eq('id', order.id);
    await releaseStock(items);
    throw err;
  }

  // Non bloquant : la commande est déjà enregistrée.
  const [{ error: cerr }] = await Promise.all([
    // Une commande du site ne renomme pas une cliente déjà connue.
    supabase.from('customers').upsert({ phone, name: customer.customer_name }, { onConflict: 'phone', ignoreDuplicates: !admin }),
    admin ? null : notifyOrder(order, shipping, req.headers.host),
  ]);
  if (cerr) console.error('customers upsert', cerr);
  await logStock(moves, 'sale');
  if (admin) await logEvent(admin, 'order.create', { order_id: order.id, target: customer.customer_name });

  return { id: order.id, phone, total: order.total, status: order.status, created_at: order.created_at };
}

const realTracking = (orderId, rows) => rows.find(t => !isFakeTracking(orderId, t.tracking_number));

// Corriger une commande après l'appel au client : coordonnées, livraison, tailles, quantités.
async function editOrder(admin, b) {
  const order = await getOrder(b.id);
  if (b.rev != null && order.rev !== undefined && Number(b.rev) !== order.rev) throw new HttpError(409, CHANGED, { code: 'ORDER_CHANGED' });
  const [track, oldShip] = await Promise.all([
    supabase.from('order_tracking').select('*').eq('order_id', order.id),
    supabase.from('order_shipping').select('*').eq('order_id', order.id).maybeSingle(),
  ]);
  for (const r of [track, oldShip]) if (r.error) throw r.error;
  if (!MERGEABLE.includes(order.status) || realTracking(order.id, track.data)) {
    throw new HttpError(409, 'Cette commande est déjà expédiée : elle ne peut plus être modifiée.', { code: 'ORDER_LOCKED' });
  }
  const { customer, shipping } = await readDelivery(b);
  // Même destination : le prix de livraison annoncé au client ne bouge pas.
  const s = oldShip.data;
  if (s && s.wilaya_id === shipping.wilaya_id && s.delivery_type === shipping.delivery_type) shipping.shipping_price = Number(s.shipping_price);
  const items = await buildTrustedItems(b.items, { kept: order.items || [], checkPrice: false });

  // Seules les différences touchent au stock.
  const line = it => `${it.variantId}|${it.size}`;
  const count = list => list.reduce((m, it) => m.set(line(it), (m.get(line(it)) || 0) + Number(it.qty)), new Map());
  const before = count(order.items || []), after = count(items);
  const diff = (list, a, z) => [...new Map(list.map(it => [line(it), it])).values()]
    .map(it => ({ ...it, qty: (a.get(line(it)) || 0) - (z.get(line(it)) || 0) })).filter(it => it.qty > 0);
  const added = diff(items, after, before), removed = diff(order.items || [], before, after);

  const moves = await reserveStock(added);
  const total = productsTotal(items) + shipping.shipping_price;
  let saved = null;
  try {
    const { data, error } = await sameRev(supabase.from('orders').update({ ...customer, items, total, ...nextRev(order) })
      .eq('id', order.id).eq('status', order.status), order).select();
    if (error) throw error;
    if (!data.length) throw new HttpError(409, CHANGED, { code: 'ORDER_CHANGED' });
    saved = data[0];
    const { error: serr } = s
      ? await supabase.from('order_shipping').update(shipping).eq('order_id', order.id)
      : await supabase.from('order_shipping').insert({ order_id: order.id, ...shipping });
    if (serr) throw serr;
  } catch (err) {
    if (saved) {
      const { customer_name, phone, city, commune_id, address } = order;
      await supabase.from('orders').update({ customer_name, phone, city, commune_id, address, items: order.items, total: order.total }).eq('id', order.id);
    }
    await releaseStock(added);
    throw err;
  }
  moves.push(...await releaseStock(removed));
  await logStock(moves, 'edit');
  const { error: cerr } = await supabase.from('customers').upsert({ phone: customer.phone, name: customer.customer_name }, { onConflict: 'phone' });
  if (cerr) console.error('customers upsert', cerr);
  await logEvent(admin, 'order.edit', { order_id: order.id, target: customer.customer_name, detail: { from: Number(order.total), to: total } });
  return (await withDetails([saved]))[0];
}

// Appels et notes internes : visibles seulement dans l'administration.
async function addEvent(admin, b) {
  const order = await getOrder(b.order_id);
  let detail;
  if (b.action === 'call') {
    if (!CALL_RESULTS.includes(b.result)) throw new HttpError(400, 'Résultat d’appel invalide.');
    detail = { result: b.result };
  } else {
    detail = { text: text(b.text, 500) };
    if (!detail.text) throw new HttpError(400, 'La note est vide.');
  }
  const saved = await logEvent(admin, b.action === 'call' ? 'order.call' : 'order.note', { order_id: order.id, target: order.customer_name, detail });
  if (!saved) throw new HttpError(500, 'Note non enregistrée. Réessayez.');
  return (await withDetails([order]))[0];
}

async function orderEvents(id) {
  const { data, error } = await supabase.from('admin_events').select('*').eq('order_id', Number(id)).order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  return data;
}

async function updateWilaya(admin, b) {
  const home = Number(b.home), desk = Number(b.desk);
  if (![home, desk].every(v => Number.isInteger(v) && v >= 0 && v <= 10000)) throw new HttpError(400, 'Prix de livraison invalide.');
  const { data: old, error } = await supabase.from('wilayas').select('*').eq('id', Number(b.id)).maybeSingle();
  if (error) throw error;
  if (!old) throw new HttpError(404, 'Wilaya invalide.');
  const { data, error: uerr } = await supabase.from('wilayas').update({ home_shipping_price: home, desk_shipping_price: desk }).eq('id', old.id).select().single();
  if (uerr) throw uerr;
  await logEvent(admin, 'shipping.price', { target: old.name, detail: { home: [Number(old.home_shipping_price), home], desk: [Number(old.desk_shipping_price), desk] } });
  return data;
}

// Suivi public : il faut le numéro de commande ET le téléphone. Ni nom ni adresse en réponse.
async function trackOrder(req) {
  await rateLimit(`track:${clientIp(req)}`, 120, 600);
  const id = Number(req.body?.id);
  const phone = normalizePhone(req.body?.phone);
  if (!Number.isInteger(id) || id < 1 || !phone) throw new HttpError(400, 'Indiquez le numéro de commande et le téléphone utilisé.');

  const { data: order, error } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  // Les anciennes commandes ont pu être enregistrées avec des espaces ou +213.
  if (!order || normalizePhone(order.phone) !== phone) throw new HttpError(404, 'Aucune commande ne correspond à ces informations.');

  const [o] = await withDetails([order]);
  let reviewed = [];
  if (o.status === 'delivered') {
    const r = await supabase.from('reviews').select('product_id').eq('order_id', o.id);
    if (r.error) console.error('reviews', r.error);
    else reviewed = r.data.map(x => x.product_id);
  }
  return {
    reviewed,
    id: o.id, status: o.status, created_at: o.created_at, total: Number(o.total), city: o.city,
    items: (o.items || []).map(({ productId, name, colorName, size, qty, price, image }) => ({ productId, name, colorName, size, qty, price, image })),
    delivery_type: o.shipping?.delivery_type || null,
    shipping_price: Number(o.shipping?.shipping_price || 0),
    tracking_number: o.tracking_is_fake ? null : o.tracking_number,
  };
}

async function mergeOrders(admin, { primary_id, secondary_ids }) {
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
  const { data: rows, error: uerr } = await sameRev(supabase.from('orders')
    .update({ items, total: productsTotal(items) + Number(ship?.shipping_price || 0), ...nextRev(primary) }).eq('id', primary.id).eq('status', primary.status), primary).select();
  if (uerr || !rows.length) { await undo(); throw uerr || new HttpError(409, CHANGED, { code: 'ORDER_CHANGED' }); }
  const updated = rows[0];

  const { error: merr } = await supabase.from('order_merges')
    .insert(ids.map(sid => ({ primary_order_id: primary.id, merged_order_id: sid })));
  if (merr) console.error('order_merges', merr); // historique seulement, la fusion est faite
  await logEvent(admin, 'order.merge', { order_id: primary.id, target: primary.customer_name, detail: { merged: ids } });
  return { primary: { ...updated, shipping: ship || null }, merged_count: ids.length };
}

async function shipOrder(admin, { order_id, hub_id }) {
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
  await logEvent(admin, 'order.ship', { order_id: order.id, target: order.customer_name, detail: { tracking: result.tracking_number } });
  return result;
}

async function orderLabel({ order_id }) {
  const { data, error } = await supabase.from('order_tracking').select('*').eq('order_id', Number(order_id));
  if (error) throw error;
  const t = data.find(x => !isFakeTracking(x.order_id, x.tracking_number));
  if (!t) throw new HttpError(404, 'Aucun colis pour cette commande.');
  return getZrLabel(t.tracking_number);
}

async function readPlaces() {
  const { data: wilayas, error } = await supabase.from('wilayas').select('*').order('id', { ascending: true });
  if (error) throw error;
  const communes = await fetchAll(() => supabase.from('communes').select('id,name,name_ar,wilaya_id').order('id', { ascending: true }));
  return [openOnly(wilayas), communes];
}

const checkCarrier = async () => checkZr(...await readPlaces());

const MAX_REMOVED = 60; // au-delà, la réponse de ZR est sans doute incomplète

// Même liste de communes que ZR Express. L'administrateur a vu les nombres : s'ils ont changé, il revoit d'abord la liste.
async function syncCommunes(admin, b) {
  const plan = await planCommunes(...await readPlaces());
  const counts = Object.fromEntries(Object.entries(plan).map(([k, v]) => [k, v.length]));
  if (Object.entries(counts).some(([k, n]) => Number(b[k]) !== n)) throw new HttpError(409, 'La liste ZR Express vient de changer. Relancez la comparaison.', { code: 'ZR_CHANGED' });
  if (counts.remove > MAX_REMOVED) throw new HttpError(409, 'Trop de communes à retirer : la liste ZR Express semble incomplète.', { code: 'ZR_PARTIAL' });

  // D'abord les ajouts : en cas d'échec, aucune commune n'a disparu.
  if (counts.add) {
    const { error } = await supabase.from('communes').insert(plan.add.map(({ name, wilaya_id }) => ({ name, wilaya_id })));
    if (error) throw error;
  }
  for (const c of plan.rename) {
    const { error } = await supabase.from('communes').update({ name: c.to }).eq('id', c.id);
    if (error) throw error;
  }
  let kept = [];
  if (counts.remove) {
    const ids = plan.remove.map(c => c.id);
    const { data: used, error } = await supabase.from('orders').select('commune_id').in('commune_id', ids);
    if (error) throw error;
    const busy = new Set(used.map(o => o.commune_id)); // une ancienne commande garde sa commune
    kept = plan.remove.filter(c => busy.has(c.id)).map(c => c.name);
    const { error: derr } = await supabase.from('communes').delete().in('id', ids.filter(id => !busy.has(id)));
    if (derr) throw derr;
  }
  await logEvent(admin, 'communes.sync', { target: 'ZR Express', detail: {
    add: plan.add.map(c => [c.wilaya_id, c.name]), rename: plan.rename.map(c => [c.id, c.name, c.to]),
    remove: plan.remove.map(c => [c.id, c.wilaya_id, c.name, c.name_ar || null]), kept,
  } });
  return { ...counts, remove: counts.remove - kept.length, kept };
}

async function updateStatus(admin, { id, status }) {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Statut invalide');
  const order = await getOrder(id);
  if (order.status === status) return order;
  if (order.status === 'merged') throw new HttpError(409, 'Cette commande a été fusionnée : modifiez la commande principale.');

  const wasReleased = RELEASED.includes(order.status);
  const willRelease = RELEASED.includes(status);
  // Le stock ne bouge qu'en changeant de camp : annulée → retournée ne le rend pas deux fois.
  let moves = wasReleased && !willRelease ? await reserveStock(order.items) : [];

  const { data, error } = await sameRev(supabase.from('orders').update({ status })
    .eq('id', order.id).eq('status', order.status), order).select();
  if (error || !data.length) {
    if (wasReleased && !willRelease) await releaseStock(order.items);
    throw error || new HttpError(409, CHANGED, { code: 'ORDER_CHANGED' });
  }
  if (!wasReleased && willRelease) moves = await releaseStock(order.items);
  await logStock(moves, willRelease ? (status === 'returned' ? 'return' : 'cancel') : 'sale');
  await logEvent(admin, 'order.status', { order_id: order.id, target: order.customer_name, detail: { from: order.status, to: status } });
  return data[0];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const type = req.query.type || 'order';

  try {
    if (req.method === 'GET') {
      if (type === 'wilayas') {
        const { data, error } = await supabase.from('wilayas').select('*').order('id', { ascending: true });
        if (error) throw error;
        // L'administration lit la base ; la boutique, une copie d'une minute.
        if (!req.headers.authorization && !req.query.fresh) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10');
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
      if (type === 'events') {
        await requireAdmin(req);
        return res.status(200).json(await orderEvents(req.query.order_id));
      }
    }

    if (req.method === 'POST') {
      if (type === 'order') return res.status(201).json(await createOrder(req));
      if (type === 'track') return res.status(200).json(await trackOrder(req));
      const admin = await requireAdmin(req);
      if (type === 'manual') return res.status(201).json(await createOrder(req, admin));
      if (type === 'event') return res.status(200).json(await addEvent(admin, req.body || {}));
      if (type === 'merge') return res.status(200).json(await mergeOrders(admin, req.body || {}));
      if (type === 'shipping') return res.status(200).json(await shipOrder(admin, req.body || {}));
      if (type === 'label') return res.status(200).json(await orderLabel(req.body || {}));
      if (type === 'carrier-check') return res.status(200).json(await checkCarrier());
      if (type === 'communes-sync') return res.status(200).json(await syncCommunes(admin, req.body || {}));
    }

    if (req.method === 'PUT') {
      const admin = await requireAdmin(req);
      if (type === 'order') return res.status(200).json(await updateStatus(admin, req.body || {}));
      if (type === 'edit') return res.status(200).json(await editOrder(admin, req.body || {}));
      if (type === 'wilaya') return res.status(200).json(await updateWilaya(admin, req.body || {}));
    }

    return res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, `orders:${type}`);
  }
}
