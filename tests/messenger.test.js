import { test, mock, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const admin = (await import('../api/assistant.js')).default;
const { GET, POST } = await import('../api/messenger.js');
const { save, replyAll } = await import('../api/_utils/messenger.js');

const realFetch = globalThis.fetch;
let sent, tg, say, refuse, key, onAnswer, logs, n = 0;
const PAGE = '500', AMINA = '900';
const event = (text, o = {}) => ({ sender: { id: AMINA }, recipient: { id: PAGE }, timestamp: 1, message: { mid: `m${++n}`, text, ...o } });
const echo = (text, o = {}) => ({ sender: { id: PAGE }, recipient: { id: AMINA }, message: { mid: `m${++n}`, text, is_echo: true, app_id: 26390203743090, ...o } });
const wrap = (events, key = 'messaging', id = PAGE) => ({ object: 'page', entry: [{ id, time: 1, [key]: events }] });
const receive = async (...events) => replyAll(await save(wrap(events)), 0);
const act = async (method, body, who = true) => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await admin({ method, query: { type: 'messenger' }, body, headers: who ? { authorization: 'Bearer t' } : {} }, res);
  return res;
};
const turnOn = () => act('POST', { action: 'on', model: 'gemini-helium' });
const messages = () => sent.filter(s => s.path === 'me/messages' && s.body.message).map(s => s.body.message);
const chat = () => db.chats[0];

beforeEach(async () => {
  seed(); sent = []; tg = []; say = {}; refuse = null; key = { is_valid: true, profile_id: PAGE, scopes: ['pages_messaging'] }; onAnswer = null; logs = [];
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  Object.assign(process.env, { ADMIN_EMAILS: 'boss@shop.dz', META_APP_SECRET: 'cle-app', META_PAGE_TOKEN: 'cle-page', GEMINI_API_KEY: 'cle-gemini', TELEGRAM_BOT_TOKEN: `123456789:${'A'.repeat(35)}` });
  db.admin_events.push({ id: 1, action: 'telegram.link', created_at: '2026-01-01', detail: { chat_id: 77, lang: 'ar' } });
  mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  globalThis.fetch = async (url, o) => {
    url = String(url);
    if (url.includes('api.telegram.org')) { tg.push(JSON.parse(o.body)); return Response.json({ ok: true, result: {} }); }
    if (url.includes('googleapis.com')) {
      sent.push({ path: 'ai', body: JSON.parse(o.body) });
      await onAnswer?.();
      if (say === 'down') return new Response('{}', { status: 500 });
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ reply: 'مرحبا', action: 'none', product_id: 0, color_id: 0, size: '', show: [], ...say }) }] } }] });
    }
    const u = new URL(url);
    assert.equal(u.host, 'graph.facebook.com');
    const check = u.pathname.endsWith('/debug_token');
    assert.equal(o.headers.authorization, check ? 'Bearer 42|cle-app' : 'Bearer cle-page');
    assert.ok(check ? u.searchParams.get('input_token') === 'cle-page' && !url.includes('cle-app') : !url.includes('cle-'));
    assert.ok(u.searchParams.get('appsecret_proof').length === 64);
    const call = { path: u.pathname.replace(/^\/v[\d.]+\//, ''), body: o.body && JSON.parse(o.body) };
    sent.push(call);
    const bad = refuse?.(call);
    if (bad) return Response.json({ error: bad }, { status: 400 });
    return Response.json({ me: { id: PAGE, name: 'Laila Shoes' }, app: { id: '42' }, debug_token: { data: key } }[call.path] || { message_id: `b${++n}`, success: true });
  };
});
after(() => { globalThis.fetch = realFetch; });

test('Meta vérifie l’adresse : seul le bon mot est accepté', async () => {
  const { word, webhook } = (await act('GET')).body;
  assert.equal(webhook, 'https://lailashoes.com/api/messenger');
  const get = w => GET(new Request(`https://x/api/messenger?hub.mode=subscribe&hub.verify_token=${w}&hub.challenge=123`));
  assert.equal(await get(word).text(), '123');
  for (const w of ['', 'faux', 'é'.repeat(32), 'a'.repeat(32)]) assert.equal(get(w).status, 403);
  delete process.env.META_APP_SECRET;
  assert.equal(get(word).status, 403);
});

