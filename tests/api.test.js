import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const orders = (await import('../api/orders.js')).default;
const products = (await import('../api/products.js')).default;
const system = (await import('../api/system.js')).default;
const users = (await import('../api/users.js')).default;
const { isAdminUser } = await import('../api/_utils/verify-admin.js');
const { normalizePhone } = await import('../api/_utils/phone.js');

const ADMIN = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
let ip = 0;
async function call(handler, method, query, body, auth = true) {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, query, body, headers: { 'x-real-ip': `ip${++ip}`, ...(auth && state.user ? { authorization: 'Bearer t' } : {}) } }, res);
  return res;
}
const line = (o = {}) => ({ productId: 1, variantId: 11, size: '38', qty: 1, price: 4500, ...o });
const place = (o = {}) => call(orders, 'POST', { type: 'order' }, {
  customer_name: 'Test Client', phone: '0550123456', address: 'Rue 1', wilaya_id: 16, commune_id: 1, delivery_type: 'home', items: [line()], ...o,
}, false);
const setStatus = (id, status) => call(orders, 'PUT', { type: 'order' }, { id, status });
const stock = (v = 11) => db.product_variants.find(x => x.id === v).sizes[0].stock;

beforeEach(() => {
  seed();
  process.env.ADMIN_EMAILS = 'boss@shop.dz';
  for (const k of ['SHIPPING_API_KEY', 'SHIPPING_API_TOKEN', 'YALIDINE_FROM_WILAYA']) delete process.env[k];
  mock.method(console, 'error', () => {});
  mock.method(console, 'warn', () => {});
});

test('admin : liste ou rôle serveur seulement', () => {
  assert.equal(isAdminUser(ADMIN), true);
  assert.equal(isAdminUser({ ...ADMIN, email: 'intrus@x.com' }), false);
  assert.equal(isAdminUser({ ...ADMIN, email_confirmed_at: null }), false);
  assert.equal(isAdminUser(ADMIN, ''), false);
  assert.equal(isAdminUser({ email: 'z@z', user_metadata: { role: 'admin' } }), false);
  assert.equal(isAdminUser({ email: 'z@z', app_metadata: { role: 'admin' } }), true);
});

test('un compte inscrit mais non admin est refusé partout', async () => {
  state.user = { ...ADMIN, email: 'intrus@x.com' };
  for (const [h, m, q] of [[orders, 'GET', { type: 'order' }], [orders, 'PUT', { type: 'order' }], [orders, 'POST', { type: 'merge' }], [orders, 'POST', { type: 'shipping' }],
    [products, 'DELETE', { type: 'product', id: 1 }], [products, 'GET', { type: 'inventory' }], [system, 'GET', {}], [users, 'GET', { type: 'customer' }]]) {
    assert.equal((await call(h, m, q, {})).code, 403);
  }
  assert.equal(db.products.length, 3);
});

test('téléphone', () => {
  for (const p of ['0550123456', '+213 550 12 34 56', '00213550123456', '05.50.12.34.56', '+2130550123456']) assert.equal(normalizePhone(p), '0550123456', p);
  for (const p of ['12345678', '0250123456', '055012345', '', null]) assert.equal(normalizePhone(p), null);
});

test('commande : total calculé par le serveur, stock déduit', async () => {
  const r = await place({ items: [line({ qty: 2 })], phone: '+213 550 12 34 56' });
  assert.equal(r.code, 201);
  assert.equal(r.body.total, 9600);
  assert.equal(db.orders[0].phone, '0550123456');
  assert.equal(stock(), 3);
});

test('prix falsifié : refusé, aucun effet', async () => {
  const r = await place({ items: [line({ price: 1 })] });
  assert.equal(r.code, 409);
  assert.equal(r.body.code, 'PRICE_CHANGED');
  assert.deepEqual(r.body.prices, { '1-11-38': 4500 });
  assert.equal(db.orders.length, 0);
  assert.equal(stock(), 5);
});

