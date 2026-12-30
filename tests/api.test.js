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
const { clearCache } = await import('../api/_utils/zrexpress.js');
const { fakeZr } = await import('./fake-zr.js');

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
  for (const k of ['ZR_API_KEY', 'ZR_TENANT_ID']) delete process.env[k];
  clearCache();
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
  for (const p of ['0550123456', '+213 550 12 34 56', '00213550123456', '05.50.12.34.56', '+2130550123456', '٠٥٥٠ ١٢ ٣٤ ٥٦']) assert.equal(normalizePhone(p), '0550123456', p);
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
  for (const items of [[line({ qty: 3 })], [line({ qty: 2 }), line({ qty: 1 })]]) assert.equal((await place({ items })).body.code, 'TOO_MANY');
  assert.equal((await place({ items: [line({ size: '39' })] })).code, 409);
  assert.equal((await place({ items: [line({ size: '99' })] })).code, 409);
  assert.equal((await place({ items: [line({ productId: 2, variantId: 12, size: 'Unique', price: 100 })] })).code, 409);
  assert.equal((await place({ items: [line({ variantId: 13, size: 'Unique' })] })).code, 409);
  assert.equal(stock(), 5);
});

test('second article épuisé : le premier est remis en stock', async () => {
  db.product_variants[2].sizes[0].stock = 1;
  const r = await place({ items: [line({ qty: 2 }), line({ productId: 3, variantId: 13, size: 'Unique', price: 3000, qty: 2 })] });
  assert.equal(r.code, 409);
  assert.equal(stock(), 5);
  assert.equal(stock(13), 1);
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

test('adresse facultative, commune vérifiée', async () => {
  assert.equal((await place({ address: '' })).code, 201);
  assert.match(db.orders[0].address, /\(adresse à confirmer\)$/);
  assert.equal((await place({ commune_id: 2 })).code, 400);
  const r = await place({ address: '', delivery_type: 'desk' });
  assert.equal(r.body.total, 5000);
});

test('liste noire et rafales de commandes', async () => {
  db.customers.push({ id: 1, phone: '+213 550 99 99 99', is_blacklisted: true });
  assert.equal((await place({ phone: '0550999999' })).code, 403);
  for (let i = 0; i < 2; i++) assert.equal((await place()).code, 201);
  assert.equal((await place()).body.code, 'PENDING_LIMIT');
  db.orders.forEach(o => { o.status = 'confirmed'; });
  assert.equal((await place()).code, 201);
  db.orders.forEach(o => { o.status = 'confirmed'; });
  assert.equal((await place()).code, 429);
});

test('fausses commandes : le stock ne peut pas être vidé', async () => {
  db.product_variants[0].sizes = ['36', '37', '38', '39'].map(size => ({ size, stock: 9 }));
  const r = await place({ items: ['36', '37', '38'].map(size => line({ size, qty: 2 })) });
  assert.deepEqual([r.code, r.body.code, stock()], [400, 'TOO_MANY', 9]);
  assert.equal((await place({ items: [line({ size: '36', qty: 2 }), line({ size: '37', qty: 2 }), line()] })).code, 201);
});

test('même adresse : limite commune, et relais en mémoire si la base ne répond pas', async () => {
  db.product_variants[0].sizes[0].stock = 99;
  const send = async (from, i) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await orders({ method: 'POST', query: { type: 'order' }, headers: { 'x-real-ip': from }, body: { customer_name: 'Test', phone: `06${String(i).padStart(8, '0')}`, wilaya_id: 16, commune_id: 1, delivery_type: 'home', items: [line()] } }, res);
    return res.code;
  };
  for (const [from, fail] of [['robot-a', false], ['robot-b', true]]) {
    state.failRpc = fail;
    const codes = [];
    for (let i = 0; i < 21; i++) codes.push(await send(from, i + (fail ? 100 : 0)));
    assert.deepEqual([codes.filter(c => c === 201).length, codes.at(-1)], [20, 429]);
  }
  assert.ok(Object.keys(state.hits).every(k => /^[0-9a-f]{64}$/.test(k))); // ni IP ni téléphone en clair
});

test('commande du site : ne renomme pas une cliente connue', async () => {
  db.customers.push({ id: 1, phone: '0550123456', name: 'Amina' });
  assert.equal((await place({ customer_name: 'Faux Nom' })).code, 201);
  assert.deepEqual(db.customers.map(c => c.name), ['Amina']);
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

// Faux serveur ZR Express, branché à la place de fetch.
function connectZr(t) {
  Object.assign(process.env, { ZR_API_KEY: 'k' });
  const zr = fakeZr();
  const f = mock.method(globalThis, 'fetch', zr.fetch);
  t.after(() => f.mock.restore());
  return zr;
}
const ship = (order_id, extra = {}) => call(orders, 'POST', { type: 'shipping' }, { order_id, ...extra });

test('expédition : sans configuration ou en cas de refus, rien ne change', async t => {
  const { body } = await place();
  state.user = ADMIN;
  assert.equal((await ship(body.id)).code, 503);
  const zr = connectZr(t);
  process.env.ZR_API_KEY = '••••jwZN';
  assert.match((await ship(body.id)).body.error, /mal copiée/);
  process.env.ZR_API_KEY = ' k\n\u200b';
  zr.fail = () => { throw new DOMException('x', 'TimeoutError'); };
  assert.match((await ship(body.id)).body.error, /trop de temps/);
  for (const [status, text] of [[401, /finit par/], [403, /ZR_TENANT_ID/]]) {
    zr.fail = () => new Response('', { status });
    const r = await ship(body.id);
    assert.equal(r.code, 502);
    assert.match(r.body.error, text);
  }
  zr.fail = null;
  zr.memberships.forEach(m => { m.isDefault = false; });
  assert.match((await ship(body.id)).body.error, /ajoutez ZR_TENANT_ID/);
  process.env.ZR_TENANT_ID = 'tenant-1';
  zr.fail = (m, p) => m === 'POST' && p === '/parcels' && Response.json({ title: 'General.Validation', errors: [{ code: 'x', description: 'Name too long' }] }, { status: 400 });
  assert.match((await ship(body.id)).body.error, /Name too long/);
  assert.equal(db.orders[0].status, 'pending');
  assert.equal(db.order_tracking.length, 0);
});

test('wilayas non desservies : absentes de la liste, commande refusée', async () => {
  db.wilayas.push({ id: 33, name: 'Illizi', home_shipping_price: 1700, desk_shipping_price: 1300 });
  db.communes.push({ id: 9, wilaya_id: 33, name: 'Illizi' });
  assert.deepEqual((await call(orders, 'GET', { type: 'wilayas' }, null, false)).body.map(w => w.id), [16]);
  const before = stock();
  const r = await place({ wilaya_id: 33, commune_id: 9 });
  assert.equal(r.code, 400);
  assert.match(r.body.error, /Illizi/);
  assert.equal(db.orders.length, 0);
  assert.equal(stock(), before);
});

test('clé ZR Express : texte complet du bouton « Copier » accepté', async t => {
  const { body } = await place();
  state.user = ADMIN;
  const zr = connectZr(t);
  zr.memberships = []; // le compte vient alors du texte copié
  for (const text of ['{\n  "secretKey": "k",\n  "tenantId": "tenant-1",\n  "createdAt": "2026-12-23T18:12:00.000Z",\n  "expireInDays": 365\n}',
    '“secretKey”:\u00a0“k”, “tenantId”: “tenant-1”']) {
    process.env.ZR_API_KEY = text;
    clearCache();
    assert.equal((await call(orders, 'POST', { type: 'carrier-check' }, {})).code, 200, text);
  }
  assert.equal((await ship(body.id)).code, 200);
});

test('expédition à domicile : colis complet, une seule fois, ancien faux numéro remplacé', async t => {
  const { body } = await place({ items: [line({ qty: 2 })] });
  state.user = ADMIN;
  db.order_tracking.push({ id: 1, order_id: body.id, tracking_number: `YLND${body.id}123456` });
  assert.equal((await call(orders, 'GET', { type: 'order' })).body[0].tracking_is_fake, true);
  assert.equal((await call(orders, 'POST', { type: 'label' }, { order_id: body.id })).code, 404);
  const zr = connectZr(t);
  assert.equal((await ship(body.id)).code, 200);
  const [p] = zr.parcels;
  assert.equal(p.amount, 9600); // 2 × 4500 + 600 de livraison, comptée une seule fois
  assert.equal(p.customer.phone.number1, '+213550123456');
  assert.deepEqual([p.deliveryType, p.hubId, p.stateId], ['home', undefined, 'state-ready']);
  assert.deepEqual([p.deliveryAddress.cityTerritoryId, p.deliveryAddress.districtTerritoryId], ['w16', 'c-bez']);
  assert.deepEqual([p.orderedProducts[0].quantity, p.orderedProducts[0].stockType], [2, 'none']);
  const [o] = (await call(orders, 'GET', { type: 'order' })).body;
  assert.deepEqual([o.tracking_number, o.tracking_is_fake, o.status], [p.trackingNumber, false, 'shipped']);
  assert.equal((await ship(body.id)).code, 409);
  assert.equal(zr.parcels.length, 1);
  assert.match((await call(orders, 'POST', { type: 'label' }, { order_id: body.id })).body.url, /^https:/);
});

test('expédition : réponse perdue ou numéro en retard, pas de deuxième colis', async t => {
  const { body } = await place();
  state.user = ADMIN;
  const zr = connectZr(t);
  // Le colis est créé puis tout tombe en panne.
  zr.afterCreate = () => { zr.fail = () => { throw new Error('réseau'); }; throw new Error('réseau'); };
  assert.equal((await ship(body.id)).code, 502);
  assert.equal(zr.parcels.length, 1);
  assert.equal(db.orders[0].status, 'pending');
  zr.fail = null; zr.afterCreate = null;
  // Entre-temps la commande a changé de montant : on ne rattache pas un colis faux.
  db.orders[0].total += 100;
  assert.equal((await ship(body.id)).code, 409);
  db.orders[0].total -= 100;
  assert.equal((await ship(body.id)).code, 200);
  assert.equal(zr.parcels.length, 1);
  assert.equal(db.order_tracking[0].tracking_number, zr.parcels[0].trackingNumber);
});

test('expédition en bureau : bureau de la commune, sinon choix de l’administrateur', async t => {
  const first = (await place({ delivery_type: 'desk' })).body.id;
  const second = (await place({ delivery_type: 'desk' })).body.id;
  state.user = ADMIN;
  const zr = connectZr(t);
  assert.equal((await ship(first)).code, 200);
  assert.deepEqual([zr.parcels[0].deliveryType, zr.parcels[0].hubId], ['pickup-point', 'hub-bez']);

  zr.hubs.shift(); clearCache();
  const r = await ship(second);
  assert.equal(r.code, 422);
  assert.equal(r.body.code, 'choose_hub');
  assert.deepEqual(r.body.hubs.map(h => h.id), ['hub-reg', 'hub-kou']); // ni entrepôt, ni autre wilaya
  assert.equal((await ship(second, { hub_id: 'hub-oran' })).code, 422);
  assert.equal(zr.parcels.length, 1);
  assert.equal((await ship(second, { hub_id: 'hub-kou' })).code, 200);
  assert.deepEqual([zr.parcels[1].hubId, zr.parcels[1].deliveryAddress.districtTerritoryId], ['hub-kou', 'c-kou']);
});

test('communes : variante d’orthographe signalée, commune voisine jamais confondue', async t => {
  db.communes.push({ id: 3, wilaya_id: 16, name: 'Ouled Fayet' }, { id: 4, wilaya_id: 16, name: 'Kouba' }, { id: 5, wilaya_id: 16, name: 'Koubas' });
  const a = (await place({ commune_id: 3 })).body.id;
  const b = (await place({ commune_id: 5 })).body.id;
  state.user = ADMIN;
  const zr = connectZr(t);
  const r = await ship(a);
  assert.equal(zr.parcels[0].deliveryAddress.districtTerritoryId, 'c-fay');
  assert.match(r.body.note, /Ould Fayet/);
  assert.match((await ship(b)).body.error, /introuvable/);
  assert.equal(zr.parcels.length, 1);
});

test('vérification ZR Express : écarts signalés, aucun colis créé', async t => {
  db.wilayas.push({ id: 58, name: 'El Menia', home_shipping_price: 1700, desk_shipping_price: 1300 });
  db.communes.push({ id: 6, wilaya_id: 16, name: 'Hydra' }, { id: 7, wilaya_id: 16, name: 'Ouled Fayet' });
  assert.equal((await call(orders, 'POST', { type: 'carrier-check' }, {})).code, 403);
  state.user = ADMIN;
  const zr = connectZr(t);
  const { code, body } = await call(orders, 'POST', { type: 'carrier-check' }, {});
  assert.equal(code, 200);
  assert.deepEqual(body.missing_wilayas, ['El Menia']);
  assert.deepEqual(body.unknown_communes, ['Hydra (Alger)']);
  assert.deepEqual(body.similar_communes, ['Ouled Fayet → Ould Fayet (Alger)']);
  assert.deepEqual(body.prices, [{ id: 16, name: 'Alger', home: 600, zr_home: 650, desk: 500, zr_desk: 400 }]);
  assert.equal(zr.parcels.length, 0);
  // 10 DA : prix fictif de ZR, jamais proposé.
  db.wilayas.push({ id: 31, name: 'Oran', home_shipping_price: 900, desk_shipping_price: 650 });
  zr.rates = [{ toTerritoryId: 'w31', deliveryPrices: [{ deliveryType: 'home', price: 750 }, { deliveryType: 'pickup-point', price: 10 }] }];
  const oran = (await call(orders, 'POST', { type: 'carrier-check' }, {})).body.prices.find(p => p.id === 31);
  assert.deepEqual([oran.zr_home, oran.zr_desk], [750, null]);
  zr.fail = (m, p) => p === '/parcels/search' && new Response('{}', { status: 400 });
  assert.equal((await call(orders, 'POST', { type: 'carrier-check' }, {})).code, 502);
});

test('communes : même liste que ZR Express, sans perdre celles des commandes', async t => {
  db.communes.push({ id: 6, wilaya_id: 16, name: 'Hydra' }, { id: 7, wilaya_id: 16, name: 'Ouled Fayet' }, { id: 8, wilaya_id: 16, name: 'Inconnue' });
  await place({ commune_id: 8 });
  const send = body => call(orders, 'POST', { type: 'communes-sync' }, body);
  assert.equal((await send({})).code, 403);
  state.user = ADMIN;
  const zr = connectZr(t);
  const { communes: plan } = (await call(orders, 'POST', { type: 'carrier-check' }, {})).body;
  assert.deepEqual(plan.rename, ['Ouled Fayet → Ould Fayet (Alger)']);
  assert.deepEqual(plan.remove, ['Hydra (Alger)', 'Inconnue (Alger)']);
  assert.ok(plan.add.includes('Kouba (Alger)'));
  assert.ok(!plan.add.some(n => /ezzouar/i.test(n)));

  const before = structuredClone(db.communes);
  assert.equal((await send({ add: 0, rename: 1, remove: 2 })).body.code, 'ZR_CHANGED');
  assert.deepEqual(db.communes, before);
  const r = await send({ add: plan.add.length, rename: 1, remove: 2 });
  assert.equal(r.code, 200);
  assert.deepEqual(r.body.kept, ['Inconnue']);
  const names = db.communes.map(c => c.name);
  assert.ok(names.includes('Kouba') && names.includes('Ould Fayet') && names.includes('Inconnue') && names.includes('Bab Ezzouar'));
  assert.ok(!names.includes('Hydra') && !names.includes('Ouled Fayet'));
  assert.equal(zr.parcels.length, 0);

  // Réponse vide de ZR : rien ne bouge.
  zr.territories.length = 0; clearCache();
  const same = structuredClone(db.communes);
  assert.equal((await send({ add: 0, rename: 0, remove: 0 })).code, 200);
  assert.deepEqual(db.communes, same);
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
  assert.equal(body.period.collected, 4500); // sans la livraison, qui revient au transporteur
  assert.deepEqual([body.series.length, body.series.at(-1).orders, body.series.at(-1).sales], [7, 1, 4500]);
});

test('adresse non donnée : la mention « à confirmer » n’est pas envoyée à ZR Express', async t => {
  const zr = connectZr(t);
  const { body } = await place({ address: '' });
  state.user = ADMIN;
  assert.equal((await ship(body.id)).code, 200);
  assert.ok(!JSON.stringify(zr.parcels[0]).includes('confirmer'));
  assert.equal(zr.parcels[0].deliveryAddress.street, db.orders[0].city);
});
