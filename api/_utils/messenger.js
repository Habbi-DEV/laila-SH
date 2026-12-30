import crypto from 'node:crypto';
import supabase from './db-client.js';
import { HttpError, SITE } from './http.js';
import { rateLimit } from './limit.js';
import { answer, MODELS } from './assistant.js';
import { notifyText } from './telegram.js';
import { download, readPhoto } from './vision.js';

// Réponses automatiques sur la page Facebook et sur Instagram. Éteintes tant que l'administrateur ne les allume pas.
const CHANNELS = {
  messenger: { object: 'page', host: 'https://graph.facebook.com/v27.0', secret: 'META_APP_SECRET', token: 'META_PAGE_TOKEN', code: 'FB', by: 'Facebook', label: 'Messenger', inbox: 'https://business.facebook.com/latest/inbox' },
  // Connexion Instagram directe, dans une application Meta à part.
  instagram: { object: 'instagram', host: 'https://graph.instagram.com/v27.0', secret: 'INSTAGRAM_APP_SECRET', token: 'INSTAGRAM_TOKEN', code: 'IG', by: 'Instagram', label: 'Instagram', inbox: 'https://www.instagram.com/direct/inbox/' },
};
export const isChannel = name => Object.hasOwn(CHANNELS, name);
const channelOf = chat => chat.split(':')[0];
const OURS = 'laila-assistant'; // marque nos messages : Meta nous les renvoie en copie
const HOUR = 3_600_000, DAY = 24 * HOUR;
const HUMAN_PAUSE = 12 * HOUR, KEEP = 30 * DAY;
const SORRY = 'لحظة برك 🌸 راح يجاوبك صاحب المحل هنا.';
const WAIT = '[الصورة قيد القراءة]'; // remplacé par le résultat de la comparaison
const HELLO = '🤖 المساعد الآلي · Assistant automatique\n';

const secret = (ch = 'messenger') => String(process.env[CHANNELS[ch].secret] || '').trim();
const token = (ch = 'messenger') => String(process.env[CHANNELS[ch].token] || '').trim();
const ready = ch => !!secret(ch) && !!token(ch);
const sign = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const later = ms => new Date(Date.now() + ms).toISOString();
const run = async q => { const { data, error } = await q; if (error) throw error; return data; };

// Mot de vérification à recopier chez Meta : tiré de la clé secrète, rien de plus à configurer.
const verifyWord = ch => sign(secret(ch), 'laila-webhook').slice(0, 32);
export const goodWord = word => Object.keys(CHANNELS).some(ch => !!secret(ch) && same(String(word || ''), verifyWord(ch)));
// Rend les messageries dont la clé a signé ce message : la clé de l'une ne vaut pas pour l'autre.
export const signedBy = (raw, header) => Object.keys(CHANNELS).filter(ch => !!secret(ch) && same(String(header || ''), `sha256=${sign(secret(ch), raw)}`));
export const isFrom = (payload, channels) => channels.some(ch => CHANNELS[ch].object === payload?.object);

