import { test, mock, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const admin = (await import('../api/assistant.js')).default;
const { GET, POST } = await import('../api/messenger.js');
const { pieces, renewToken, save, replyAll } = await import('../api/_utils/messenger.js');

const realFetch = globalThis.fetch;
let sent, tg, say, refuse, logs, me, valid, n = 0;
const SHOP = '1784', AMINA = '900', DAY = 86_400_000;
const event = (text, o = {}) => ({ sender: { id: AMINA }, recipient: { id: SHOP }, timestamp: 1, message: { mid: `m${++n}`, text, ...o } });
const echo = (text, o = {}) => ({ sender: { id: SHOP }, recipient: { id: AMINA }, message: { mid: `m${++n}`, text, is_echo: true, ...o } });
const wrap = (events, id = SHOP) => ({ object: 'instagram', entry: [{ id, time: 1, messaging: events }] });
const receive = async (...events) => replyAll(await save(wrap(events)), 0);
const act = async (method, body, type = 'instagram') => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await admin({ method, query: { type }, body, headers: { authorization: 'Bearer t' } }, res);
  return res;
};
const turnOn = type => act('POST', { action: 'on', model: 'gemini-helium' }, type);
const messages = () => sent.filter(s => s.path === 'me/messages' && s.body.message).map(s => s.body.message);
const chat = () => db.chats.find(c => c.id === `instagram:${AMINA}`);
const age = days => { const r = db.channel_tokens[0]; r.refreshed_at = new Date(Date.now() - days * DAY).toISOString(); r.expires_at = new Date(Date.now() + (60 - days) * DAY).toISOString(); };

beforeEach(() => {
  seed(); sent = []; tg = []; say = {}; refuse = null; logs = []; me = { user_id: SHOP, username: 'laila_shoes22', id: '55' }; valid = 'cle-insta';
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  Object.assign(process.env, {
    ADMIN_EMAILS: 'boss@shop.dz', META_APP_SECRET: 'cle-app', META_PAGE_TOKEN: 'cle-page', INSTAGRAM_APP_SECRET: 'cle-app-insta', INSTAGRAM_TOKEN: 'cle-insta',
    GEMINI_API_KEY: 'cle-gemini', TELEGRAM_BOT_TOKEN: `123456789:${'A'.repeat(35)}`,
  });
  db.admin_events.push({ id: 1, action: 'telegram.link', created_at: '2026-01-01', detail: { chat_id: 77, lang: 'ar' } });
  mock.method(console, 'error', (...a) => logs.push(a.map(String).join(' ')));
  globalThis.fetch = async (url, o) => {
    const u = new URL(url);
    if (u.host === 'api.telegram.org') { tg.push(JSON.parse(o.body)); return Response.json({ ok: true, result: {} }); }
    if (u.host.endsWith('googleapis.com')) {
      sent.push({ path: 'ai', body: JSON.parse(o.body) });
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ reply: 'مرحبا', action: 'none', product_id: 0, color_id: 0, size: '', show: [], ...say }) }] } }] });
    }
    if (u.host === 'graph.facebook.com') {
      const path = u.pathname.replace(/^\/v[\d.]+\//, '');
      return Response.json({ app: { id: '42' }, debug_token: { data: { is_valid: true, profile_id: '500', scopes: ['pages_messaging'] } } }[path]);
    }
    assert.equal(u.host, 'graph.instagram.com');
    assert.equal(o.headers.authorization, `Bearer ${valid}`);
    const call = { path: u.pathname.replace(/^\/(v[\d.]+\/)?/, ''), query: u.searchParams, body: o.body && JSON.parse(o.body) };
    sent.push(call);
    const bad = refuse?.(call);
    if (bad) return Response.json({ error: bad }, { status: 400 });
    if (call.path === 'refresh_access_token') { valid = 'cle-neuve'; return Response.json({ access_token: valid, token_type: 'bearer', expires_in: 5_184_000 }); }
    return Response.json(call.path === 'me' ? me : { message_id: `b${++n}`, success: true });
  };
});
after(() => { globalThis.fetch = realFetch; });

