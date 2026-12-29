import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { rateLimit } from './_utils/limit.js';
import { logEvent } from './_utils/events.js';
import { connect, deleteChat, isChannel, messengerStatus, resumeChat } from './_utils/messenger.js';
import { MODELS, answer, readyProviders } from './_utils/assistant.js';
import { readPhoto } from './_utils/vision.js';

const MAX_MESSAGES = 30;

function readHistory(list) {
  if (!Array.isArray(list) || !list.length) throw new HttpError(400, 'Message vide.');
  const messages = list.slice(-MAX_MESSAGES).map(m => {
    const content = String(m?.content ?? '').trim();
    if (!['user', 'assistant'].includes(m?.role) || !content || content.length > 2000) throw new HttpError(400, 'Message invalide.');
    return { role: m.role, content };
  });
  while (messages[0]?.role === 'assistant') messages.shift();
  if (messages.at(-1)?.role !== 'user') throw new HttpError(400, 'Message invalide.');
  return messages;
}

async function messenger(admin, ch, body) {
  const action = String(body?.action || ''), chat = String(body?.chat || '');
  if (['resume', 'delete'].includes(action) && !(chat.startsWith(`${ch}:`) && /^[a-z]+:\d+$/.test(chat))) throw new HttpError(400, 'Conversation inconnue.');
  if (action === 'on') {
    const detail = await connect(ch, String(body.model || ''));
    if (!await logEvent(admin, `${ch}.on`, { target: detail.name, detail })) throw new Error(`${ch}.on non enregistré`);
  } else if (action === 'off') {
    if (!await logEvent(admin, `${ch}.off`)) throw new Error(`${ch}.off non enregistré`);
  } else if (action === 'resume') await resumeChat(chat);
  else if (action === 'delete') {
    await deleteChat(chat);
    await logEvent(admin, `${ch}.delete`); // sans dire de qui
  } else throw new HttpError(400, 'Action inconnue');
}

// Réservé à l'administration : essai des réponses, et interrupteurs de Messenger et d'Instagram (?type=…).
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const admin = await requireAdmin(req);
    if (isChannel(req.query.type)) {
      if (req.method === 'POST') await messenger(admin, req.query.type, req.body);
      else if (req.method !== 'GET') return res.status(405).json({ error: 'Méthode non autorisée' });
      return res.status(200).json(await messengerStatus(req.query.type));
    }
    if (req.method === 'GET') return res.status(200).json(readyProviders());
    if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
    const model = String(req.body?.model || '');
    if (!Object.hasOwn(MODELS, model)) throw new HttpError(400, 'Modèle inconnu.');
    const photo = req.body?.photo, history = photo ? null : readHistory(req.body?.messages);
    await rateLimit(`assistant:${admin.id}`, 200, 86_400); // chaque réponse est payante
    if (photo) return res.status(200).json(await readPhoto(Buffer.from(String(photo), 'base64'), model));
    return res.status(200).json(await answer(history, model));
  } catch (err) {
    return sendError(res, err, 'assistant');
  }
}
