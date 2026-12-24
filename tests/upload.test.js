import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const uploads = [];
mock.module('../api/_utils/db-client.js', { defaultExport: { storage: { from: () => ({
  upload: async (path, buffer, opts) => { uploads.push({ path, buffer, opts }); return { data: { path }, error: null }; },
  getPublicUrl: path => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
}) } } });
mock.module('../api/_utils/verify-admin.js', { namedExports: { requireAdmin: async () => ({ id: 'u' }) } });
const { default: handler } = await import('../api/upload.js');

const post = async body => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method: 'POST', headers: {}, body }, res);
  return res;
};

test('un JPEG (Safari) est converti en WebP et réduit', async () => {
  const jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#a33' } }).jpeg().toBuffer();
  const res = await post({ fileName: 'été 1.jpg', fileBase64: jpeg.toString('base64'), contentType: 'image/jpeg' });
  assert.equal(res.code, 200);
  assert.match(uploads[0].path, /^[\w-]+\.webp$/);
  assert.equal(uploads[0].opts.contentType, 'image/webp');
  const meta = await sharp(uploads[0].buffer).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 1600, 800]);
});

test('un WebP déjà compressé est enregistré tel quel', async () => {
  const webp = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#a33' } }).webp().toBuffer();
  const res = await post({ fileName: 'a.png', fileBase64: webp.toString('base64'), contentType: 'image/webp' });
  assert.equal(res.code, 200);
  assert.ok(uploads[1].buffer.equals(webp));
});

test('un fichier déguisé en WebP est refusé', async () => {
  const res = await post({ fileName: 'a.webp', fileBase64: Buffer.from('<script>').toString('base64'), contentType: 'image/webp' });
  assert.equal(res.code, 400);
  assert.equal(uploads.length, 2);
});

test('une image corrompue est refusée', async () => {
  const res = await post({ fileName: 'a.jpg', fileBase64: Buffer.from('xx').toString('base64'), contentType: 'image/jpeg' });
  assert.equal(res.code, 400);
});

test('un SVG est refusé', async () => {
  const res = await post({ fileName: 'x.svg', fileBase64: 'AAAA', contentType: 'image/svg+xml' });
  assert.equal(res.code, 400);
  assert.equal(uploads.length, 2);
});
