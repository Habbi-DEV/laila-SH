import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { callApi, headersFile, imageRequest, isPreviewRobot, withHeaders, mainAddress } from '../cloudflare/adapter.js';
import { clientIp } from '../api/_utils/http.js';

const call = (handler, o = {}, query) => callApi(handler, new Request('https://lailashoes.com/api/x?a=1&b=2&b=3', o), query);

test('la fonction reçoit la demande et sa réponse repart telle quelle', async () => {
  const res = await call(async (req, r) => {
    r.setHeader('Cache-Control', 'no-store');
    return r.status(201).json({ m: req.method, q: req.query, b: req.body, host: req.headers.host });
  }, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"é":1}' });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { m: 'POST', q: { a: '1', b: ['2', '3'] }, b: { é: 1 }, host: 'lailashoes.com' });
  const photo = await call((_req, r) => { r.setHeader('Content-Type', 'image/jpeg'); r.send(Buffer.from([1, 2])); });
  assert.deepEqual([photo.headers.get('content-type'), (await photo.arrayBuffer()).byteLength], ['image/jpeg', 2]);
});

test('un visiteur ne peut pas inventer son adresse pour contourner les limites', async () => {
  const ip = async headers => (await call((req, r) => r.send(clientIp(req)), { headers })).text();
  assert.equal(await ip({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2', 'cf-connecting-ip': '9.9.9.9' }), '9.9.9.9');
  assert.equal(await ip({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }), 'unknown');
});

test('texte illisible, demande trop lourde ou panne : réponse propre, sans détail', async () => {
  const headers = { 'content-type': 'application/json' };
  assert.equal((await call(() => assert.fail(), { method: 'POST', headers, body: '{' })).status, 400);
  assert.equal((await call(() => assert.fail(), { method: 'POST', headers, body: `"${'x'.repeat(4_600_000)}"` })).status, 413);
  mock.method(console, 'error', () => {});
  const res = await call(() => { throw new Error('clé secrète'); });
  assert.equal(res.status, 500);
  assert.ok(!(await res.text()).includes('secrète'));
});

test('mêmes en-têtes que sur Vercel ; adresse d’essai absente de Google', () => {
  const get = (path, status = 200, essai = false) => withHeaders(new Response('', { status }), path, essai).headers;
  assert.match(get('/shop').get('content-security-policy'), /default-src 'self'/);
  assert.equal(get('/shop').get('x-robots-tag'), null);
  assert.match(get('/admin/orders').get('x-robots-tag'), /noindex/);
  assert.match(get('/shop', 200, true).get('x-robots-tag'), /noindex/);
  assert.match(get('/assets/a.js').get('cache-control'), /immutable/);
  assert.equal(get('/assets/a.js', 404).get('cache-control'), null);
  const file = headersFile();
  for (const path of ['/*', '/admin*', '/assets/*', '/fonts/*', '/images/*']) assert.ok(file.split('\n').includes(path), path);
  assert.ok(file.split('\n').every(l => l.length < 2000)); // limite de Cloudflare
});

test('photos : seulement celles de la boutique, aux tailles prévues', () => {
  const ask = (url, w = 480, q = 75) => imageRequest(new URLSearchParams({ url, w, q }));
  const ours = 'https://stqvefgssththrhkvmhq.supabase.co/storage/v1/object/public/product-images/';
  assert.equal(ask(`${ours}a.webp?x=1`).url, `${ours}a.webp`);
  for (const bad of [ask('https://evil.test/a.webp'), ask(`${ours}../autre/a.webp`), ask(ours.replace('https', 'http') + 'a.webp'), ask(`${ours}a.webp`, 481), ask(`${ours}a.webp`, 480, 100), ask('x')]) assert.equal(bad, null);
});

test('aperçu réservé aux robots de partage', () => {
  assert.ok(isPreviewRobot('WhatsApp/2.23') && isPreviewRobot('facebookexternalhit/1.1'));
  assert.ok(!isPreviewRobot('Mozilla/5.0 (iPhone)') && !isPreviewRobot(null));
});

test('www et http mènent à l’adresse principale ; les autres adresses ne bougent pas', () => {
  const to = u => mainAddress(new URL(u), 'https://boutique.test');
  assert.equal(to('https://www.boutique.test/product/5?a=1'), 'https://boutique.test/product/5?a=1');
  assert.equal(to('http://boutique.test/'), 'https://boutique.test/');
  for (const u of ['https://boutique.test/shop', 'https://laila.compte.workers.dev/', 'http://localhost:8787/']) assert.equal(to(u), null);
});
