import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { rateLimit } from './_utils/limit.js';
import { logEvent } from './_utils/events.js';
import { connect, deleteChat, messengerStatus, resumeChat } from './_utils/messenger.js';
import { MODELS, answer, readyProviders } from './_utils/assistant.js';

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

async function messenger(admin, body) {
  const action = String(body?.action || '');
  if (action === 'on') {
    const detail = await connect(String(body.model || ''));
    if (!await logEvent(admin, 'messenger.on', { target: detail.name, detail })) throw new Error('messenger.on non enregistré');
  } else if (action === 'off') {
    if (!await logEvent(admin, 'messenger.off')) throw new Error('messenger.off non enregistré');
  } else if (action === 'resume') await resumeChat(String(body.chat || ''));
  else if (action === 'delete') {
    if (!/^messenger:\d+$/.test(String(body.chat || ''))) throw new HttpError(400, 'Conversation inconnue.');
    await deleteChat(body.chat);
    await logEvent(admin, 'messenger.delete'); // sans dire de qui
  } else throw new HttpError(400, 'Action inconnue');
}

// Réservé à l'administration : essai des réponses, et interrupteur de Messenger (?type=messenger).
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const admin = await requireAdmin(req);
    if (req.query.type === 'messenger') {
      if (req.method === 'POST') await messenger(admin, req.body);
      else if (req.method !== 'GET') return res.status(405).json({ error: 'Méthode non autorisée' });
      return res.status(200).json(await messengerStatus());
    }
    if (req.method === 'GET') return res.status(200).json(readyProviders());
    if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
    const model = String(req.body?.model || '');
    if (!Object.hasOwn(MODELS, model)) throw new HttpError(400, 'Modèle inconnu.');
    const history = readHistory(req.body?.messages);
    await rateLimit(`assistant:${admin.id}`, 200, 86_400); // chaque réponse est payante
    return res.status(200).json(await answer(history, model));
  } catch (err) {
    return sendError(res, err, 'assistant');
  }
}
