import supabase from './_utils/db-client.js';
import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { fetchAll, logEvent } from './_utils/events.js';
import { normalizePhone } from './_utils/phone.js';

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const keyOf = phone => normalizePhone(phone) || String(phone || '').trim();

// Chaque cliente avec le résumé de ses commandes, regroupées par numéro de téléphone.
async function listCustomers() {
  const [customers, orders] = await Promise.all([
    fetchAll(() => supabase.from('customers').select('*').order('id', { ascending: true })),
    fetchAll(() => supabase.from('orders').select('id,customer_name,phone,city,status,total,created_at').neq('status', 'merged').order('id', { ascending: true })),
  ]);
  const byPhone = new Map();
  const entry = phone => {
    const k = keyOf(phone);
    if (!byPhone.has(k)) byPhone.set(k, { phone: k, name: null, is_blacklisted: false, notes: null, created_at: null, city: null, last_order: null, spent: 0, orders: [] });
    return byPhone.get(k);
  };
  for (const c of customers) {
    const e = entry(c.phone);
    Object.assign(e, { name: c.name || e.name, notes: c.notes || e.notes, created_at: e.created_at || c.created_at, is_blacklisted: e.is_blacklisted || !!c.is_blacklisted });
  }
  for (const o of orders) {
    const e = entry(o.phone);
    e.name ||= o.customer_name;
    e.created_at ||= o.created_at;
    e.city = o.city;
    e.last_order = o.created_at;
    if (o.status === 'delivered') e.spent += Number(o.total);
    e.orders.push({ id: o.id, status: o.status, total: Number(o.total), created_at: o.created_at });
  }
  return [...byPhone.values()].sort((a, b) => ((a.last_order || a.created_at || '') < (b.last_order || b.created_at || '') ? 1 : -1));
}

async function updateCustomer(admin, b) {
  const phone = keyOf(b.phone);
  if (!phone) throw new HttpError(400, 'Numéro de téléphone requis.');
  const values = {};
  if (b.is_blacklisted !== undefined) values.is_blacklisted = !!b.is_blacklisted;
  if (b.notes !== undefined) values.notes = text(b.notes, 1000) || null;
  if (b.name !== undefined && text(b.name, 100)) values.name = text(b.name, 100);

  // D'anciens numéros sont enregistrés avec des espaces ou +213.
  const all = await fetchAll(() => supabase.from('customers').select('id,phone').order('id', { ascending: true }));
  const ids = all.filter(c => keyOf(c.phone) === phone).map(c => c.id);
  const { data, error } = ids.length
    ? await supabase.from('customers').update(values).in('id', ids).select()
    : await supabase.from('customers').insert({ phone, ...values }).select();
  if (error) throw error;
  if (values.is_blacklisted !== undefined) await logEvent(admin, values.is_blacklisted ? 'customer.block' : 'customer.unblock', { target: `${data[0].name || ''} ${phone}`.trim() });
  return data[0];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const type = req.query.type || 'customer';
  try {
    const admin = await requireAdmin(req);
    if (type === 'verify') return res.status(200).json({ success: true, user: { id: admin.id, email: admin.email } });
    if (type === 'customer' && req.method === 'GET') return res.status(200).json(await listCustomers());
    if (type === 'customer' && req.method === 'PUT') return res.status(200).json(await updateCustomer(admin, req.body || {}));
    return res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, `users:${type}`);
  }
}
