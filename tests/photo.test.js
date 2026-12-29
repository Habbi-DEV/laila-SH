import { test, mock, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import fake, { db, state, seed } from './fake-db.js';

mock.module('../api/_utils/db-client.js', { defaultExport: fake });
const admin = (await import('../api/assistant.js')).default;
const { save, replyAll } = await import('../api/_utils/messenger.js');

const realFetch = globalThis.fetch;
const image = await sharp({ create: { width: 1500, height: 900, channels: 3, background: '#a33' } }).png().toBuffer();
const CDN = 'https://scontent.xx.fbcdn.net/v/photo-privee.jpg';
let seen, compared, asked, opened, sent, logs, say, media, onCompare, n = 0;
const event = (text, attachments, o = {}) => ({ sender: { id: '900' }, recipient: { id: '500' }, message: { mid: `m${++n}`, text, attachments, ...o } });
const picture = (url = CDN, o = {}) => [{ type: 'image', payload: { url, ...o } }];
const wrap = (events, object = 'page') => ({ object, entry: [{ id: '500', messaging: events }] });
const receive = async (...events) => replyAll(await save(wrap(events)), 0);
const call = async (body, type) => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await admin({ method: 'POST', query: { type }, body, headers: { authorization: 'Bearer t' } }, res);
  return res;
};
const google = o => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(o) }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 10 } });
const user = () => db.chat_messages.filter(m => m.role === 'user').at(-1);

beforeEach(async () => {
  seed(); seen = { shows_model: true, color_ids: [11] }; compared = []; asked = []; opened = []; sent = []; logs = []; say = {}; media = 'image/png'; onCompare = null;
  state.user = { id: 'a', email: 'boss@shop.dz', email_confirmed_at: 'x' };
  Object.assign(process.env, { ADMIN_EMAILS: 'boss@shop.dz', META_APP_SECRET: 'x', META_PAGE_TOKEN: 'y', INSTAGRAM_APP_SECRET: 'z', INSTAGRAM_TOKEN: 'w', GEMINI_API_KEY: 'k' });
  mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  for (const ch of ['messenger', 'instagram']) db.admin_events.push({ id: ch, action: `${ch}.on`, created_at: '2026-01-01', detail: { model: 'gemini-helium', page_id: '500' } });
  globalThis.fetch = async (url, o) => {
    const u = new URL(url);
    if (u.host.endsWith('googleapis.com')) {
      const body = JSON.parse(o.body);
      if (!body.contents.some(c => c.parts.some(p => p.inlineData))) { asked.push(body); return google({ reply: 'هل تقصدين هذا؟', action: 'none', product_id: 0, color_id: 0, size: '', show: [], ...say }); }
      compared.push(body); await onCompare?.();
      return seen === 'down' ? new Response('{}', { status: 400 }) : google(seen);
    }
    if (u.host.startsWith('graph.')) { sent.push(JSON.parse(o.body)); return Response.json({ message_id: `b${++n}` }); }
    opened.push(u.href);
    return new Response(image, { headers: { 'content-type': u.host === 'lailashoes.com' ? 'image/png' : media } });
  };
});
after(() => { globalThis.fetch = realFetch; });

for (const object of ['page', 'instagram']) test(`${object} : photo comparée aux articles actifs, puis réponse avec le modèle trouvé`, async () => {
  say = { show: [{ product_id: 1, color_id: 11 }] };
  await replyAll(await save(wrap([event('شحال هذا؟', picture())], object)), 0);
  assert.equal(user().content, 'شحال هذا؟\n[أُرسل: صورة]\n[الصورة تشبه: Escarpin Noir (product_id 1, color_id 11)]');
  const { parts } = compared[0].contents[0];
  assert.equal(parts.filter(p => p.inlineData).length, 3); // la sienne et les deux couleurs en ligne, pas le brouillon
  const { width, format } = await sharp(Buffer.from(parts[1].inlineData.data, 'base64')).metadata();
  assert.deepEqual([width, format], [1024, 'jpeg']);
  assert.match(asked[0].contents[0].parts[0].text, /الصورة تشبه: Escarpin/);
  assert.ok(sent.some(s => s.message?.attachment));
  assert.ok(!JSON.stringify(db).includes('fbcdn') && !logs.join().includes('privee'));
});