test('chaque application Meta a son mot et sa signature', async () => {
  const a = (await act('GET')).body, b = (await act('GET', null, 'messenger')).body;
  assert.equal(a.webhook, b.webhook);
  assert.notEqual(a.word, b.word);
  for (const { word } of [a, b]) assert.equal(GET(new Request(`https://x/?hub.mode=subscribe&hub.verify_token=${word}&hub.challenge=1`)).status, 200);
  await turnOn();
  const raw = JSON.stringify(wrap([event('Salam')]));
  const send = key => POST(new Request('https://x/', { method: 'POST', body: raw, headers: { 'x-hub-signature-256': `sha256=${crypto.createHmac('sha256', key).update(raw).digest('hex')}` } }));
  assert.equal((await send('autre')).status, 403);
  assert.match(logs.at(-1), /signature refusée/);
  assert.equal((await send('cle-app')).status, 200); // l'application Messenger ne peut pas parler au nom d'Instagram
  assert.equal(db.chat_messages.length, 0);
  mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal((await send('cle-app-insta')).status, 200);
  mock.timers.reset();
  assert.equal(db.chat_messages[0].chat_id, `instagram:${AMINA}`);
});

test('allumage : bon compte, sans montrer les clés, et sans toucher à Messenger', async () => {
  me = { data: [me] };
  const { body } = await turnOn();
  assert.deepEqual([body.on, body.page], [true, '@laila_shoes22']);
  assert.ok(sent.some(s => s.path === `${SHOP}/subscribed_apps` && /message_echoes/.test(s.query.get('subscribed_fields'))));
  assert.equal((await act('GET', null, 'messenger')).body.on, false);
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
  assert.deepEqual(Object.keys(sent.find(s => s.path === 'me/messages').body), ['recipient', 'message']);
  assert.ok(!JSON.stringify([body, db]).includes('cle-') && !logs.join().includes('cle-'));
  assert.equal((await save(wrap([event('x')], '55'))).size, 0); // « id » n'est pas le numéro du compte
  await act('POST', { action: 'off' });
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
  await turnOn('messenger');
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
});

test('copies refusées par Meta : l’essentiel est quand même abonné ; mauvaise clé : rien n’est allumé', async () => {
  refuse = c => (/echoes/.test(c.query?.get('subscribed_fields')) ? { code: 100, message: 'droit' } : null);
  assert.equal((await turnOn()).body.on, true);
  await act('POST', { action: 'off' });
  refuse = () => ({ code: 190, message: 'expired' });
  assert.equal((await turnOn()).body.code, 'IG_TOKEN');
  refuse = null; me = { username: 'x' };
  assert.equal((await turnOn()).body.code, 'IG_RIGHTS');
  assert.equal((await act('GET')).body.on, false);
  delete process.env.INSTAGRAM_TOKEN;
  assert.deepEqual((await act('GET')).body, { ready: false, on: false });
  assert.equal((await act('GET', null, 'messenger')).body.ready, true);
});

test('nos propres copies ne font pas taire l’assistant, même arrivées avant l’enregistrement', async () => {
  await turnOn();
  await receive(event('سلام'));
  const own = db.chat_messages.at(-1).mid;
  await receive(echo('مرحبا', { mid: own }));
  await receive(echo('🤖 المساعد الآلي · Assistant automatique\nمرحبا')); // autre numéro, même texte
  assert.equal(chat().paused_until, undefined);
  const early = await save(wrap([echo('قريب', { mid: 'tot' })]));
  assert.equal(chat().paused_until, undefined);
  db.chat_messages.push({ id: 99, mid: 'tot', chat_id: chat().id, role: 'assistant', content: 'قريب', created_at: new Date().toISOString() });
  await replyAll(early, 0);
  assert.equal(chat().paused_until, undefined);
  say = { show: [{ product_id: 1, color_id: 11 }] };
  await receive(event('وريلي'));
  await receive(echo(undefined, { attachments: [{ type: 'template' }] }));
  assert.equal(chat().paused_until, undefined);
  assert.ok(!db.chat_messages.some(m => m.role === 'human'));
});

test('une vraie réponse de la boutique : l’assistant se tait', async () => {
  await turnOn();
  await receive(event('سلام'));
  await receive(echo('أنا نجاوبك'));
  assert.ok(new Date(chat().paused_until) > new Date());
  assert.equal(db.chat_messages.at(-1).role, 'human');
  await receive(event('شحال؟'));
  assert.equal(messages().length, 1);
});

test('longue réponse arabe : coupée sous 1000 octets, sans rien perdre', async () => {
  await turnOn();
  const reply = `${'مرحبا بيك في المحل '.repeat(70)}https://lailashoes.com/shop`.trim();
  say = { reply };
  await receive(event('سلام'));
  const texts = messages().map(m => m.text);
  assert.ok(texts.length > 2 && texts.every(t => Buffer.byteLength(t) <= 1000));
  assert.equal(texts.join(' ').split('\n')[1], reply);
  assert.match(texts.at(-1), /https:\/\/lailashoes\.com\/shop$/);
  assert.ok(pieces('🌸'.repeat(600)).every(p => Buffer.byteLength(p) <= 1000 && !p.includes('\uFFFD')));
});

