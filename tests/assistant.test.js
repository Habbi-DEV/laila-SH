import { test, mock, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const handler = (await import('../api/assistant.js')).default;
const { instructions, readShop } = await import('../api/_utils/assistant.js');

const realFetch = globalThis.fetch;
let sent, reply, status, stop, gemini;
const say = o => { reply = JSON.stringify({ reply: 'مرحبا', action: 'none', product_id: 0, color_id: 0, size: '', ...o }); };
async function call(method, body, admin = true) {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, query: {}, body, headers: admin ? { authorization: 'Bearer t' } : {} }, res);
  return res;
}
const google = o => ({
  candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'réflexion', thought: true }, { text: reply }] } }],
  usageMetadata: { promptTokenCount: 1000, cachedContentTokenCount: 200, candidatesTokenCount: 60, thoughtsTokenCount: 40 }, ...o,
});
const ask = (text = 'سلام', model = 'claude-opus-5-6') => call('POST', { model, messages: [{ role: 'user', content: text }] });

beforeEach(() => {
  seed(); sent = []; status = 200; stop = 'end_turn'; say({});
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  process.env.ADMIN_EMAILS = 'boss@shop.dz';
  process.env.ANTHROPIC_API_KEY = 'cle-secrete';
  process.env.GEMINI_API_KEY = 'cle-gemini';
  gemini = null;
  mock.method(console, 'error', () => {});
  globalThis.fetch = async (url, o) => {
    sent.push({ url: String(url), body: JSON.parse(o.body), headers: o.headers });
    if (String(url).includes('googleapis.com')) {
      const next = gemini?.shift() || [200, google({})];
      if (next === 'muet') throw new DOMException('lent', 'TimeoutError');
      const [code, data] = next;
      return new Response(JSON.stringify(data), { status: code });
    }
    const body = status === 200
      ? { id: 'm', type: 'message', role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: reply }], stop_reason: stop, usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }
      : { type: 'error', error: { type: 'x', message: status === 400 ? 'Your credit balance is too low' : 'cle-secrete' } };
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });
  };
});
after(() => { globalThis.fetch = realFetch; });

test('réservé à l’administrateur, et rien n’est appelé sans clé', async () => {
  assert.equal((await call('POST', {}, false)).code, 403);
  delete process.env.ANTHROPIC_API_KEY; delete process.env.GEMINI_API_KEY;
  assert.deepEqual((await call('GET')).body, { gemini: false, claude: false });
  assert.equal((await ask('a', 'gemini-helium')).body.code, 'AI_KEY');
  assert.equal((await ask()).body.code, 'AI_KEY');
  assert.equal(sent.length, 0);
});

test('l’assistant connaît prix, tailles en stock et livraison, jamais les secrets', async () => {
  db.shop_settings.push({ id: 1, data: { free_from: 9000, promo_on: true, promos: [{ code: 'SECRET20', percent: 20, until: '' }] } });
  db.wilayas.push({ id: 33, name: 'Illizi', home_shipping_price: 1, desk_shipping_price: 1 });
  db.orders.push({ id: 1, customer_name: 'Amina Privée', phone: '0550123456' });
  const text = instructions(await readShop());
  for (const ok of ['"price":4500', '"sizes":["38"]', 'Alger', '9000']) assert.ok(text.includes(ok), ok);
  for (const no of ['SECRET20', 'Brouillon', 'Illizi', 'Amina', '0550123456', '"39"', 'stock']) assert.ok(!text.includes(no), no);
});

test('accord : le lien du formulaire porte l’article choisi', async () => {
  say({ action: 'form', product_id: 1, color_id: 11, size: '38' });
  const { body } = await ask('نعم نشريها');
  assert.equal(body.form.path, '/product/1?color=11&size=38');
  assert.equal(body.form.price, 4500);
  assert.equal(body.human, false);
  assert.equal(body.cost, 0.006);
});