test('quantités et articles invalides', async () => {
  for (const o of [{ qty: -1 }, { qty: 0 }, { qty: 1.5 }, { qty: 11 }]) assert.equal((await place({ items: [line(o)] })).code, 400);
  assert.equal((await place({ items: [line({ qty: 6 })] })).code, 409);
  assert.equal((await place({ items: [line({ qty: 3 }), line({ qty: 3 })] })).code, 409);
  assert.equal((await place({ items: [line({ size: '39' })] })).code, 409);
  assert.equal((await place({ items: [line({ size: '99' })] })).code, 409);
  assert.equal((await place({ items: [line({ productId: 2, variantId: 12, size: 'Unique', price: 100 })] })).code, 409);
  assert.equal((await place({ items: [line({ variantId: 13, size: 'Unique' })] })).code, 409);
  assert.equal(stock(), 5);
});

test('second article épuisé : le premier est remis en stock', async () => {
  const r = await place({ items: [line({ qty: 2 }), line({ productId: 3, variantId: 13, size: 'Unique', price: 3000, qty: 3 })] });
  assert.equal(r.code, 409);
  assert.equal(stock(), 5);
  assert.equal(stock(13), 2);
});

test('commandes simultanées : jamais de survente', async () => {
  const buy = i => place({ phone: `055000000${i}`, items: [line({ productId: 3, variantId: 13, size: 'Unique', price: 3000 })] });
  const codes = (await Promise.all([1, 2, 3, 4].map(buy))).map(r => r.code);
  assert.equal(codes.filter(c => c === 201).length, 2);
  assert.equal(stock(13), 0);
});

test('échec en base : ni commande ni stock perdus, erreur non détaillée', async () => {
  state.failInsert = 'order_shipping';
  const r = await place();
  assert.equal(r.code, 500);
  assert.ok(!r.body.error.includes('boom'));
  assert.equal(db.orders.length, 0);
  assert.equal(stock(), 5);
});

test('adresse facultative en stopdesk, commune vérifiée', async () => {
  assert.equal((await place({ address: '' })).code, 400);
  assert.equal((await place({ commune_id: 2 })).code, 400);
  const r = await place({ address: '', delivery_type: 'desk' });
  assert.equal(r.body.total, 5000);
});

test('liste noire et rafales de commandes', async () => {
  db.customers.push({ id: 1, phone: '+213 550 99 99 99', is_blacklisted: true });
  assert.equal((await place({ phone: '0550999999' })).code, 403);
  for (let i = 0; i < 3; i++) assert.equal((await place()).code, 201);
  assert.equal((await place()).code, 429);
});

test('suivi public : téléphone obligatoire, pas de données personnelles', async () => {
  const { body } = await place();
  assert.equal((await call(orders, 'POST', { type: 'track' }, { id: body.id, phone: '0660000000' })).code, 404);
  const ok = await call(orders, 'POST', { type: 'track' }, { id: body.id, phone: '0550 12 34 56' });
  assert.equal(ok.code, 200);
  for (const k of ['customer_name', 'address', 'phone', 'is_blacklisted']) assert.ok(!(k in ok.body), k);
});

test('annulée puis retournée : stock rendu une seule fois', async () => {
  const { body } = await place({ items: [line({ qty: 2 })] });
  state.user = ADMIN;
  await setStatus(body.id, 'cancelled'); assert.equal(stock(), 5);
  await setStatus(body.id, 'returned'); assert.equal(stock(), 5);
  await setStatus(body.id, 'returned'); assert.equal(stock(), 5);
  await setStatus(body.id, 'confirmed'); assert.equal(stock(), 3);
  assert.equal((await setStatus(body.id, 'nimporte')).code, 400);
});

test('double clic sur annuler : stock rendu une seule fois', async () => {
  const { body } = await place({ items: [line({ qty: 2 })] });
  state.user = ADMIN;
  await Promise.all([setStatus(body.id, 'cancelled'), setStatus(body.id, 'cancelled')]);
  assert.equal(stock(), 5);
});

