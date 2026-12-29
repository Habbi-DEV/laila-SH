import crypto from 'node:crypto';
import supabase from './db-client.js';
import { HttpError, SITE } from './http.js';
import { rateLimit } from './limit.js';
import { answer, MODELS } from './assistant.js';
import { notifyText } from './telegram.js';

// Réponses automatiques sur la page Facebook. Éteint tant que l'administrateur ne l'allume pas.
const GRAPH = 'https://graph.facebook.com/v27.0';
const OURS = 'laila-assistant'; // marque nos messages : Meta nous les renvoie en copie
const HOUR = 3_600_000, DAY = 24 * HOUR;
const HUMAN_PAUSE = 12 * HOUR, KEEP = 30 * DAY;
const INBOX = 'https://business.facebook.com/latest/inbox';
const SORRY = 'لحظة برك 🌸 راح يجاوبك صاحب المحل هنا.';
const HELLO = '🤖 المساعد الآلي · Assistant automatique\n';

const secret = () => String(process.env.META_APP_SECRET || '').trim();
const token = () => String(process.env.META_PAGE_TOKEN || '').trim();
const sign = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const later = ms => new Date(Date.now() + ms).toISOString();
const run = async q => { const { data, error } = await q; if (error) throw error; return data; };

// Mot de vérification à recopier chez Meta : tiré de la clé secrète, rien de plus à configurer.
const verifyWord = () => sign(secret(), 'laila-webhook').slice(0, 32);
export const goodWord = word => !!secret() && same(String(word || ''), verifyWord());
export const goodSignature = (raw, header) => !!secret() && same(String(header || ''), `sha256=${sign(secret(), raw)}`);

