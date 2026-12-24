import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const orders = (await import('../api/orders.js')).default;
const products = (await import('../api/products.js')).default;
const system = (await import('../api/system.js')).default;
const shop = (await import('../api/shop.js')).default;
const users = (await import('../api/users.js')).default;

const ADMIN = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
const jwt = aal => `h.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.s`;
let ip = 0;
async function call(handler, method, query, body, token = 't') {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, query, body, headers: { 'x-real-ip': `ip${++ip}`, ...(token ? { authorization: `Bearer ${token}` } : {}) } }, res);
  return res;
}
const line = (o = {}) => ({ productId: 1, variantId: 11, size: '38', qty: 1, price: 4500, ...o });
const client = { customer_name: 'Test Client', phone: '0550123456', address: 'Rue 1', wilaya_id: 16, commune_id: 1, delivery_type: 'home' };
const place = async (o = {}) => call(orders, 'POST', { type: 'order' }, { ...client, items: [line()], ...o }, null);
const edit = (id, o = {}) => call(orders, 'PUT', { type: 'edit' }, { id, ...client, items: [line()], ...o });
const stock = (size = '38', v = 11) => db.product_variants.find(x => x.id === v).sizes.find(s => s.size === size).stock;

beforeEach(() => {
  seed();
  db.product_variants[0].sizes[1].stock = 3; // taille 39
  state.user = ADMIN;
  process.env.ADMIN_EMAILS = 'boss@shop.dz';
  mock.method(console, 'error', () => {});
  mock.method(console, 'warn', () => {});
});

test('nouvelles fonctions : refusées sans compte administrateur, rien n’est écrit', async () => {
  const { body } = await place();
  const before = JSON.stringify(db);
  const all = [[orders, 'POST', 'manual'], [orders, 'POST', 'event'], [orders, 'PUT', 'edit'], [orders, 'PUT', 'wilaya'], [orders, 'GET', 'events'],
    [users, 'GET', 'customer'], [users, 'PUT', 'customer'], [users, 'GET', 'verify'], [system, 'GET', 'stats'], [system, 'GET', 'events'], [system, 'GET', 'pending'], [system, 'POST', 'security'], [system, 'GET', 'telegram'], [system, 'POST', 'telegram'], [shop, 'GET', 'manage'], [shop, 'PUT', 'settings'], [shop, 'PUT', 'review'], [shop, 'DELETE', 'review'],
    [products, 'GET', 'inventory'], [products, 'PUT', 'inventory'], [products, 'PUT', 'variant'], [products, 'PUT', 'product'], [products, 'POST', 'product'], [products, 'DELETE', 'product']];
  for (const user of [null, { ...ADMIN, email: 'intrus@x.com' }]) {
    state.user = user;
    for (const [h, m, type] of all) assert.equal((await call(h, m, { type, id: 1, order_id: body.id }, { id: body.id, order_id: body.id }, user ? 't' : null)).code, 403, `${m} ${type}`);
  }
  assert.equal(JSON.stringify(db), before);
});

test('deux étapes activées : le mot de passe seul est refusé partout', async () => {
  state.user = { ...ADMIN, factors: [{ status: 'verified' }] };
  for (const token of ['t', jwt('aal1'), 'a.%%%.c']) {
    for (const [h, type] of [[users, 'verify'], [orders, 'order'], [system, 'stats'], [products, 'inventory']]) {
      const r = await call(h, 'GET', { type }, null, token);
      assert.deepEqual([r.code, r.body.code], [401, 'MFA_REQUIRED'], type);
    }
    // Les brouillons restent invisibles.
    assert.equal((await call(products, 'GET', { type: 'product' }, null, token)).body.length, 2);
  }
  assert.equal((await call(users, 'GET', { type: 'verify' }, null, jwt('aal2'))).code, 200);
  state.user = { ...ADMIN, factors: [{ status: 'unverified' }] };
  assert.equal((await call(users, 'GET', { type: 'verify' }, null, jwt('aal1'))).code, 200);
});

test('réponses privées : jamais gardées par le CDN', async () => {
  for (const [h, type] of [[orders, 'order'], [system, 'stats'], [users, 'customer'], [products, 'inventory']]) {
    assert.match((await call(h, 'GET', { type })).headers['Cache-Control'], /no-store/, type);
  }
});