test('formulaire en texte, photos en fiches', async () => {
  await turnOn();
  say = { action: 'form', product_id: 1, color_id: 11, size: '38' };
  await receive(event('نشريها'));
  assert.match(messages().at(-1).text, /\nhttps:\/\/lailashoes\.com\/product\/1\?color=11&size=38$/);
  assert.match(db.chat_messages.at(-1).content, /رابط الفورم/);
  await receive(echo(messages().at(-1).text)); // copie du lien, sous un autre numéro
  assert.equal(chat().paused_until, undefined);
  say = { show: [{ product_id: 1, color_id: 11 }] };
  await receive(event('وريلي'));
  const { payload } = messages().at(-1).attachment;
  assert.deepEqual(Object.keys(payload), ['template_type', 'elements']);
  refuse = c => (c.body?.message?.attachment ? { code: 100, message: 'image' } : null);
  await receive(event('عاودي'));
  assert.match(messages().at(-1).text, /product\/1\?color=11/);
});

test('story, publication partagée, message retiré', async () => {
  await turnOn();
  await receive(event('شحال؟', { reply_to: { story: { id: '1', url: 'https://x' } } }));
  assert.equal(db.chat_messages[0].content, '[رد على قصة]\nشحال؟');
  const shared = event(undefined, { attachments: [{ type: 'ig_reel', payload: { url: 'https://x' } }] });
  await receive(shared);
  assert.ok(db.chat_messages.some(m => m.content === '[أُرسل: منشور]'));
  assert.equal((await save(wrap([event(undefined, { attachments: [{ type: 'story_mention' }] })]))).size, 0);
  await receive({ ...shared, message: { mid: shared.message.mid, is_deleted: true } });
  assert.ok(!db.chat_messages.some(m => m.mid === shared.message.mid));
});

test('alerte et conversations : chaque messagerie garde les siennes', async () => {
  await turnOn();
  say = { action: 'human' };
  await receive(event('وين الطلب؟'));
  assert.match(tg[0].text, /Instagram/);
  assert.match(JSON.stringify(tg[0]), /instagram\.com\/direct/);
  db.chats.push({ id: 'messenger:1', updated_at: new Date().toISOString() });
  assert.deepEqual((await act('GET')).body.chats.map(c => c.id), [`instagram:${AMINA}`]);
  assert.deepEqual((await act('GET', null, 'messenger')).body.chats.map(c => c.id), ['messenger:1']);
  for (const action of ['delete', 'resume']) assert.equal((await act('POST', { action, chat: 'messenger:1' })).code, 400);
  assert.deepEqual((await act('POST', { action: 'delete', chat: `instagram:${AMINA}` })).body.chats, []);
  assert.equal(db.chats.length, 1);
});

test('clé de 60 jours : renouvelée une fois par semaine, chiffrée, puis utilisée', async () => {
  await turnOn();
  await renewToken();
  assert.ok(!sent.some(s => s.path === 'refresh_access_token'));
  age(8);
  await receive(event('سلام'));
  assert.equal(sent.filter(s => s.path === 'refresh_access_token').length, 1);
  await receive(event('شحال؟')); // fetch vérifie que la nouvelle clé est bien employée
  assert.equal(messages().length, 2);
  assert.ok(!JSON.stringify(db.channel_tokens).includes('cle-'));
  valid = process.env.INSTAGRAM_TOKEN = 'cle-refaite'; // changée dans Vercel : la nouvelle gagne
  await receive(event('ألو'));
  assert.equal(messages().length, 3);
});

test('renouvellement impossible : prévenu à temps, un essai par jour, l’assistant continue', async () => {
  await turnOn();
  refuse = c => (c.path === 'refresh_access_token' ? { code: 1, message: 'panne' } : null);
  age(8); await renewToken();
  assert.equal(tg.length, 0); // encore 52 jours
  state.hits = {}; age(40);
  await renewToken(); await renewToken();
  assert.equal(tg.length, 1);
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
  assert.ok(!logs.join().includes('cle-'));
});

test('table absente : Instagram marche avec la clé de Vercel, Messenger n’est pas touché', async () => {
  await turnOn();
  const from = fake.from;
  const broken = mock.method(fake, 'from', t => { if (t === 'channel_tokens') throw new Error('absente'); return from(t); });
  await receive(event('سلام'));
  assert.equal(messages().length, 1);
  assert.equal((await act('GET', null, 'messenger')).code, 200);
  broken.mock.restore();
});
