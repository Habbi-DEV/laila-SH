import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const orders = (await import('../api/orders.js')).default;
const shop = (await import('../api/shop.js')).default;
const { promoPrice } = await import('../src/lib/cart.ts');

let ip = 0;
async function call(handler, method, query, body, admin = false) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, query, body, headers: { 'x-real-ip': `ip${++ip}`, ...(admin && { authorization: 'Bearer t' }) } }, res);
  return res;
}
const line = { productId: 1, variantId: 11, size: '38', qty: 1, price: 4500 };
const place = (o = {}) => call(orders, 'POST', { type: 'order' }, { customer_name: 'Test Client', phone: '0550123456', address: '', wilaya_id: 16, commune_id: 1, delivery_type: 'home', items: [line], ...o });
const settings = o => { db.shop_settings = [{ id: 1, data: { free_from: 0, meta_pixel: '', tiktok_pixel: '', promos: [], ...o } }]; };
const SAVE = { free_from: 9000, meta_pixel: '123456789012345', tiktok_pixel: 'C4ABCDEFGHIJKLMNOPQR', promos: [{ code: 'laila10', percent: 10, until: '' }] };

beforeEach(() => {
  seed();
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  process.env.ADMIN_EMAILS = 'boss@shop.dz';
  mock.method(console, 'error', () => {});
});

test('réglages : vérifiés, et les codes ne sortent jamais côté public', async () => {
  assert.equal((await call(shop, 'PUT', { type: 'settings' }, SAVE, true)).code, 200);
  const pub = await call(shop, 'GET', { type: 'settings' });
  assert.deepEqual(pub.body, { free_from: 9000, meta_pixel: SAVE.meta_pixel, tiktok_pixel: SAVE.tiktok_pixel, promo: true });
  assert.ok(!JSON.stringify(pub.body).includes('LAILA10'));
  for (const bad of [{ free_from: -1 }, { meta_pixel: '<script>' }, { tiktok_pixel: 'x' }, { promos: [{ code: 'A', percent: 10 }] }, { promos: [{ code: 'ABC', percent: 71 }] },
    { promos: [{ code: 'ABC', percent: 5, until: 'demain' }] }, { promos: [{ code: 'ABC', percent: 5 }, { code: 'abc', percent: 6 }] }]) {
    assert.equal((await call(shop, 'PUT', { type: 'settings' }, { ...SAVE, ...bad }, true)).code, 400, JSON.stringify(bad));
  }
});

test('code promo : même prix que l’écran, dans la commande, le total et après modification', async () => {
  settings({ promos: [{ code: 'LAILA15', percent: 15, until: '' }] });
  const { body: promo } = await call(shop, 'POST', { type: 'promo' }, { code: ' laila15 ' });
  assert.deepEqual(promo, { code: 'LAILA15', percent: 15 });
  const r = await place({ promo, shipping_price: 600 });
  assert.equal(r.code, 201);
  assert.equal(r.body.total, promoPrice(4500, 15) + 600);
  const e = await call(orders, 'PUT', { type: 'edit' }, { id: r.body.id, customer_name: 'Test Client', phone: '0550123456', wilaya_id: 16, commune_id: 1, delivery_type: 'home', items: [{ ...line, qty: 2 }] }, true);
  assert.equal(Number(e.body.total), promoPrice(4500, 15) * 2 + 600);
});

test('code inconnu, expiré ou changé : refusé sans toucher au stock', async () => {
  settings({ promos: [{ code: 'VIEUX', percent: 10, until: '2020-01-01' }, { code: 'BON', percent: 10, until: '2099-01-01' }] });
  for (const promo of [{ code: 'RIEN', percent: 10 }, { code: 'VIEUX', percent: 10 }, { code: 'BON', percent: 50 }]) {
    const r = await place({ promo });
    assert.equal(r.code, 409); assert.equal(r.body.code, 'PROMO_INVALID');
  }
  assert.equal(db.orders.length, 0);
  assert.equal(db.product_variants[0].sizes[0].stock, 5);
});

test('un réglage enregistré n’est jamais servi périmé', async () => {
  const cache = (await call(shop, 'GET', { type: 'settings' })).headers['Cache-Control'];
  assert.match(cache, /s-maxage=10$/);
});

test('case code promo masquée : codes gardés mais refusés', async () => {
  const saved = await call(shop, 'PUT', { type: 'settings' }, { ...SAVE, promo_on: false }, true);
  assert.equal(saved.body.promos.length, 1);
  assert.equal((await call(shop, 'GET', { type: 'settings' })).body.promo, false);
  assert.equal((await call(shop, 'POST', { type: 'promo' }, { code: 'LAILA10' })).code, 409);
  assert.equal((await place({ promo: { code: 'LAILA10', percent: 10 } })).code, 409);
  assert.equal((await place()).code, 201);
  await call(shop, 'PUT', { type: 'settings' }, { ...SAVE, promo_on: true }, true);
  assert.equal((await call(shop, 'GET', { type: 'settings' })).body.promo, true);
});

test('livraison offerte : à partir du montant, après le rabais ; retirée, la cliente le voit d’abord', async () => {
  settings({ free_from: 4500, promos: [{ code: 'DIX', percent: 10, until: '' }] });
  assert.equal((await place({ shipping_price: 0 })).body.total, 4500);
  assert.equal((await place({ shipping_price: 600 })).body.total, 4500); // page ouverte avant l'offre
  assert.equal((await place({ phone: '0770123456', promo: { code: 'DIX', percent: 10 }, shipping_price: 600 })).body.total, 4050 + 600);
  settings({});
  assert.equal((await place({ phone: '0660123456', shipping_price: 0 })).body.code, 'SHIPPING_CHANGED');
});

test('avis : cliente livrée seulement, une fois, visible après accord', async () => {
  const { body: o } = await place();
  const send = (x = {}) => call(shop, 'POST', { type: 'review' }, { order_id: o.id, phone: '0550123456', product_id: 1, rating: 5, name: 'Amina', text: 'Très bien', ...x });
  assert.equal((await send()).code, 400); // pas encore livrée
  db.orders[0].status = 'delivered';
  assert.equal((await send({ phone: '0660000000' })).code, 404);
  assert.equal((await send({ product_id: 3 })).code, 400);
  assert.equal((await send({ rating: 6 })).code, 400);
  assert.equal((await send()).code, 201);
  await send({ rating: 1 });
  assert.equal(db.reviews.length, 1); assert.equal(db.reviews[0].rating, 5);
  const list = async () => (await call(shop, 'GET', { type: 'reviews', product_id: 1 })).body;
  assert.deepEqual(await list(), []);
  await call(shop, 'PUT', { type: 'review' }, { id: db.reviews[0].id, approved: true }, true);
  assert.equal((await list()).length, 1);
  const track = await call(orders, 'POST', { type: 'track' }, { id: o.id, phone: '0550123456' });
  assert.deepEqual(track.body.reviewed, [1]);
});