test('fiche produit ouverte avant une vente : le stock vendu n’est pas recréé', async () => {
  const put = sizes => call(products, 'PUT', { type: 'variant' }, { product_id: 1, variants: [{ id: 11, color_name: 'Noir', color_hex: '#000', images: [], sizes }] });
  await place({ items: [line({ qty: 2 })] }); // 5 → 3 pendant que la fiche affiche 5
  assert.equal((await put([{ size: '38', stock: 5, was: 5 }, { size: '39', stock: 3, was: 3 }])).code, 200);
  assert.equal(stock(), 3);
  await put([{ size: '38', stock: 9, was: 5 }, { size: '39', stock: 3, was: 3 }]); // +4 saisis
  assert.equal(stock(), 7);
  assert.ok(db.product_variants[0].sizes.every(s => !('was' in s)));
});

test('stock corrigé à la main : refusé s’il a bougé entre-temps', async () => {
  const set = (value, expected) => call(products, 'PUT', { type: 'inventory' }, { variant_id: 11, size: '38', stock: value, expected });
  await place();
  assert.deepEqual([(await set(10, 5)).body.code, stock()], ['STOCK_CHANGED', 4]);
  assert.deepEqual([(await set(10, 4)).code, stock()], [200, 10]);
  assert.equal((await set(-1)).code, 400);
  assert.equal((await set(1.5)).code, 400);
  assert.deepEqual(db.stock_logs.map(l => [l.change_type, l.old_stock, l.new_stock]), [['sale', 5, 4], ['manual', 4, 10]]);
});

test('produit : seuls les champs prévus sont écrits', async () => {
  const p = { id: 1, name: ' Escarpin ', price: 5000, discount: 10, status: 'active', category_id: 2 };
  assert.equal((await call(products, 'PUT', { type: 'product' }, { ...p, created_at: 'x', hack: 1 })).code, 200);
  assert.deepEqual([db.products[0].name, db.products[0].hack, db.products[0].created_at], ['Escarpin', undefined, '2026-01-02']);
  assert.equal((await call(products, 'PUT', { type: 'product' }, { ...p, name: ' ' })).code, 400);
  const color = o => call(products, 'PUT', { type: 'variant' }, { product_id: 1, variants: [{ id: 11, color_name: 'Noir', color_hex: '#000', images: [], sizes: [], ...o }] });
  for (const o of [{ images: ['javascript:alert(1)'] }, { images: ['//x.com/a'] }, { color_hex: 'red;x' }, { sizes: [{ size: '38', stock: -1 }] }]) assert.equal((await color(o)).code, 400);
});

test('modifier une commande : prix gardés, seules les différences touchent au stock', async () => {
  const { body } = await place({ items: [line({ qty: 2 })] });
  db.products[0].price = 9000; // le client garde le prix de sa commande
  const r = await edit(body.id, { phone: '0660 11 22 33', delivery_type: 'desk', items: [line({ qty: 1 }), line({ size: '39', qty: 2 })] });
  assert.equal(r.code, 200);
  assert.equal(r.body.total, 3 * 4500 + 500);
  assert.deepEqual([r.body.phone, r.body.shipping.delivery_type, r.body.rev], ['0660112233', 'desk', 1]);
  assert.deepEqual([stock(), stock('39')], [4, 1]);
  // Écran périmé : refusé.
  assert.equal((await edit(body.id, { rev: 0 })).body.code, 'ORDER_CHANGED');
});

test('modifier une commande : article ajouté au prix actuel, livraison annoncée conservée', async () => {
  const { body } = await place();
  db.wilayas[0].home_shipping_price = 900;
  const r = await edit(body.id, { items: [line(), line({ productId: 3, variantId: 13, size: 'Unique', price: 1 })] });
  assert.equal(r.body.total, 4500 + 3000 + 600);
  assert.equal(stock('Unique', 13), 1);
});

test('modification impossible : ni stock ni commande touchés', async () => {
  const { body } = await place();
  const same = () => { assert.deepEqual([stock(), stock('39'), db.orders[0].total, db.orders[0].phone], [4, 3, 5100, '0550123456']); };
  assert.equal((await edit(body.id, { items: [line({ size: '39', qty: 9 })] })).code, 409); same();
  assert.equal((await edit(body.id, { items: [] })).code, 400); same();
  assert.equal((await edit(body.id, { phone: '12' })).code, 400); same();
  db.order_shipping = []; state.failInsert = 'order_shipping';
  assert.equal((await edit(body.id, { phone: '0660112233', items: [line({ size: '39', qty: 2 })] })).code, 500); same();
  state.failInsert = null;
  db.order_tracking.push({ id: 1, order_id: body.id, tracking_number: '16-REAL-ZR' });
  assert.equal((await edit(body.id, { items: [line({ qty: 2 })] })).body.code, 'ORDER_LOCKED'); same();
});