test('photo puis question juste après : une seule réponse, qui connaît la photo', async () => {
  let next;
  onCompare = async () => { next = replyAll(await save(wrap([event('كاين 38؟')])), 0); await new Promise(r => setTimeout(r, 30)); };
  await receive(event(undefined, picture()));
  await next;
  assert.equal(asked.length, 1);
  const said = JSON.stringify(asked[0].contents);
  assert.ok(said.includes('الصورة تشبه') && said.includes('كاين 38؟') && !said.includes('قيد القراءة'));
});

test('aucun modèle, numéro inventé, photo hors sujet ou panne : rien n’est deviné', async () => {
  for (const [answer, note] of [
    [{ shows_model: true, color_ids: [] }, '\n[لا يوجد في المتجر موديل يشبه الصورة]'], [{ shows_model: true, color_ids: [999, 12] }, '\n[لا يوجد في المتجر موديل يشبه الصورة]'],
    [{ shows_model: false, color_ids: [11] }, '\n[الصورة لا تُظهر موديلًا واضحًا]'], ['down', ''],
  ]) {
    seen = answer;
    await receive(event(undefined, picture()));
    assert.equal(user().content, `[أُرسل: صورة]${note}`);
  }
  assert.equal(asked.length, 4);
});

test('adresse hors de Meta, vidéo, autocollant : jamais ouverts ou jamais comparés', async () => {
  for (const url of ['https://evil.test/a.jpg', 'http://scontent.xx.fbcdn.net/a.jpg', 'https://fbcdn.net.evil.test/a', 'http://169.254.169.254/']) await receive(event(undefined, picture(url)));
  assert.deepEqual(opened, []);
  await receive(event(undefined, picture(CDN, { sticker_id: 369239263222822 })));
  assert.equal(user().content, '[أُرسل: ملصق]');
  media = 'video/mp4';
  await receive(event('شحال؟', undefined, { reply_to: { story: { url: CDN } } }));
  assert.equal(user().content, '[رد على قصة]\nشحال؟');
  assert.equal(compared.length, 0);
});

test('story et publication partagée en photo : comparées aussi', async () => {
  await receive(event('شحال؟', undefined, { reply_to: { story: { url: CDN } } }));
  assert.match(user().content, /^\[رد على قصة\]\nشحال؟\n\[الصورة تشبه/);
  await receive(event(undefined, [{ type: 'ig_post', payload: { url: CDN } }]));
  assert.match(user().content, /^\[أُرسل: منشور\]\n\[الصورة تشبه/);
});

test('conversation tenue par la boutique, ou trop de photos : pas de comparaison', async () => {
  await receive(event(undefined, picture()));
  db.chats[0].paused_until = '2099-01-01T00:00:00Z';
  await receive(event(undefined, picture()));
  assert.equal(compared.length, 1);
  assert.equal(user().content, '[أُرسل: صورة]');
  db.chats[0].paused_until = null;
  for (let i = 0; i < 12; i++) await receive(event(undefined, picture()));
  assert.equal(compared.length, 10);
});

test('page d’essai : même résultat, avec le coût ; fichier illisible refusé', async () => {
  const { code, body } = await call({ model: 'gemini-helium', photo: image.toString('base64') });
  assert.equal(code, 200);
  assert.match(body.note, /Escarpin Noir/);
  assert.ok(body.cost > 0);
  assert.equal((await call({ model: 'gemini-helium', photo: 'cGFzIHVuZSBpbWFnZQ==' })).code, 400);
  state.user = null;
  assert.notEqual((await call({ model: 'gemini-helium', photo: image.toString('base64') })).code, 200);
  assert.equal(compared.length, 1);
});
