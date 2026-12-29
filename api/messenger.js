import { waitUntil } from '@vercel/functions';
import { goodWord, isFrom, replyAll, save, signedBy } from './_utils/messenger.js';

// Adresse appelée par Meta, pour Messenger et pour Instagram. Format « web » : la signature se vérifie sur le texte exact reçu.
export function GET(request) {
  const q = new URL(request.url).searchParams;
  if (q.get('hub.mode') !== 'subscribe' || !goodWord(q.get('hub.verify_token'))) return new Response('Refusé', { status: 403 });
  return new Response(q.get('hub.challenge') || '', { headers: { 'content-type': 'text/plain' } });
}

export async function POST(request) {
  const raw = Buffer.from(await request.arrayBuffer());
  const channels = signedBy(raw, request.headers.get('x-hub-signature-256'));
  if (!channels.length) {
    console.error('webhook : signature refusée. Vérifiez META_APP_SECRET ou INSTAGRAM_APP_SECRET.');
    return new Response('Refusé', { status: 403 });
  }
  try {
    const payload = JSON.parse(raw.toString('utf8'));
    if (!isFrom(payload, channels)) return new Response('ok'); // signé par l'autre application : ignoré
    const waiting = await save(payload);
    if (waiting.size || waiting.late.length || waiting.photos.length) waitUntil(replyAll(waiting)); // Meta veut une réponse en moins de 5 secondes
    return new Response('ok');
  } catch (err) {
    console.error('messenger webhook', err);
    return new Response('Erreur', { status: 500 }); // Meta renverra le message
  }
}
