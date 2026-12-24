import { HttpError } from '../api/_utils/http.js';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const base = 'https://x.supabase.co/storage/v1/object/public/product-images/';
const old = '2026-01-01T00:00:00Z';
const file = (name, created_at = old) => ({ id: name, name, created_at, metadata: { size: 100 } });
let files = [file('shop.webp'), file('cat.webp'), file('order.jpg'), file('a b.jpg'), file('old.jpg'), file('old2.png'), file('new.webp', new Date().toISOString())];
const tables = {
  product_variants: [{ id: 1, images: [`${base}shop.webp`, `${base}a%20b.jpg`] }, { id: 2, images: null }],
  categories: [{ id: 1, image: `${base}cat.webp` }],
  // l'image utilisée est au-delà des 1000 premières commandes
  orders: [...Array.from({ length: 1200 }, (_, id) => ({ id, items: [] })), { id: 1200, items: [{ image: `${base}order.jpg` }] }],
};
let failTable = null, admin = { id: 'u' };
const removed = [];
mock.module('../api/_utils/db-client.js', { defaultExport: {
  from: t => ({ select: () => ({ order: () => ({ range: async (a, b) =>
    failTable === t ? { data: null, error: new Error('panne') } : { data: tables[t].slice(a, b + 1), error: null } }) }) }),
  storage: { from: () => ({
    list: async (_, { limit, offset }) => ({ data: files.slice(offset, offset + limit), error: null }),
    remove: async names => { removed.push(...names); files = files.filter(f => !names.includes(f.name)); return { data: names, error: null }; },
  }) },
} });
mock.module('../api/_utils/verify-admin.js', { namedExports: { requireAdmin: async () => { if (!admin) throw new HttpError(403, 'refus'); return admin; } } });
const { default: handler } = await import('../api/upload.js');
const call = async (method, body) => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, headers: {}, query: { type: 'unused' }, body }, res);
  return res;
};

test('réservé à l’administrateur', async () => {
  admin = null;
  assert.equal((await call('POST', { names: ['old.jpg'] })).code, 403);
  admin = { id: 'u' };
  assert.deepEqual(removed, []);
});

test('ne liste que les photos vraiment inutilisées', async () => {
  assert.deepEqual((await call('GET')).body.files.map(f => f.name), ['old.jpg', 'old2.png']);
});

test('ne supprime rien si une lecture échoue', async () => {
  failTable = 'orders';
  assert.equal((await call('POST', { names: ['old.jpg'] })).code, 500);
  failTable = null;
  assert.deepEqual(removed, []);
});

test('ne supprime que les photos confirmées et inutilisées', async () => {
  const res = await call('POST', { names: ['old.jpg', 'shop.webp', 'order.jpg', 'new.webp'] });
  assert.deepEqual(res.body, { deleted: 1 });
  assert.deepEqual(removed, ['old.jpg']);
});
