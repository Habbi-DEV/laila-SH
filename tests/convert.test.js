import { HttpError } from '../api/_utils/http.js';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const base = 'https://x.supabase.co/storage/v1/object/public/product-images/';
const tables = {
  product_variants: [
    { id: 1, images: [`${base}a.png`, `${base}b.webp`] },
    { id: 2, images: [`${base}a.png`, '/images/local.jpg'] },
    { id: 3, images: null },
  ],
  categories: [{ id: 1, image: `${base}a.png` }],
};
const uploads = [];
let admin = { id: 'u' };
const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#a33' } }).png().toBuffer();
mock.module('../api/_utils/db-client.js', { defaultExport: {
  from: t => ({
    select: async () => ({ data: structuredClone(tables[t]), error: null }),
    update: values => ({ eq: async (_, id) => { Object.assign(tables[t].find(r => r.id === id), values); return { error: null }; } }),
  }),
  storage: { from: () => ({
    download: async () => ({ data: new Blob([png]), error: null }),
    upload: async (path, buffer) => { uploads.push({ path, buffer }); return { error: null }; },
    getPublicUrl: path => ({ data: { publicUrl: base + path } }),
  }) },
} });
mock.module('../api/_utils/verify-admin.js', { namedExports: { requireAdmin: async () => { if (!admin) throw new HttpError(403, 'refus'); return admin; } } });
const { default: handler } = await import('../api/upload.js');

const call = async (method, body) => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, headers: {}, query: { type: 'convert' }, body }, res);
  return res;
};

test('réservé à l’administrateur', async () => {
  admin = null;
  assert.equal((await call('POST', { url: `${base}a.png` })).code, 403);
  admin = { id: 'u' };
  assert.equal(uploads.length, 0);
});

test('convertit une ancienne photo et remplace son adresse partout', async () => {
  assert.deepEqual((await call('GET')).body.urls, [`${base}a.png`]);
  const res = await call('POST', { url: `${base}a.png` });
  assert.equal(res.code, 200);
  assert.equal(uploads[0].path, 'a.webp');
  assert.equal((await sharp(uploads[0].buffer).metadata()).format, 'webp');
  assert.deepEqual(tables.product_variants[0].images, [`${base}a.webp`, `${base}b.webp`]);
  assert.deepEqual(tables.product_variants[1].images, [`${base}a.webp`, '/images/local.jpg']);
  assert.equal(tables.categories[0].image, `${base}a.webp`);
  assert.deepEqual((await call('GET')).body.urls, []);
});

test('refuse une adresse qui n’appartient pas à la boutique', async () => {
  assert.equal((await call('POST', { url: 'https://evil.test/a.png' })).code, 404);
});
