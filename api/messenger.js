import { waitUntil } from '@vercel/functions';
import { goodSignature, goodWord, replyAll, save } from './_utils/messenger.js';

// Adresse appelée par Meta. Format « web » : la signature se vérifie sur le texte exact reçu.
export function GET(request) {
  const q = new URL(request.url).searchParams;
  if (q.get('hub.mode') !== 'subscribe' || !goodWord(q.get('hub.verify_token'))) return new Response('Refusé', { status: 403 });
  return new Response(q.get('hub.challenge') || '', { headers: { 'content-type': 'text/plain' } });
}

export async function POST(request) {
  const raw = Buffer.from(await request.arrayBuffer());
  if (!goodSignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('Refusé', { status: 403 });
  try {
    const waiting = await save(JSON.parse(raw.toString('utf8')));
    if (waiting.size) waitUntil(replyAll(waiting)); // Meta veut une réponse en moins de 5 secondes
    return new Response('ok');
  } catch (err) {
    console.error('messenger webhook', err);
    return new Response('Erreur', { status: 500 }); // Meta renverra le message
  }
}