test('article épuisé, inconnu ou en brouillon : pas de lien, la boutique répond', async () => {
  for (const bad of [{ product_id: 1, color_id: 11, size: '39' }, { product_id: 9, color_id: 11, size: '38' }, { product_id: 2, color_id: 12, size: 'Unique' }, { product_id: 3, color_id: 11, size: '38' }]) {
    say({ action: 'form', ...bad });
    const { body } = await ask();
    assert.deepEqual([body.form, body.human], [null, true]);
  }
});

test('refus ou réponse coupée : rien d’inventé, un humain prend le relais', async () => {
  for (const s of ['refusal', 'max_tokens', 'schema_enforcement_failed']) {
    stop = s;
    const { code, body } = await ask();
    assert.deepEqual([code, body.reply, body.human], [200, '', true]);
  }
  stop = 'end_turn'; reply = 'pas du json';
  assert.equal((await ask()).body.human, true);
});

test('pannes : message clair, sans détail ni clé', async () => {
  for (const [s, code] of [[401, 'AI_REFUSED'], [400, 'AI_CREDIT'], [429, 'AI_BUSY'], [500, 'AI_DOWN']]) {
    status = s;
    const r = await ask();
    assert.equal(r.body.code, code);
    assert.ok(!JSON.stringify(r.body).includes('cle-secrete'));
  }
});

test('demandes invalides refusées avant tout appel payant', async () => {
  const user = { role: 'user', content: 'a' };
  for (const body of [{}, { model: 'autre', messages: [user] }, { model: 'toString', messages: [user] }, ...[[], [{ role: 'system', content: 'x' }], [{ role: 'user', content: 'x'.repeat(2001) }], [user, { role: 'assistant', content: 'b' }]].map(messages => ({ model: 'claude-haiku-5-5', messages }))]) {
    assert.equal((await call('POST', body)).code, 400);
  }
  assert.equal(sent.length, 0);
});

test('plafond quotidien : au-delà de 200 réponses, plus aucun appel', async () => {
  for (let i = 0; i < 200; i++) await ask();
  assert.equal((await ask()).code, 429);
  assert.equal(sent.length, 200);
});

test('Gemini : même demande, même contrôle du lien, clé jamais dans l’adresse', async () => {
  say({ action: 'form', product_id: 1, color_id: 11, size: '38' });
  const r = await call('POST', { model: 'gemini-helium', messages: [{ role: 'user', content: 'سلام' }, { role: 'assistant', content: 'مرحبا' }, { role: 'user', content: 'نشريها' }] });
  assert.equal(r.body.reply, 'مرحبا');
  assert.equal(r.body.form.path, '/product/1?color=11&size=38');
  assert.equal(r.body.cost, (800 * 1.5 + 100 * 7.5 + 200 * 0.075) / 1e6);
  const { url, body, headers } = sent[0];
  assert.ok(!url.includes('cle-gemini'));
  assert.equal(headers['x-goog-api-key'], 'cle-gemini');
  assert.deepEqual(body.contents.map(c => c.role), ['user', 'model', 'user']);
});

test('Gemini : blocage ou réponse coupée, un humain prend le relais', async () => {
  for (const o of [{ candidates: undefined, promptFeedback: { blockReason: 'SAFETY' } }, { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: reply }] } }] }, { candidates: [{ finishReason: 'SAFETY' }] }]) {
    gemini = [[200, google(o)]];
    const { code, body } = await ask('a', 'gemini-helium');
    assert.deepEqual([code, body.reply, body.human], [200, '', true]);
  }
});

