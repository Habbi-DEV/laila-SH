import crypto from 'node:crypto';
import supabase from './db-client.js';
import { HttpError } from './http.js';

// Alerte Telegram à chaque commande passée sur la boutique.
// La clé du bot est un secret (TELEGRAM_BOT_TOKEN) ; le téléphone à prévenir est lié depuis l'administration.
const HOUR = 3_600_000;
const LINK_EVENTS = ['telegram.link', 'telegram.off'];

// Accepte la clé seule ou tout le message de @BotFather.
const token = () => /\d{6,}:[\w-]{30,}/.exec(process.env.TELEGRAM_BOT_TOKEN || '')?.[0] || null;

// Les erreurs ne citent jamais l'adresse appelée : elle contient la clé.
async function call(method, body = {}, timeout = 8000) {
  let res, data;
  try {
    res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
    });
    data = await res.json();
  } catch (err) {
    throw new HttpError(502, 'Telegram ne répond pas. Réessayez dans un instant.', { reason: err?.name });
  }
  if (data?.ok) return data.result;
  if (res.status === 401 || res.status === 404) throw new HttpError(502, 'Telegram refuse la clé du bot. Vérifiez TELEGRAM_BOT_TOKEN dans Cloudflare.');
  if (res.status === 403) throw new HttpError(502, 'Le bot est bloqué dans Telegram. Débloquez-le puis réessayez.');
  throw new HttpError(502, 'Telegram a refusé la demande. Réessayez.', { reason: String(data?.description || res.status).slice(0, 200) });
}

// Le dernier événement fait foi : lié, ou alertes coupées.
async function linkedChat() {
  const { data, error } = await supabase.from('admin_events').select('*').in('action', LINK_EVENTS)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1);
  if (error) throw error;
  return data[0]?.action === 'telegram.link' ? data[0].detail : null;
}

// Code personnel, valable une à deux heures : sans lui, écrire au bot ne donne accès à rien.
const linkCode = (admin, hour = Math.floor(Date.now() / HOUR)) =>
  crypto.createHmac('sha256', token()).update(`laila|${admin.id}|${hour}`).digest('hex').slice(0, 32);

export async function telegramStatus(admin) {
  if (!token()) return { ready: false, linked: false };
  const [bot, chat] = await Promise.all([call('getMe'), linkedChat()]);
  return { ready: true, linked: !!chat, name: chat?.name || null, bot: bot.username, url: `https://t.me/${bot.username}?start=${linkCode(admin)}` };
}

// Cherche le message « Démarrer » envoyé depuis le téléphone de l'administrateur.
export async function findChat(admin) {
  if (!token()) throw new HttpError(503, 'TELEGRAM_BOT_TOKEN manque dans Cloudflare.');
  const hour = Math.floor(Date.now() / HOUR);
  const codes = [linkCode(admin, hour), linkCode(admin, hour - 1)].map(c => `/start ${c}`);
  const updates = await call('getUpdates', { offset: -100, limit: 100, allowed_updates: ['message'] });
  const hit = updates.filter(u => u.message?.chat?.type === 'private' && codes.includes(u.message.text)).at(-1);
  if (!hit) throw new HttpError(404, 'Le bot n’a pas encore reçu votre message. Ouvrez Telegram, appuyez sur « Démarrer », puis revenez ici.');
  const { id, first_name = '', last_name = '' } = hit.message.chat;
  return { chat_id: id, name: `${first_name} ${last_name}`.trim().slice(0, 60) };
}

export const sendTest = (chat, lang) => call('sendMessage', {
  chat_id: chat.chat_id,
  text: lang === 'fr' ? '✅ Alertes activées. Chaque nouvelle commande de la boutique arrivera ici.' : '✅ التنبيهات مفعّلة. سيصلك هنا كل طلب جديد من المتجر.',
});

export async function testChat() {
  const chat = token() && await linkedChat();
  if (!chat) throw new HttpError(409, 'Aucun téléphone n’est lié.');
  await sendTest(chat, chat.lang);
}

// \u200E : sans lui, « 5 900 DA » s'affiche « DA 900 5 » après un mot arabe.
const money = n => `\u200E${String(Math.round(Number(n))).replace(/\B(?=(\d{3})+$)/g, ' ')} DA`;

export function orderMessage(order, shipping, lang, host) {
  const t = (fr, ar) => (lang === 'fr' ? fr : ar);
  const line = i => `• ${i.name}\n   ${[i.colorName, i.size === 'Unique' ? null : i.size, `× ${i.qty}`].filter(Boolean).join(' · ')} — ${money(i.price * i.qty)}`;
  const place = shipping.delivery_type === 'desk' ? t('Bureau', 'المكتب') : t('Domicile', 'المنزل');
  const phone = `+213${order.phone.slice(1)}`;
  return {
    text: [
      `🛍 ${t('Nouvelle commande', 'طلب جديد')} ${order.id}`, '',
      `👤 ${order.customer_name}`, `📞 ${phone}`, `📍 ${shipping.wilaya_name} · ${order.city} · ${place}`, '',
      ...order.items.map(line), '',
      `🚚 ${t('Livraison', 'التوصيل')}: ${money(shipping.shipping_price)}`, `💰 ${t('À encaisser', 'المبلغ عند الاستلام')}: ${money(order.total)}`,
    ].join('\n').slice(0, 4000),
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [[
      { text: t('Ouvrir la commande', 'فتح الطلب'), url: `https://${host}/admin/orders?open=${order.id}` },
      { text: 'WhatsApp', url: `https://wa.me/${phone.slice(1)}` },
    ]] },
  };
}

// Alerte libre avec un bouton. Ne lève jamais d'erreur.
export async function notifyText(write, button) {
  try {
    const chat = token() && await linkedChat();
    if (!chat) return false;
    const lang = chat.lang === 'fr' ? 'fr' : 'ar';
    await call('sendMessage', {
      chat_id: chat.chat_id, text: write(lang, (fr, ar) => (lang === 'fr' ? fr : ar)), link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: [[{ text: button[lang], url: button.url }]] },
    }, 4000);
    return true;
  } catch (err) {
    console.error('telegram', err.message, err.extra?.reason || '');
    return false;
  }
}

// Ne lève jamais d'erreur et n'attend pas longtemps : la commande est déjà enregistrée.
export async function notifyOrder(order, shipping, host) {
  try {
    const chat = token() && await linkedChat();
    if (!chat) return false;
    await call('sendMessage', { chat_id: chat.chat_id, ...orderMessage(order, shipping, chat.lang, process.env.VERCEL_PROJECT_PRODUCTION_URL || host) }, 4000);
    return true;
  } catch (err) {
    console.error('telegram', order.id, err.message, err.extra?.reason || '');
    return false;
  }
}