test('fusion : une fois, même téléphone', async () => {
  const a = (await place()).body, b = (await place()).body, c = (await place({ phone: '0660000000' })).body;
  state.user = ADMIN;
  const merge = s => call(orders, 'POST', { type: 'merge' }, { primary_id: a.id, secondary_ids: [s] });
  assert.equal((await merge(c.id)).code, 409);
  const r = await merge(b.id);
  assert.equal(r.body.primary.total, 9600);
  assert.equal((await merge(b.id)).code, 409);
  assert.equal((await setStatus(b.id, 'cancelled')).code, 409);
});

test('expédition : jamais de faux numéro', async () => {
  const { body } = await place({ delivery_type: 'desk' });
  state.user = ADMIN;
  const ship = () => call(orders, 'POST', { type: 'shipping' }, { order_id: body.id });
  assert.equal((await ship()).code, 503);
  Object.assign(process.env, { SHIPPING_API_KEY: 'k', SHIPPING_API_TOKEN: 't', YALIDINE_FROM_WILAYA: 'Alger' });
  const f = mock.method(globalThis, 'fetch', async () => new Response('{"error":{"message":"non"}}', { status: 422 }));
  assert.equal((await ship()).code, 502);
  assert.equal(db.orders[0].status, 'pending');
  assert.equal(db.order_tracking.length, 0);

  db.order_tracking.push({ id: 1, order_id: body.id, tracking_number: `YLND${body.id}123456` });
  assert.equal((await call(orders, 'GET', { type: 'order' })).body[0].tracking_is_fake, true);
  let sent;
  f.mock.mockImplementation(async (url, o) => {
    if (url.includes('/centers/')) return Response.json({ data: [{ center_id: 7, commune_name: 'Bab ezzouar' }] });
    [sent] = JSON.parse(o.body);
    return Response.json({ [body.id]: { success: true, tracking: 'yal-ABC', label: 'https://l' } });
  });
  assert.equal((await ship()).code, 200);
  assert.equal(sent.stopdesk_id, 7);
  assert.equal(sent.price, 5000);
  const [o] = (await call(orders, 'GET', { type: 'order' })).body;
  assert.equal(o.tracking_number, 'yal-ABC');
  assert.equal(o.status, 'shipped');
  assert.equal((await ship()).code, 409);
  f.mock.restore();
});

test('catalogue : brouillons cachés au public', async () => {
  assert.equal((await call(products, 'GET', { type: 'product' })).body.length, 2);
  assert.equal((await call(products, 'GET', { type: 'product', id: '2' })).code, 404);
  assert.equal((await call(products, 'GET', { type: 'variant', product_id: '2' })).code, 404);
  assert.equal((await call(products, 'GET', { type: 'product', cat: 'inconnue' })).body.length, 0);
  state.user = ADMIN;
  assert.equal((await call(products, 'GET', { type: 'product' })).body.length, 3);
});

test('modifier les couleurs garde les identifiants, un échec ne supprime rien', async () => {
  state.user = ADMIN;
  const v = db.product_variants[0];
  const put = variants => call(products, 'PUT', { type: 'variant' }, { product_id: 1, variants });
  state.failInsert = 'product_variants';
  assert.equal((await put([{ color_name: 'Rouge', sizes: [] }])).code, 500);
  assert.ok(db.product_variants.some(x => x.id === 11));
  state.failInsert = null;
  await put([{ ...v, color_name: 'Noir mat' }, { color_name: 'Rouge', color_hex: '#f00', images: [], sizes: [] }]);
  assert.deepEqual(db.product_variants.filter(x => x.product_id === 1).map(x => x.color_name), ['Noir mat', 'Rouge']);
  assert.equal(db.product_variants.find(x => x.color_name === 'Noir mat').id, 11);
});

test('chiffre d’affaires : commandes livrées seulement', async () => {
  const a = (await place()).body, b = (await place()).body;
  state.user = ADMIN;
  await setStatus(a.id, 'delivered'); await setStatus(b.id, 'cancelled');
  const { body } = await call(system, 'GET', { type: 'stats' });
  assert.equal(body.revenue, 5100);
  assert.equal(body.weekly_sales.at(-1).count, 1);
});
