import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const uploads = [];
mock.module('../api/_utils/db-client.js', { defaultExport: { storage: { from: () => ({
  upload: async (path, buffer, opts) => { uploads.push({ path, buffer, opts }); return { data: { path }, error: null }; },
  getPublicUrl: path => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
}) } } });
mock.module('../api/_utils/verify-admin.js', { namedExports: { verifyAdmin: async () => ({ id: 'u' }) } });
const { default: handler } = await import('../api/upload.js');

const post = async body => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method: 'POST', headers: {}, body }, res);
  return res;
};

test('photo PNG convertie en JPEG : extension et type suivent le contenu envoyé', async () => {
  const res = await post({ fileName: 'été 1.png', fileBase64: Buffer.from('img').toString('base64'), contentType: 'image/jpeg' });
  assert.equal(res.code, 200);
  assert.match(uploads[0].path, /^[\w-]+\.jpg$/);
  assert.equal(uploads[0].opts.contentType, 'image/jpeg');
  assert.equal(uploads[0].buffer.toString(), 'img');
});

test('un SVG est refusé', async () => {
  const res = await post({ fileName: 'x.svg', fileBase64: 'AAAA', contentType: 'image/svg+xml' });
  assert.equal(res.code, 400);
  assert.equal(uploads.length, 1);
});