test('message sans bonne signature : refusé, rien n’est lu', async () => {
  await turnOn();
  const raw = JSON.stringify(wrap([event('سلام')])).replace(/[^\x20-\x7e]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const send = sig => POST(new Request('https://x/api/messenger', { method: 'POST', body: raw, headers: sig ? { 'x-hub-signature-256': sig } : {} }));
  for (const sig of [null, 'sha256=', `sha256=${'0'.repeat(64)}`, `sha256=${crypto.createHmac('sha256', 'autre').update(raw).digest('hex')}`]) assert.equal((await send(sig)).status, 403);
  assert.equal(db.chat_messages.length, 0);
  state.failInsert = null;
  const good = `sha256=${crypto.createHmac('sha256', 'cle-app').update(raw).digest('hex')}`;
  mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal((await send(good)).status, 200);
  mock.timers.reset();
  assert.equal(db.chat_messages[0].content, 'سلام');
});

test('éteint par défaut : rien n’est gardé ni envoyé', async () => {
  await receive(event('سلام'));
  assert.deepEqual([db.chats.length, sent.length], [0, 0]);
  await turnOn(); await act('POST', { action: 'off' }); sent = [];
  await receive(event('سلام'));
  assert.deepEqual([db.chats.length, sent.length], [0, 0]);
});

test('interrupteur réservé à l’administrateur, sans jamais montrer les clés', async () => {
  assert.equal((await act('POST', { action: 'on', model: 'gemini-helium' }, false)).code, 403);
  assert.equal((await act('POST', { action: 'on', model: 'constructor' })).code, 400);
  key.scopes.push('pages_read_engagement', 'pages_manage_metadata');
  const { body } = await turnOn();
  assert.deepEqual([body.on, body.page, body.model, body.manual], [true, 'Laila Shoes', 'gemini-helium', false]);
  assert.ok(sent.some(s => s.path === 'me/subscribed_apps'));
  assert.ok(!JSON.stringify(body).includes('cle-'));
  await act('POST', { action: 'off' });
  refuse = () => ({ code: 190, message: 'expired' });
  const r = await turnOn();
  assert.equal(r.body.code, 'FB_TOKEN');
  assert.equal((await act('GET')).body.on, false);
  delete process.env.META_PAGE_TOKEN;
  assert.deepEqual((await act('GET')).body, { ready: false, on: false });
});

test('clé limitée aux messages : acceptée sans rien demander de plus ; clé inutilisable : refusée', async () => {
  const { body } = await turnOn();
  assert.deepEqual([body.on, body.page, body.manual], [true, 'Facebook', true]);
  assert.deepEqual(sent.map(s => s.path), ['app', 'debug_token']);
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
  await act('POST', { action: 'off' });
  for (const [bad, code] of [[{ is_valid: false }, 'FB_TOKEN'], [{ scopes: [] }, 'FB_RIGHTS'], [{ profile_id: undefined }, 'FB_RIGHTS']]) {
    key = { is_valid: true, profile_id: PAGE, scopes: ['pages_messaging'], ...bad };
    const res = await turnOn();
    assert.deepEqual([res.code, res.body.code], [502, code]);
  }
  assert.equal((await act('GET')).body.on, false);
});

test('première réponse : se présente comme automatique, une seule fois', async () => {
  await turnOn();
  await receive(event('سلام'));
  assert.match(messages()[0].text, /^🤖 .*Assistant automatique\nمرحبا$/);
  await receive(event('شحال؟'));
  assert.equal(messages()[1].text, 'مرحبا');
  const history = sent.filter(s => s.path === 'ai').at(-1).body.contents;
  assert.deepEqual(history.map(h => [h.role, h.parts[0].text]), [['user', 'سلام'], ['model', 'مرحبا'], ['user', 'شحال؟']]);
});

test('plusieurs petits messages ou un double envoi de Meta : une seule réponse', async () => {
  await turnOn();
  const a = event('سلام'), b = event('كاين 38؟');
  const first = await save(wrap([a])), second = await save(wrap([b])), again = await save(wrap([a, b]));
  assert.equal(again.size, 0);
  await Promise.all([replyAll(first, 0), replyAll(second, 0)]);
  assert.equal(messages().length, 1);
  assert.equal(db.chat_messages.filter(m => m.role === 'user').length, 2);
});

test('elle réécrit pendant la réponse : l’ancienne réponse n’est pas envoyée', async () => {
  await turnOn();
  let next;
  onAnswer = async () => { onAnswer = null; next = await save(wrap([event('لا، 39')])); };
  await receive(event('38'));
  assert.equal(messages().length, 0);
  await replyAll(next, 0);
  assert.equal(messages().length, 1);
});

test('photos et formulaire : liens et images de la boutique', async () => {
  await turnOn();
  say = { show: [{ product_id: 1, color_id: 11 }] };
  await receive(event('وريلي'));
  let el = messages()[1].attachment.payload.elements[0];
  assert.equal(el.image_url, 'https://lailashoes.com/api/share?photo=11');
  assert.equal(el.buttons[0].url, 'https://lailashoes.com/product/1?color=11');
  assert.match(el.subtitle, /^\u200E.* · \u200E4500 DA \(كانت \u200E5000 DA\)$/);
  say = { action: 'form', product_id: 1, color_id: 11, size: '38' };
  await receive(event('نشريها'));
  el = messages().at(-1).attachment.payload.elements[0];
  assert.equal(el.default_action.url, 'https://lailashoes.com/product/1?color=11&size=38');
  assert.match(db.chat_messages.at(-1).content, /رابط الفورم/);
  // Images refusées par Meta : le lien part quand même.
  refuse = c => (c.body?.message?.attachment ? { code: 100, message: 'image' } : null);
  await receive(event('عاودي'));
  assert.match(messages().at(-1).text, /product\/1\?color=11&size=38/);
});

test('réclamation : la boutique est prévenue et l’assistant se tait, jusqu’à la reprise', async () => {
  await turnOn();
  say = { reply: 'صاحب المحل راح يجاوبك', action: 'human' };
  await receive(event('وين راه الطلب تاعي؟'));
  assert.equal(chat().needs_human, true);
  assert.match(tg[0].text, /وين راه الطلب تاعي؟/);
  await receive(event('ألو؟'));
  assert.deepEqual([messages().length, tg.length], [1, 1]);
  const { chats } = (await act('GET')).body;
  assert.deepEqual([chats[0].needs_human, chats[0].last], [true, 'ألو؟']);
  say = {};
  await act('POST', { action: 'resume', chat: chats[0].id });
  await receive(event('سلام'));
  assert.equal(messages().length, 2);
});

test('quelqu’un de la boutique répond : l’assistant lui laisse la conversation', async () => {
  await turnOn();
  await receive(event('سلام'));
  await receive(echo('مرحبا', { metadata: 'laila-assistant' }), echo('مرحبا', { app_id: 42 })); // nos propres copies
  assert.equal(chat().paused_until, undefined);
  onAnswer = () => save(wrap([echo('أنا نجاوبك')]));
  await receive(event('شحال؟'));
  assert.equal(messages().length, 1);
  assert.ok(new Date(chat().paused_until) > new Date());
  await save(wrap([echo('كاين')], 'standby'));
  assert.equal(db.chat_messages.at(-1).role, 'human');
  assert.equal((await save(wrap([event('x')], 'standby'))).size, 0);
});

test('panne de l’IA ou limite atteinte : un mot d’attente et une alerte, pas de silence', async () => {
  await turnOn();
  say = 'down';
  await receive(event('سلام'));
  assert.match(messages()[0].text, /صاحب المحل/);
  assert.equal(tg.length, 1);
  await act('POST', { action: 'resume', chat: chat().id });
  say = {}; refuse = c => (c.body?.message ? { code: 551, message: 'indisponible' } : null);
  await receive(event('سلام'));
  assert.equal(tg.length, 2);
  assert.ok(!logs.join().includes('cle-') && !logs.join().includes('سلام'));
});

test('conversation supprimée à la demande, et délai de 30 jours tenu même éteint', async () => {
  await turnOn();
  await receive(event('سلام'));
  const id = chat().id;
  for (const bad of ['', '900', undefined]) assert.equal((await act('POST', { action: 'delete', chat: bad })).code, 400);
  assert.notEqual((await act('POST', { action: 'delete', chat: id }, false)).code, 200);
  assert.equal(db.chats.length, 1);
  assert.deepEqual((await act('POST', { action: 'delete', chat: id })).body.chats, []);
  assert.equal(db.chat_messages.length, 0);
  assert.ok(!JSON.stringify(db.admin_events).includes(id));
  await receive(event('سلام'));
  await act('POST', { action: 'off' });
  for (const m of [...db.chat_messages, ...db.chats]) m.created_at = m.updated_at = '2026-01-01T00:00:00Z';
  await receive(event('ألو'));
  assert.deepEqual([db.chats.length, db.chat_messages.length], [0, 0]);
});

test('autre page, accusés de lecture, photo seule, anciens messages', async () => {
  await turnOn();
  assert.equal((await save(wrap([event('x')], 'messaging', '999'))).size, 0);
  assert.equal((await save(wrap([{ sender: { id: AMINA }, read: {} }, event(undefined, { mid: undefined })]))).size, 0);
  assert.equal((await save({ object: 'instagram', entry: [] })).size, 0);
  await receive(event(undefined, { attachments: [{ type: 'image', payload: { url: 'https://x/secret' } }] }));
  assert.equal(db.chat_messages[0].content, '[أُرسل: صورة]');
  db.chat_messages.push({ id: 90, mid: 'vieux', chat_id: 'messenger:1', role: 'user', content: 'x', created_at: '2026-01-01T00:00:00Z' });
  db.chats.push({ id: 'messenger:1', updated_at: '2026-01-01T00:00:00Z' });
  await act('GET');
  assert.ok(!db.chats.some(c => c.id === 'messenger:1') && !db.chat_messages.some(m => m.mid === 'vieux'));
});
