import { test, mock, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const orders = (await import('../api/orders.js')).default;
const system = (await import('../api/system.js')).default;

const KEY = `123456789:${'A'.repeat(35)}`;
const realFetch = globalThis.fetch;
let sent, updates, fail, logs;
async function call(handler, method, query, body, admin = true) {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, query, body, headers: { host: 'boutique.test', 'x-real-ip': `t${Math.random()}`, ...(admin ? { authorization: 'Bearer t' } : {}) } }, res);
  return res;
}
const tg = (method, body) => call(system, method, { type: 'telegram' }, body);
const place = (o = {}, type = 'order') => call(orders, 'POST', { type }, { customer_name: 'أمينة', phone: '+213 550 12 34 56', wilaya_id: 16, commune_id: 1, delivery_type: 'desk', items: [{ productId: 1, variantId: 11, size: '38', qty: 2, price: 4500 }], ...o }, type === 'manual');
const start = text => ({ update_id: 1, message: { text, chat: { id: 77, type: 'private', first_name: 'Islam' } } });
const link = async (lang = 'ar') => { updates = [start(`/start ${new URL((await tg('GET')).body.url).searchParams.get('start')}`)]; return tg('POST', { action: 'link', lang }); };
const messages = () => sent.filter(s => s.method === 'sendMessage');

beforeEach(() => {
  seed(); sent = []; updates = []; fail = null; logs = [];
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  process.env.ADMIN_EMAILS = 'boss@shop.dz';
  process.env.TELEGRAM_BOT_TOKEN = KEY;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  globalThis.fetch = async (url, o) => {
    const m = /^https:\/\/api\.telegram\.org\/bot([^/]+)\/(\w+)$/.exec(url);
    assert.equal(m[1], KEY);
    sent.push({ method: m[2], body: JSON.parse(o.body) });
    if (fail === 'network') throw new TypeError('fetch failed');
    if (fail) return { status: fail, json: async () => ({ ok: false, description: 'non' }) };
    return { status: 200, json: async () => ({ ok: true, result: { getMe: { username: 'laila_bot' }, getUpdates: updates }[m[2]] ?? {} }) };
  };
});
after(() => { globalThis.fetch = realFetch; });

test('sans clé : la boutique vend normalement et rien n’est envoyé', async () => {
  delete process.env.TELEGRAM_BOT_TOKEN;
  assert.equal((await place()).code, 201);
  assert.deepEqual((await tg('GET')).body, { ready: false, linked: false });
  assert.equal(sent.length, 0);
});

test('clé collée avec tout le message de BotFather : acceptée', async () => {
  process.env.TELEGRAM_BOT_TOKEN = `Use this token to access the HTTP API:\n${KEY}\nKeep your token secure`;
  assert.equal((await tg('GET')).body.bot, 'laila_bot');
});

test('lier : seul le bon code, en conversation privée, est accepté', async () => {
  const code = new URL((await tg('GET')).body.url).searchParams.get('start');
  for (const bad of [[], [start('/start')], [start(`/start ${'0'.repeat(32)}`)], [{ message: { text: `/start ${code}`, chat: { id: 9, type: 'group' } } }], [{ edited_message: {} }]]) {
    updates = bad;
    assert.equal((await tg('POST', { action: 'link' })).code, 404);
  }
  assert.equal(db.admin_events.length, 0);
  state.user = { ...state.user, id: 'autre' };
  updates = [start(`/start ${code}`)];
  assert.equal((await tg('POST', { action: 'link' })).code, 404);
  state.user = { ...state.user, id: 'a' };
  assert.equal((await tg('POST', { action: 'link' })).code, 200);
  assert.equal(messages().at(-1).body.chat_id, 77);
  const s = (await tg('GET')).body;
  assert.deepEqual([s.linked, s.name], [true, 'Islam']);
  assert.ok(!JSON.stringify(s).includes(KEY));
});

test('commande du public : une alerte complète ; commande saisie par la boutique : aucune', async () => {
  await link(); sent = [];
  const { body } = await place();
  assert.equal(messages().length, 1);
  const m = messages()[0].body;
  for (const part of [`طلب جديد ${body.id}`, 'أمينة', '+213550123456', 'Alger · Bab Ezzouar · المكتب', 'Escarpin', '× 2', '\u200E9 000 DA', '\u200E9 500 DA']) assert.ok(m.text.includes(part), part);
  assert.deepEqual(m.reply_markup.inline_keyboard[0].map(b => b.url), [`https://boutique.test/admin/orders?open=${body.id}`, 'https://wa.me/213550123456']);
  assert.equal((await place({ phone: '0660000000' }, 'manual')).code, 201);
  assert.equal(messages().length, 1);
});

test('commande refusée : aucune alerte', async () => {
  await link(); sent = [];
  assert.equal((await place({ phone: '12' })).code, 400);
  assert.equal(sent.length, 0);
});

test('Telegram en panne, bot bloqué ou clé fausse : la commande passe, la clé n’est jamais écrite', async () => {
  await link('fr');
  for (const [i, f] of ['network', 401, 403, 500].entries()) {
    fail = f;
    assert.equal((await place({ phone: `066000000${i}`, items: [{ productId: 1, variantId: 11, size: '38', qty: 1, price: 4500 }] })).code, 201, String(f));
    const r = await tg('POST', { action: 'test' });
    assert.equal(r.code, 502);
    assert.ok(!JSON.stringify(r.body).includes(KEY));
  }
  assert.equal(db.orders.length, 4);
  assert.ok(logs.length >= 4 && !logs.join().includes(KEY));
});

test('couper : plus d’alerte ; relier : elles reviennent', async () => {
  await link(); assert.equal((await tg('POST', { action: 'off' })).code, 200); sent = [];
  await place();
  assert.equal(messages().length, 0);
  assert.equal((await tg('POST', { action: 'test' })).code, 409);
  await link('fr'); sent = [];
  await place({ phone: '0770000000' });
  assert.match(messages()[0].body.text, /Nouvelle commande/);
  assert.equal((await tg('POST', { action: 'x' })).code, 400);
});
