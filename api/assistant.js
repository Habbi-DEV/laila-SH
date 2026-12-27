import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';
import { rateLimit } from './_utils/limit.js';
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

// Essai réservé à l'administration : aucune messagerie n'est reliée, rien n'est enregistré.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const admin = await requireAdmin(req);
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