// Les erreurs ne citent jamais la clé.
async function graph(method, path, body, key = token()) {
  const proof = sign(secret(), key);
  let res, data;
  try {
    res = await fetch(`${GRAPH}/${path}${path.includes('?') ? '&' : '?'}appsecret_proof=${proof}`, {
      method, signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    data = await res.json();
  } catch (err) {
    throw new HttpError(502, 'Facebook ne répond pas. Réessayez dans un instant.', { code: 'FB_DOWN', reason: err?.name });
  }
  if (res.ok && !data?.error) return data;
  const e = data?.error || {};
  console.error('messenger', path.split('?')[0], res.status, e.code, e.error_subcode, e.message);
  if (e.code === 190) throw new HttpError(502, 'Facebook refuse la clé de la page. Vérifiez META_PAGE_TOKEN dans Vercel.', { code: 'FB_TOKEN' });
  throw new HttpError(502, 'Facebook a refusé la demande.', { code: 'FB_REFUSED', reason: String(e.message || res.status).slice(0, 200) });
}

// Le dernier événement fait foi : allumé avec tel modèle, ou éteint.
export async function activeBot() {
  if (!secret() || !token()) return null;
  const [last] = await run(supabase.from('admin_events').select('*').in('action', ['messenger.on', 'messenger.off'])
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1));
  return last?.action === 'messenger.on' ? last.detail : null;
}

// Vérifie la clé, abonne la page aux messages et rend ce qu'il faut garder.
export async function connect(model) {
  if (!secret() || !token()) throw new HttpError(503, 'META_PAGE_TOKEN ou META_APP_SECRET manque dans Vercel.', { code: 'FB_KEYS' });
  if (!Object.hasOwn(MODELS, model) || !process.env[MODELS[model].by === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY']) throw new HttpError(400, 'Modèle inconnu.');
  const app = await graph('GET', 'app');
  // La clé dit elle-même à quelle page elle sert et ce qu'elle permet : seul pages_messaging est indispensable.
  const { data: info } = await graph('GET', `debug_token?input_token=${encodeURIComponent(token())}`, null, `${app.id}|${secret()}`);
  if (!info?.is_valid) throw new HttpError(502, 'Facebook refuse la clé de la page. Vérifiez META_PAGE_TOKEN dans Vercel.', { code: 'FB_TOKEN' });
  const can = right => !!info.scopes?.includes(right);
  if (!info.profile_id || !can('pages_messaging')) throw new HttpError(502, 'Cette clé ne permet pas de répondre au nom de la page.', { code: 'FB_RIGHTS' });
  const page = can('pages_read_engagement') ? await graph('GET', 'me?fields=name').catch(() => null) : null;
  // Sans pages_manage_metadata, l'abonnement de la page se fait à la main chez Meta.
  const manual = !can('pages_manage_metadata');
  if (!manual) await graph('POST', 'me/subscribed_apps', { subscribed_fields: ['messages', 'message_echoes', 'messaging_postbacks'] });
  return { model, page_id: String(info.profile_id), name: String(page?.name || 'Facebook').slice(0, 80), app_id: String(app.id), manual };
}

const forget = async () => {
  const limit = new Date(Date.now() - KEEP).toISOString();
  await run(supabase.from('chat_messages').delete().lt('created_at', limit));
  await run(supabase.from('chats').delete().lt('updated_at', limit));
};

export async function messengerStatus() {
  if (!secret() || !token()) return { ready: false, on: false };
  await forget();
  const [bot, chats] = await Promise.all([activeBot(), run(supabase.from('chats').select('*').order('updated_at', { ascending: false }).limit(20))]);
  const messages = chats.length ? await run(supabase.from('chat_messages').select('chat_id,role,content,created_at').in('chat_id', chats.map(c => c.id)).order('id', { ascending: false }).limit(300)) : [];
  return {
    ready: true, on: !!bot, page: bot?.name || null, manual: !!bot?.manual, model: bot?.model || null,
    webhook: `${SITE}/api/messenger`, word: verifyWord(),
    chats: chats.map(c => ({
      id: c.id, needs_human: c.needs_human, paused: isPaused(c), updated_at: c.updated_at,
      last: messages.find(m => m.chat_id === c.id && m.role === 'user')?.content.slice(0, 120) || '',
    })),
  };
}

const isPaused = c => !!c?.paused_until && new Date(c.paused_until) > new Date();
export const resumeChat = id => run(supabase.from('chats').update({ needs_human: false, paused_until: null }).eq('id', id));

// À la demande d'une cliente : sa conversation disparaît de notre base.
export async function deleteChat(id) {
  await run(supabase.from('chat_messages').delete().eq('chat_id', id));
  await run(supabase.from('chats').delete().eq('id', id));
}

const SENT = { image: 'صورة', audio: 'رسالة صوتية', video: 'فيديو', sticker: 'ملصق' };
const contentOf = e => {
  const m = e.message || {};
  const files = (m.attachments || []).map(a => `[أُرسل: ${SENT[a.type] || 'مرفق'}]`);
  return [m.text || e.postback?.title, ...files].filter(Boolean).join('\n').trim().slice(0, 1500);
};

// Enregistre les messages reçus. Rend, pour chaque conversation, le dernier message qui attend une réponse.
export async function save(payload) {
  const waiting = new Map();
  if (payload?.object !== 'page') return waiting;
  await forget(); // même assistant éteint : le délai annoncé aux clientes tient toujours
  const bot = await activeBot();
  if (!bot) return waiting;
  const events = (payload.entry || []).filter(x => String(x.id) === bot.page_id)
    // « standby » : un autre outil tient la conversation, on n'y lit que les réponses humaines.
    .flatMap(x => [...(x.messaging || []), ...(x.standby || []).filter(e => e.message?.is_echo)]);
  for (const e of events) {
    const echo = !!e.message?.is_echo, mid = e.message?.mid || e.postback?.mid, text = contentOf(e);
    const person = String((echo ? e.recipient : e.sender)?.id || '');
    if (!mid || !text || !/^\d+$/.test(person)) continue;
    if (echo && (e.message.metadata === OURS || (bot.app_id && String(e.message.app_id) === bot.app_id))) continue;
    const chat = `messenger:${person}`;
    // Une personne de la boutique a répondu : l'assistant lui laisse la conversation.
    await run(supabase.from('chats').upsert({ id: chat, updated_at: new Date().toISOString(), ...(echo ? { needs_human: false, paused_until: later(HUMAN_PAUSE) } : {}) }, { onConflict: 'id' }));
    const added = await run(supabase.from('chat_messages').upsert({ mid, chat_id: chat, role: echo ? 'human' : 'user', content: text }, { onConflict: 'mid', ignoreDuplicates: true }).select('id'));
    if (echo) waiting.delete(chat);
    else if (added.length) waiting.set(chat, mid);
  }
  return waiting;
}

const post = (chat, body) => graph('POST', 'me/messages', { recipient: { id: chat.split(':')[1] }, ...body });
async function send(chat, message, content) {
  const { message_id } = await post(chat, { messaging_type: 'RESPONSE', message: { ...message, metadata: OURS } });
  await run(supabase.from('chat_messages').upsert({ mid: message_id || crypto.randomUUID(), chat_id: chat, role: 'assistant', content }, { onConflict: 'mid', ignoreDuplicates: true }));
}

// \u200E garde les chiffres dans l'ordre au milieu du texte arabe.
const money = n => `\u200E${Math.round(Number(n))} DA`;
const element = (card, subtitle, button) => {
  const url = `${SITE}${card.path}`;
  return {
    title: card.name.slice(0, 80), subtitle: `\u200E${subtitle}`.slice(0, 80), image_url: `${SITE}/api/share?photo=${card.id}`,
    default_action: { type: 'web_url', url }, buttons: [{ type: 'web_url', url, title: button }],
  };
};
const cards = r => (r.form ? [element(r.form, `${r.form.color} · ${r.form.size} · ${money(r.form.price)}`, 'عمري الفورم')]
  : r.photos.map(p => element(p, `${p.color} · ${money(p.price)}${p.old_price ? ` (كانت ${money(p.old_price)})` : ''}`, 'شوفي المنتج')));

async function sendCards(chat, r) {
  const elements = cards(r);
  if (!elements.length) return;
  try {
    await send(chat, { attachment: { type: 'template', payload: { template_type: 'generic', image_aspect_ratio: 'square', elements } } }, r.note);
  } catch (err) {
    if (err.extra?.code !== 'FB_REFUSED') throw err;
    await send(chat, { text: elements.map(e => `${e.title}\n${e.subtitle}\n${e.default_action.url}`).join('\n\n') }, r.note); // sans images plutôt que rien
  }
}

async function handOver(chat, last) {
  await run(supabase.from('chats').update({ needs_human: true, paused_until: later(DAY) }).eq('id', chat));
  await notifyText((lang, t) => `🙋‍♀️ ${t('Une cliente attend votre réponse sur Messenger', 'زبونة تنتظر ردك في Messenger')}\n\n« ${last.slice(0, 300)} »`, { fr: 'Ouvrir la messagerie', ar: 'فتح الرسائل', url: INBOX });
}

async function reply(chat, mid, wait) {
  const latest = async () => {
    const [[state], list, bot] = await Promise.all([
      run(supabase.from('chats').select('*').eq('id', chat)),
      run(supabase.from('chat_messages').select('*').eq('chat_id', chat).order('id', { ascending: false }).limit(30)), activeBot(),
    ]);
    return bot && state && !isPaused(state) && list[0]?.mid === mid ? { bot, list: list.reverse() } : null;
  };
  // Une cliente écrit souvent en plusieurs petits messages : on répond une fois, au dernier.
  await new Promise(r => setTimeout(r, wait));
  const now = await latest();
  if (!now) return;
  const last = now.list.at(-1).content;
  let r;
  try {
    await rateLimit(`messenger:${chat}`, 40, 86_400);
    await rateLimit('messenger', 500, 86_400);
    await post(chat, { sender_action: 'typing_on' }).catch(() => {});
    const history = now.list.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
    while (history[0].role === 'assistant') history.shift();
    r = await answer(history, now.bot.model);
  } catch (err) {
    console.error('messenger answer', err.extra?.code || err.message);
    r = { reply: '', form: null, photos: [], note: '', human: true };
  }
  if (!await latest()) return; // elle a réécrit, ou quelqu'un a répondu entre-temps
  const text = r.reply || SORRY;
  try {
    await send(chat, { text: now.list.some(m => m.role === 'assistant') ? text : HELLO + text }, text);
    await sendCards(chat, r);
  } catch (err) {
    console.error('messenger send', err.extra?.code || err.message);
    r.human = true;
  }
  if (r.human) await handOver(chat, last);
}

export const replyAll = (waiting, wait = 4000) =>
  Promise.all([...waiting].map(([chat, mid]) => reply(chat, mid, wait).catch(err => console.error('messenger', err))));
