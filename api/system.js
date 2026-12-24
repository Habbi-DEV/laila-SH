import supabase from './_utils/db-client.js';
import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { fetchAll, logEvent } from './_utils/events.js';
import { productsTotal } from './_utils/pricing.js';
import { findChat, sendTest, telegramStatus, testChat } from './_utils/telegram.js';

const TZ = 'Africa/Algiers';
const DAY = 86_400_000;
const PERIODS = [7, 30, 90];
const LOW_STOCK = 5;
const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const LOST = ['returned', 'cancelled'];
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : null);

// Ventes = articles seulement : la livraison revient au transporteur.
function summarize(orders) {
  const is = s => orders.filter(o => o.status === s);
  const kept = orders.filter(o => !LOST.includes(o.status));
  const sum = list => list.reduce((t, o) => t + productsTotal(o.items), 0);
  const delivered = is('delivered').length, returned = is('returned').length, cancelled = is('cancelled').length, pending = is('pending').length;
  const sales = sum(kept);
  return {
    orders: orders.length, sales, collected: sum(is('delivered')), delivered, returned, cancelled,
    basket: kept.length ? Math.round(sales / kept.length) : 0,
    // Parmi les commandes déjà traitées / déjà arrivées : celles en cours ne comptent pas.
    confirm_rate: percent(orders.length - pending - cancelled, orders.length - pending),
    delivery_rate: percent(delivered, delivered + returned),
  };
}

async function shippingOf(ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('order_shipping').select('order_id,wilaya_id,wilaya_name').in('order_id', ids.slice(i, i + 200));
    if (error) throw error;
    rows.push(...data);
  }
  return rows;
}

async function stats(days) {
  const now = Date.now();
  const midnight = new Date(`${dayKey(new Date(now))}T00:00:00+01:00`).getTime(); // l'Algérie reste à UTC+1
  const start = midnight - (days - 1) * DAY;
  const read = async q => { const { data, error } = await q; if (error) throw error; return data; };
  const columns = 'id,customer_name,city,items,total,status,created_at';
  const [recent, open, products, variants] = await Promise.all([
    fetchAll(() => supabase.from('orders').select(columns).neq('status', 'merged').gte('created_at', new Date(start - days * DAY).toISOString()).order('id', { ascending: false })),
    fetchAll(() => supabase.from('orders').select('id,status,created_at').in('status', ['pending', 'confirmed', 'shipped']).order('id', { ascending: true })),
    read(supabase.from('products').select('id,name,status')),
    read(supabase.from('product_variants').select('product_id,images,sizes,is_default')),
  ]);
  const time = o => new Date(o.created_at).getTime();
  const current = recent.filter(o => time(o) >= start);
  const kept = current.filter(o => !LOST.includes(o.status));

  // Une barre par jour, ou par semaine sur 90 jours.
  const step = days > 31 ? 7 : 1;
  const series = [];
  for (let from = start; from <= midnight; from += step * DAY) {
    const slice = kept.filter(o => time(o) >= from && time(o) < from + step * DAY);
    series.push({ from: dayKey(new Date(from)), to: dayKey(new Date(Math.min(from + (step - 1) * DAY, midnight))), sales: slice.reduce((t, o) => t + productsTotal(o.items), 0), orders: slice.length });
  }

  const sold = new Map();
  for (const it of kept.flatMap(o => o.items || [])) {
    const k = it.productId ?? it.name;
    const cur = sold.get(k) || { name: it.name, image: it.image || null, qty: 0, sales: 0 };
    cur.qty += Number(it.qty || 0);
    cur.sales += Number(it.qty || 0) * Number(it.price || 0);
    sold.set(k, cur);
  }
  const wilayas = new Map();
  for (const s of await shippingOf(kept.map(o => o.id))) {
    const cur = wilayas.get(s.wilaya_id) || { id: s.wilaya_id, name: s.wilaya_name, orders: 0 };
    cur.orders += 1;
    wilayas.set(s.wilaya_id, cur);
  }

  const stock = products.filter(p => p.status === 'active').map(p => {
    const own = variants.filter(v => v.product_id === p.id);
    return {
      id: p.id, name: p.name, image: (own.find(v => v.is_default) || own[0])?.images?.[0] || null,
      stock: own.reduce((t, v) => t + (v.sizes || []).reduce((q, s) => q + Number(s.stock || 0), 0), 0),
    };
  }).sort((a, b) => a.stock - b.stock);
  const count = s => open.filter(o => o.status === s).length;
  const older = (s, d) => open.filter(o => o.status === s && now - time(o) > d * DAY).length;

  return {
    days, products: products.length,
    period: summarize(current), previous: summarize(recent.filter(o => time(o) < start)),
    open: { pending: count('pending'), confirmed: count('confirmed'), shipped: count('shipped') },
    todo: { late_pending: older('pending', 1), stuck_shipped: older('shipped', 10), out_of_stock: stock.filter(p => p.stock === 0).length },
    series,
    top_products: [...sold.values()].sort((a, b) => b.qty - a.qty).slice(0, 5),
    top_wilayas: [...wilayas.values()].sort((a, b) => b.orders - a.orders).slice(0, 6),
    low_stock: stock.filter(p => p.stock <= LOW_STOCK).slice(0, 6),
    recent_orders: recent.slice(0, 6).map(({ items, ...o }) => ({ ...o, pieces: (items || []).reduce((t, i) => t + Number(i.qty || 0), 0) })),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const type = req.query.type || 'stats';
  try {
    const admin = await requireAdmin(req);
    if (req.method === 'GET' && type === 'stats') {
      return res.status(200).json(await stats(PERIODS.includes(Number(req.query.days)) ? Number(req.query.days) : 7));
    }
    if (req.method === 'GET' && type === 'pending') {
      const { count, error } = await supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending');
      if (error) throw error;
      return res.status(200).json({ pending: count || 0 });
    }
    if (req.method === 'GET' && type === 'events') {
      const { data, error } = await supabase.from('admin_events').select('*').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (type === 'telegram' && req.method === 'GET') return res.status(200).json(await telegramStatus(admin));
    if (type === 'telegram' && req.method === 'POST') {
      const action = String(req.body?.action || '');
      if (action === 'test') await testChat();
      else if (action === 'off') {
        if (!await logEvent(admin, 'telegram.off')) throw new Error('telegram.off non enregistré');
      } else if (action === 'link') {
        const lang = req.body.lang === 'fr' ? 'fr' : 'ar';
        const chat = await findChat(admin);
        if (!await logEvent(admin, 'telegram.link', { target: chat.name, detail: { ...chat, lang } })) throw new Error('telegram.link non enregistré');
        await sendTest(chat, lang);
      } else throw new HttpError(400, 'Action inconnue');
      return res.status(200).json({ ok: true });
    }
    // Connexion et réglages de sécurité, faits directement auprès de Supabase Auth.
    if (req.method === 'POST' && type === 'security') {
      const action = String(req.body?.action || '');
      if (!['login', 'password', 'mfa_on', 'mfa_off'].includes(action)) throw new HttpError(400, 'Action inconnue');
      await logEvent(admin, `security.${action}`, { detail: { device: String(req.headers['user-agent'] || '').slice(0, 200) } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, `system:${type}`);
  }
}