// Les erreurs ne citent jamais la clé.
async function graph(ch, method, path, body, key) {
  const c = CHANNELS[ch];
  key ||= await currentToken(ch);
  const url = path.startsWith('https:') ? path : `${c.host}/${path}`;
  const proof = ch === 'messenger' ? `${url.includes('?') ? '&' : '?'}appsecret_proof=${sign(secret(ch), key)}` : '';
  let res, data;
  try {
    res = await fetch(url + proof, {
      method, signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    data = await res.json();
  } catch (err) {
    throw new HttpError(502, `${c.by} ne répond pas. Réessayez dans un instant.`, { code: `${c.code}_DOWN`, reason: err?.name });
  }
  if (res.ok && !data?.error) return data;
  const e = data?.error || {};
  console.error(ch, path.split('?')[0], res.status, e.code, e.error_subcode, e.message);
  if (e.code === 190) throw new HttpError(502, `${c.by} refuse la clé. Vérifiez ${c.token} dans Cloudflare.`, { code: `${c.code}_TOKEN` });
  throw new HttpError(502, `${c.by} a refusé la demande.`, { code: `${c.code}_REFUSED`, reason: String(e.message || res.status).slice(0, 200) });
}

// La clé Instagram expire au bout de 60 jours : on la renouvelle et on garde la nouvelle, chiffrée.
const boxKey = () => crypto.createHash('sha256').update(`laila-token:${secret('instagram')}`).digest();
function lock(text) {
  const iv = crypto.randomBytes(12), box = crypto.createCipheriv('aes-256-gcm', boxKey(), iv);
  return Buffer.concat([iv, box.update(text, 'utf8'), box.final(), box.getAuthTag()]).toString('base64');
}
function unlock(text) {
  const raw = Buffer.from(text, 'base64'), box = crypto.createDecipheriv('aes-256-gcm', boxKey(), raw.subarray(0, 12), { authTagLength: 16 });
  box.setAuthTag(raw.subarray(-16));
  return box.update(raw.subarray(12, -16), undefined, 'utf8') + box.final('utf8');
}
const source = () => sign(secret('instagram'), token('instagram'));
const savedToken = async () => {
  const [row] = await run(supabase.from('channel_tokens').select('*').eq('channel', 'instagram'));
  return row?.source === source() ? { ...row, token: unlock(row.token) } : null; // clé changée dans Cloudflare : la nouvelle gagne
};
async function currentToken(ch) {
  if (ch !== 'instagram') return token(ch);
  const saved = await savedToken().catch(err => { console.error('instagram token', err.message); });
  return saved?.token || token(ch);
}
const keepToken = (value, seconds) => run(supabase.from('channel_tokens').upsert({
  channel: 'instagram', source: source(), token: lock(value), refreshed_at: new Date().toISOString(), expires_at: later(seconds * 1000),
}, { onConflict: 'channel' }));

export async function renewToken() {
  if (!ready('instagram')) return;
  let saved;
  try {
    saved = await savedToken();
    if (!saved) return void await keepToken(token('instagram'), 60 * DAY / 1000);
    if (Date.now() - new Date(saved.refreshed_at) < 7 * DAY) return;
    await rateLimit('instagram-token', 1, 86_400); // un essai par jour, tous serveurs confondus
  } catch (err) {
    if (err.status !== 429) console.error('instagram token', err.message);
    return;
  }
  try {
    const url = `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: saved.token })}`;
    const fresh = await graph('instagram', 'GET', url, null, saved.token);
    if (!fresh.access_token) throw new Error('réponse sans clé');
    await keepToken(fresh.access_token, Number(fresh.expires_in) || 60 * DAY / 1000);
  } catch (err) {
    console.error('instagram token', err.extra?.code || err.message);
    if (err.extra?.code === 'IG_TOKEN' || new Date(saved.expires_at) - Date.now() < 30 * DAY) {
      await notifyText((lang, t) => t('⚠️ La clé Instagram doit être refaite dans Meta, sinon l’assistant ne répondra plus sur Instagram.', '⚠️ يجب إنشاء مفتاح Instagram من جديد في Meta، وإلا يتوقف البوت عن الرد في Instagram.'), { fr: 'Ouvrir l’administration', ar: 'فتح لوحة التحكم', url: `${SITE}/admin/assistant` });
    }
  }
}

// Le dernier événement fait foi : allumé avec tel modèle, ou éteint.
export async function activeBot(ch) {
  if (!ready(ch)) return null;
  const [last] = await run(supabase.from('admin_events').select('*').in('action', [`${ch}.on`, `${ch}.off`])
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1));
  return last?.action === `${ch}.on` ? last.detail : null;
}

// Vérifie la clé, abonne la page aux messages et rend ce qu'il faut garder.
export async function connect(ch, model) {
  const c = CHANNELS[ch];
  if (!ready(ch)) throw new HttpError(503, `${c.token} ou ${c.secret} manque dans Cloudflare.`, { code: `${c.code}_KEYS` });
  if (!Object.hasOwn(MODELS, model) || !process.env[MODELS[model].by === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY']) throw new HttpError(400, 'Modèle inconnu.');
  if (ch === 'instagram') return { model, ...await connectInstagram() };
  const app = await graph(ch, 'GET', 'app');
  // La clé dit elle-même à quelle page elle sert et ce qu'elle permet : seul pages_messaging est indispensable.
  const { data: info } = await graph(ch, 'GET', `debug_token?input_token=${encodeURIComponent(token())}`, null, `${app.id}|${secret()}`);
  if (!info?.is_valid) throw new HttpError(502, 'Facebook refuse la clé de la page. Vérifiez META_PAGE_TOKEN dans Cloudflare.', { code: 'FB_TOKEN' });
  const can = right => !!info.scopes?.includes(right);
  if (!info.profile_id || !can('pages_messaging')) throw new HttpError(502, 'Cette clé ne permet pas de répondre au nom de la page.', { code: 'FB_RIGHTS' });
  const page = can('pages_read_engagement') ? await graph(ch, 'GET', 'me?fields=name').catch(() => null) : null;
  // Sans pages_manage_metadata, l'abonnement de la page se fait à la main chez Meta.
  const manual = !can('pages_manage_metadata');
  if (!manual) await graph(ch, 'POST', 'me/subscribed_apps', { subscribed_fields: ['messages', 'message_echoes', 'messaging_postbacks'] });
  return { model, page_id: String(info.profile_id), name: String(page?.name || 'Facebook').slice(0, 80), app_id: String(app.id), manual };
}

async function connectInstagram() {
  const answer = await graph('instagram', 'GET', 'me?fields=user_id,username');
  const me = answer.data?.[0] || answer;
  if (!/^\d+$/.test(String(me.user_id || ''))) throw new HttpError(502, 'Cette clé ne permet pas de lire le compte Instagram.', { code: 'IG_RIGHTS' });
  const subscribe = fields => graph('instagram', 'POST', `${me.user_id}/subscribed_apps?subscribed_fields=${fields}`);
  // La copie de nos réponses demande parfois un droit de plus : sans elle, on garde l'essentiel.
  await subscribe('messages,messaging_postbacks,message_echoes').catch(err => {
    if (err.extra?.code !== 'IG_REFUSED') throw err;
    return subscribe('messages,messaging_postbacks');
  });
  await renewToken();
  return { page_id: String(me.user_id), name: `@${me.username || 'instagram'}`.slice(0, 80) };
}

const forget = async () => {
  const limit = new Date(Date.now() - KEEP).toISOString();
  await run(supabase.from('chat_messages').delete().lt('created_at', limit));
  await run(supabase.from('chats').delete().lt('updated_at', limit));
};

export async function messengerStatus(ch) {
  if (!ready(ch)) return { ready: false, on: false };
  await forget();
  if (ch === 'instagram') await renewToken();
  const [bot, chats] = await Promise.all([activeBot(ch), run(supabase.from('chats').select('*').like('id', `${ch}:%`).order('updated_at', { ascending: false }).limit(20))]);
  const messages = chats.length ? await run(supabase.from('chat_messages').select('chat_id,role,content,created_at').in('chat_id', chats.map(c => c.id)).order('id', { ascending: false }).limit(300)) : [];
  return {
    ready: true, on: !!bot, page: bot?.name || null, manual: !!bot?.manual, model: bot?.model || null,
    webhook: `${SITE}/api/messenger`, word: verifyWord(ch),
    chats: chats.map(c => ({
      id: c.id, needs_human: c.needs_human, paused: isPaused(c), updated_at: c.updated_at,
      last: clean(messages.find(m => m.chat_id === c.id && m.role === 'user')?.content || '').slice(0, 120),
    })),
  };
}

const clean = text => text.replace(WAIT, '').trim();
const isPaused = c => !!c?.paused_until && new Date(c.paused_until) > new Date();
export const resumeChat = id => run(supabase.from('chats').update({ needs_human: false, paused_until: null }).eq('id', id));

// À la demande d'une cliente : sa conversation disparaît de notre base.
export async function deleteChat(id) {
  await run(supabase.from('chat_messages').delete().eq('chat_id', id));
  await run(supabase.from('chats').delete().eq('id', id));
}

const SENT = { image: 'صورة', audio: 'رسالة صوتية', video: 'فيديو', sticker: 'ملصق', share: 'منشور', post: 'منشور', ig_post: 'منشور', reel: 'منشور', ig_reel: 'منشور' };
// Photos à comparer aux articles : photo envoyée, publication partagée, story à laquelle elle répond.
const photosOf = ({ message: m = {} }) => (m.is_echo ? [] : [
  m.reply_to?.story?.url, ...(m.attachments || []).filter(a => ['image', 'share', 'post', 'ig_post'].includes(a.type) && !a.payload?.sticker_id).map(a => a.payload?.url),
]).filter(Boolean).slice(0, 3);
const contentOf = e => {
  const m = e.message || {};
  // Une mention dans une story n'est pas une question.
  const files = (m.attachments || []).filter(a => a.type !== 'story_mention').map(a => `[أُرسل: ${SENT[a.payload?.sticker_id ? 'sticker' : a.type] || 'مرفق'}]`);
  return [m.reply_to?.story && '[رد على قصة]', m.text || e.postback?.title, ...files].filter(Boolean).join('\n').trim().slice(0, 1500);
};

// Instagram ne dit pas qui a écrit la copie d'une réponse : on la reconnaît à son numéro, sinon à son texte tout récent.
async function isOurs({ chat, mid, message }) {
  const sent = await run(supabase.from('chat_messages').select('*').eq('chat_id', chat).eq('role', 'assistant').order('id', { ascending: false }).limit(10));
  const said = String(message.text || '').trim(), files = message.attachments || [];
  return sent.some(m => m.mid === mid || (Date.now() - new Date(m.created_at) < 120_000
    && (said ? [m.content, HELLO + m.content].some(x => x.trim() === said) || said.includes(`${SITE}/product/`) : files.length > 0 && files.every(a => !SENT[a.type]))));
}

const keepHuman = async ({ chat, mid, text }) => {
  await run(supabase.from('chats').upsert({ id: chat, updated_at: new Date().toISOString(), needs_human: false, paused_until: later(HUMAN_PAUSE) }, { onConflict: 'id' }));
  await run(supabase.from('chat_messages').upsert({ mid, chat_id: chat, role: 'human', content: text }, { onConflict: 'mid', ignoreDuplicates: true }));
};

// Enregistre les messages reçus. Rend, pour chaque conversation, le dernier message qui attend une réponse.
export async function save(payload) {
  const waiting = new Map();
  waiting.photos = [];
  waiting.late = []; // copies Instagram à revoir une fois nos envois enregistrés
  const ch = Object.keys(CHANNELS).find(k => CHANNELS[k].object === payload?.object);
  if (!ch) return waiting;
  await forget(); // même assistant éteint : le délai annoncé aux clientes tient toujours
  const bot = await activeBot(ch);
  if (!bot) return waiting;
  const events = (payload.entry || []).filter(x => String(x.id) === bot.page_id)
    // « standby » : un autre outil tient la conversation, on n'y lit que les réponses humaines.
    .flatMap(x => [...(x.messaging || []), ...(x.standby || []).filter(e => e.message?.is_echo)]);
  for (const e of events) {
    const echo = !!e.message?.is_echo, mid = e.message?.mid || e.postback?.mid, text = contentOf(e);
    if (mid && e.message?.is_deleted) { await run(supabase.from('chat_messages').delete().eq('mid', mid)); continue; } // message retiré par son auteur
    const person = String((echo ? e.recipient : e.sender)?.id || '');
    if (!mid || !text || !/^\d+$/.test(person)) continue;
    if (echo && (e.message.metadata === OURS || (bot.app_id && String(e.message.app_id) === bot.app_id))) continue;
    const chat = `${ch}:${person}`;
    if (echo && ch === 'instagram') { waiting.late.push({ chat, mid, text, message: e.message }); continue; }
    // Une personne de la boutique a répondu : l'assistant lui laisse la conversation.
    if (echo) { await keepHuman({ chat, mid, text }); waiting.delete(chat); continue; }
    await run(supabase.from('chats').upsert({ id: chat, updated_at: new Date().toISOString() }, { onConflict: 'id' }));
    const urls = photosOf(e);
    const added = await run(supabase.from('chat_messages').upsert({ mid, chat_id: chat, role: 'user', content: urls.length ? `${text}\n${WAIT}` : text }, { onConflict: 'mid', ignoreDuplicates: true }).select('id'));
    if (!added.length) continue;
    waiting.set(chat, mid);
    if (urls.length) waiting.photos.push({ chat, mid, text, urls });
  }
  return waiting;
}

const post = (chat, body) => graph(channelOf(chat), 'POST', 'me/messages', { recipient: { id: chat.split(':')[1] }, ...body });
async function send(chat, message, content) {
  const { message_id } = await post(chat, channelOf(chat) === 'instagram' ? { message } : { messaging_type: 'RESPONSE', message: { ...message, metadata: OURS } });
  await run(supabase.from('chat_messages').upsert({ mid: message_id || crypto.randomUUID(), chat_id: chat, role: 'assistant', content }, { onConflict: 'mid', ignoreDuplicates: true }));
}

// Instagram refuse plus de 1000 octets, soit environ 500 lettres arabes : on coupe entre deux mots.
export function pieces(text, max = 1000) {
  const out = [''];
  for (const word of text.split(/(?<=\s)/).flatMap(w => (Buffer.byteLength(w) > max ? [...w] : [w]))) {
    if (Buffer.byteLength(out.at(-1) + word) > max) out.push('');
    out[out.length - 1] += word;
  }
  return out.map(p => p.trim()).filter(Boolean);
}
// « note » : ce que l'assistant doit retenir à la place du texte.
async function sendText(chat, text, content, note) {
  if (channelOf(chat) !== 'instagram') return send(chat, { text }, note || content);
  for (const part of pieces(text)) await send(chat, { text: part }, note || (part.startsWith(HELLO) ? part.slice(HELLO.length) : part));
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
  const ig = channelOf(chat) === 'instagram';
  const asText = () => sendText(chat, elements.map(e => `${e.title}\n${e.subtitle}\n${e.default_action.url}`).join('\n\n'), '', r.note);
  if (ig && r.form) return asText(); // les fiches ne s'affichent pas sur ordinateur : le lien de commande doit toujours arriver
  try {
    await send(chat, { attachment: { type: 'template', payload: { template_type: 'generic', ...(ig ? {} : { image_aspect_ratio: 'square' }), elements } } }, r.note);
  } catch (err) {
    if (!/_REFUSED$/.test(err.extra?.code)) throw err;
    await asText(); // sans images plutôt que rien
  }
}

// L'adresse des photos n'est jamais enregistrée en base (chez Cloudflare, elle passe par la file d'attente) ; seule la ligne de résultat est gardée.
async function comparePhotos({ chat, mid, text, urls }) {
  const notes = [];
  try {
    const [[state], bot] = await Promise.all([run(supabase.from('chats').select('*').eq('id', chat)), activeBot(channelOf(chat))]);
    if (bot && state && !isPaused(state)) { // une personne s'en occupe déjà : rien à lire
      for (const url of urls) {
        await rateLimit(`photo:${chat}`, 10, 86_400);
        await rateLimit(`photo:${channelOf(chat)}`, 150, 86_400);
        const file = await download(url);
        if (file) notes.push((await readPhoto(file, bot.model)).note);
      }
    }
  } catch (err) {
    console.error(channelOf(chat), 'photo', err.extra?.code || err.message);
  }
  await run(supabase.from('chat_messages').update({ content: [text, ...new Set(notes)].join('\n') }).eq('mid', mid));
}

async function handOver(chat, last) {
  const { label, inbox } = CHANNELS[channelOf(chat)];
  await run(supabase.from('chats').update({ needs_human: true, paused_until: later(DAY) }).eq('id', chat));
  await notifyText((lang, t) => `🙋‍♀️ ${t(`Une cliente attend votre réponse sur ${label}`, `زبونة تنتظر ردك في ${label}`)}\n\n« ${last.slice(0, 300)} »`, { fr: 'Ouvrir la messagerie', ar: 'فتح الرسائل', url: inbox });
}

async function reply(chat, mid, wait) {
  const ch = channelOf(chat);
  const latest = async () => {
    const [[state], list, bot] = await Promise.all([
      run(supabase.from('chats').select('*').eq('id', chat)),
      run(supabase.from('chat_messages').select('*').eq('chat_id', chat).order('id', { ascending: false }).limit(30)), activeBot(ch),
    ]);
    return bot && state && !isPaused(state) && list[0]?.mid === mid ? { bot, list: list.reverse() } : null;
  };
  // Une cliente écrit souvent en plusieurs petits messages : on répond une fois, au dernier.
  await new Promise(r => setTimeout(r, wait));
  let now = await latest();
  // Photo encore en lecture, peut-être reçue juste avant ce message par un autre serveur.
  for (let i = 0; i < 45 && now?.list.some(m => m.content.includes(WAIT) && Date.now() - new Date(m.created_at) < 90_000); i++) {
    await new Promise(r => setTimeout(r, wait ? 1000 : 5));
    now = await latest();
  }
  if (!now) return;
  const last = clean(now.list.at(-1).content);
  let r;
  try {
    await rateLimit(`${ch}:${chat}`, 40, 86_400);
    await rateLimit(ch, 500, 86_400);
    if (ch === 'messenger') await post(chat, { sender_action: 'typing_on' }).catch(() => {});
    const history = now.list.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: clean(m.content) }));
    while (history[0].role === 'assistant') history.shift();
    r = await answer(history, now.bot.model);
  } catch (err) {
    console.error(ch, 'answer', err.extra?.code || err.message);
    r = { reply: '', form: null, photos: [], note: '', human: true };
  }
  if (!await latest()) return; // elle a réécrit, ou quelqu'un a répondu entre-temps
  const text = r.reply || SORRY;
  try {
    await sendText(chat, now.list.some(m => m.role === 'assistant') ? text : HELLO + text, text);
    await sendCards(chat, r);
  } catch (err) {
    console.error(ch, 'send', err.extra?.code || err.message);
    r.human = true;
  }
  if (r.human) await handOver(chat, last);
}

async function settle(echo, wait) {
  await new Promise(r => setTimeout(r, wait));
  if (!await isOurs(echo)) await keepHuman(echo);
}

export async function replyAll(waiting, wait = 4000) {
  await Promise.all([
    ...(waiting.photos || []).map(p => comparePhotos(p).catch(err => console.error(channelOf(p.chat), err))),
    ...[...waiting].map(([chat, mid]) => reply(chat, mid, wait).catch(err => console.error(channelOf(chat), err))),
    ...(waiting.late || []).map(echo => settle(echo, wait).catch(err => console.error('instagram', err))),
  ]);
  if ([...waiting.keys()].some(chat => channelOf(chat) === 'instagram')) await renewToken();
}