test('deux modifications au même moment : une seule passe', async () => {
  const { body } = await place();
  const codes = (await Promise.all([1, 2].map(() => edit(body.id, { items: [line({ size: '39' })] })))).map(r => r.code);
  assert.deepEqual(codes.sort(), [200, 409]);
  assert.deepEqual([stock(), stock('39')], [5, 2]);
});

test('prix de livraison changé : le client doit d’abord voir le nouveau', async () => {
  const set = (home, desk) => call(orders, 'PUT', { type: 'wilaya' }, { id: 16, home, desk });
  assert.equal((await set(-5, 500)).code, 400);
  assert.equal((await set(700, 500)).code, 200);
  const r = await place({ shipping_price: 600 });
  assert.deepEqual([r.code, r.body.code, db.orders.length, stock()], [409, 'SHIPPING_CHANGED', 0, 5]);
  assert.equal((await place({ shipping_price: 700 })).body.total, 5200);
  assert.deepEqual(db.admin_events[0].detail.home, [600, 700]);
});

test('commande saisie par la boutique : liste noire et limite ne bloquent pas, le stock si', async () => {
  db.customers.push({ id: 1, phone: '0550123456', is_blacklisted: true });
  const manual = (o = {}) => call(orders, 'POST', { type: 'manual' }, { ...client, items: [line()], ...o });
  for (let i = 0; i < 4; i++) assert.equal((await manual()).code, 201);
  assert.equal((await manual({ items: [line({ qty: 2 })] })).code, 409);
  assert.equal(stock(), 1);
});

test('appels et notes : gardés avec la commande, invisibles pour le client', async () => {
  const { body } = await place();
  const add = b => call(orders, 'POST', { type: 'event' }, { order_id: body.id, ...b });
  assert.equal((await add({ action: 'call', result: 'x' })).code, 400);
  assert.equal((await add({ action: 'note', text: '  ' })).code, 400);
  await add({ action: 'call', result: 'no_answer' });
  const r = await add({ action: 'note', text: 'Rappeler à 18h' });
  assert.deepEqual([r.body.calls, r.body.last_call.result, r.body.note], [1, 'no_answer', 'Rappeler à 18h']);
  assert.equal((await call(orders, 'GET', { type: 'events', order_id: body.id })).body.length, 2);
  const pub = await call(orders, 'POST', { type: 'track' }, { id: body.id, phone: '0550123456' }, null);
  assert.ok(!JSON.stringify(pub.body).includes('18h') && !('calls' in pub.body));
});

test('clients : regroupés par numéro, notes et liste noire sur le bon client', async () => {
  const a = (await place()).body; await place({ phone: '0660000000' });
  await call(orders, 'PUT', { type: 'order' }, { id: a.id, status: 'delivered' });
  db.customers.find(c => c.phone === '0550123456').phone = '+213 550 12 34 56';
  await call(users, 'PUT', { type: 'customer' }, { phone: '0550123456', notes: 'Fidèle' });
  await call(users, 'PUT', { type: 'customer' }, { phone: '0550123456', is_blacklisted: true });
  const { body } = await call(users, 'GET', { type: 'customer' });
  const c = body.find(x => x.phone === '0550123456');
  assert.deepEqual([body.length, c.notes, c.is_blacklisted, c.spent, c.orders.length], [2, 'Fidèle', true, 5100, 1]);
  assert.equal((await place()).code, 403);
});

test('statistiques : les colis en route ne comptent pas comme des échecs', async () => {
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push((await place({ phone: `055000000${i}` })).body.id);
  const set = (id, status) => call(orders, 'PUT', { type: 'order' }, { id, status });
  await set(ids[0], 'delivered'); await set(ids[1], 'returned'); await set(ids[2], 'shipped');
  db.orders.push({ ...structuredClone(db.orders[0]), id: 99, created_at: new Date(Date.now() - 10 * 86_400_000).toISOString() });
  const { body } = await call(system, 'GET', { type: 'stats', days: '7' });
  assert.deepEqual([body.period.delivery_rate, body.period.confirm_rate, body.period.sales, body.period.orders], [50, 100, 13500, 4]);
  assert.equal(body.previous.sales, 4500);
  assert.deepEqual(body.top_wilayas, [{ id: 16, name: 'Alger', orders: 3 }]);
  assert.equal(body.open.shipped, 1);
  for (const days of [30, 90]) {
    const r = (await call(system, 'GET', { type: 'stats', days: String(days) })).body;
    assert.equal(r.series.reduce((s, d) => s + d.sales, 0), r.period.sales, `${days}`);
  }
});