test('Gemini : pannes claires, et une seule nouvelle tentative si le service est surchargé', async () => {
  const bad = reason => ({ error: { message: 'cle-gemini', details: [{ reason }] } });
  for (const [status_, reason, code] of [[400, 'API_KEY_INVALID', 'AI_REFUSED'], [403, '', 'AI_REFUSED'], [400, 'AUTRE', 'AI_DOWN'], [429, '', 'AI_BUSY']]) {
    gemini = [[status_, bad(reason)]];
    const r = await ask('a', 'gemini-3.5-flash-lite');
    assert.equal(r.body.code, code);
    assert.ok(!JSON.stringify(r.body).includes('cle-gemini'));
  }
  // Saturé, en panne, limite atteinte ou muet : le modèle léger répond, à son propre prix.
  const used = () => sent.map(s => s.url.match(/models\/([^:]+):/)[1]);
  for (const first of [[503, {}], [500, {}], [429, {}], 'muet']) {
    sent = []; gemini = [first];
    const r = await ask('a', 'gemini-helium');
    assert.equal(r.code, 200);
    assert.deepEqual(used(), ['gemini-helium', 'gemini-3.5-flash-lite']);
    assert.equal(r.body.cost, (800 * 0.3 + 100 * 2.5 + 200 * 0.03) / 1e6);
  }
  sent = []; gemini = [[503, {}], [503, {}]];
  assert.equal((await ask('a', 'gemini-helium')).body.code, 'AI_DOWN');
  assert.equal(sent.length, 2);
});

test('photos : articles réels et en stock, prix de la boutique, trois au plus', async () => {
  db.products.find(p => p.id === 1).discount = 10;
  const v = db.product_variants.find(x => x.id === 11); v.images = ['/a.webp'];
  const price = db.products.find(p => p.id === 1).price;
  for (const id of [21, 22, 23]) db.product_variants.push({ ...v, id, color_name: `C${id}` });
  db.product_variants.push({ ...v, id: 24, sizes: [{ size: '38', stock: 0 }] }, { ...v, id: 25, images: [] });
  const show = l => say({ show: l.map(([product_id, color_id]) => ({ product_id, color_id })) });
  const photos = async () => (await ask('وريلي', 'gemini-helium')).body.photos;

  show([[1, 0], [1, 11]]);
  assert.deepEqual(await photos(), [{ id: 11, path: '/product/1?color=11', name: db.products.find(p => p.id === 1).name, color: v.color_name, price: price * 0.9, old_price: price, image: '/a.webp' }]);
  show([[1, 24], [1, 25], [1, 999], [2, 0], [99, 0]]);
  assert.deepEqual(await photos(), []);
  show([[1, 11], [1, 21], [1, 22], [1, 23]]);
  assert.equal((await photos()).length, 3);
  say({ show: 'x' });
  assert.deepEqual(await photos(), []);
  say({ action: 'human', show: [{ product_id: 1, color_id: 11 }] });
  assert.deepEqual(await photos(), []);
});

test('la note interne « envoyé » ne part jamais à la cliente', async () => {
  say({ reply: 'شوفي هاد الموديلات\n[تم إرسال صور: Escarpin Noir]' });
  assert.equal((await ask()).body.reply, 'شوفي هاد الموديلات');
});

test('Gemini lent : le modèle léger prend le relais après 9 s, ou 14 s avec une photo', async () => {
  const { ask } = await import('../api/_utils/assistant.js');
  const before = globalThis.fetch, key = process.env.GEMINI_API_KEY, limits = [], used = [];
  process.env.GEMINI_API_KEY = 'k';
  const timer = mock.method(AbortSignal, 'timeout', ms => { limits.push(ms); return new AbortController().signal; });
  const quiet = mock.method(console, 'error', () => {});
  globalThis.fetch = async url => {
    used.push(/models\/([^:]+)/.exec(url)[1]);
    if (used.length % 2) throw new DOMException('lent', 'TimeoutError');
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] });
  };
  try {
    await ask('gemini-helium', 'x', [{ role: 'user', content: 'سلام' }], {});
    await ask('gemini-helium', 'x', [{ role: 'user', content: [{ text: 'photo' }, { image: 'eA==' }] }], {});
  } finally {
    globalThis.fetch = before; timer.mock.restore(); quiet.mock.restore();
    if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key;
  }
  assert.deepEqual(limits, [9000, 20000, 14000, 20000]);
  assert.notEqual(used[0], used[1]);
  assert.equal(used[1], used[3]);
});
