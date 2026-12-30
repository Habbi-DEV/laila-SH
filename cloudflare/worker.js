import { env } from 'cloudflare:workers';
import { host, SITE } from '../api/_utils/http.js';
import { callApi, imageRequest, isPreviewRobot, mainAddress, withHeaders } from './adapter.js';
import sharp from './sharp.js';

// Entrée du site chez Cloudflare. Vercel n'utilise pas ce dossier : il garde vercel.json et /api.
// Chaque fonction n'est chargée qu'à sa première demande.
const API = {
  assistant: () => import('../api/assistant.js'), orders: () => import('../api/orders.js'), products: () => import('../api/products.js'),
  share: () => import('../api/share.js'), shop: () => import('../api/shop.js'), sitemap: () => import('../api/sitemap.js'),
  system: () => import('../api/system.js'), upload: () => import('../api/upload.js'), users: () => import('../api/users.js'),
};
const api = async (name, request, query) => callApi((await API[name]()).default, request, query);

// Photos déjà réduites : gardées, pour ne pas les recalculer à chaque visite. Jamais celles des clientes.
const MONTH = 2_678_400;
async function kept(key, make) {
  const old = await env.PHOTOS.get(key, 'arrayBuffer').catch(() => null);
  if (old) return Buffer.from(old);
  const made = await make();
  await env.PHOTOS.put(key, made, { expirationTtl: 2 * MONTH }).catch(err => console.error('photos', err.message));
  return made;
}
host.kept = kept;
// Le site ne peut pas s'appeler lui-même par son adresse publique : ses propres fichiers se lisent directement.
host.photo = url => (url.origin === SITE ? env.ASSETS.fetch(url) : fetch(url, { signal: AbortSignal.timeout(8000) }));

async function image(params) {
  const ask = imageRequest(params);
  if (!ask) return new Response('Image refusée', { status: 400 });
  try {
    const data = await kept(`${ask.width}:${ask.url}`, async () => {
      const res = await host.photo(new URL(ask.url));
      if (!res.ok) throw new Error(`photo ${res.status}`);
      return sharp(Buffer.from(await res.arrayBuffer())).resize(ask.width, undefined, { fit: 'inside' }).webp({ quality: ask.quality }).toBuffer();
    });
    return new Response(data, { headers: { 'content-type': 'image/webp', 'cache-control': `public, max-age=${ask.keep}, s-maxage=${ask.keep}` } });
  } catch (err) {
    console.error('image', err.message);
    return Response.redirect(ask.url, 302); // l'original plutôt que rien
  }
}

// Réponses publiques gardées le temps annoncé par « s-maxage », comme sur Vercel.
async function shared(ctx, request, key, make) {
  if (request.method !== 'GET' || request.headers.has('authorization')) return make();
  const id = new URL(key, request.url).href;
  const hit = await caches.default.match(id);
  if (hit) {
    const res = new Response(hit.body, hit);
    res.headers.set('cache-control', res.headers.get('x-cache-control'));
    res.headers.delete('x-cache-control');
    return res;
  }
  const res = await make();
  const rule = res.headers.get('cache-control') || '', seconds = /s-maxage=(\d+)/.exec(rule)?.[1];
  if (res.status === 200 && seconds && !/private|no-store/.test(rule)) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set('x-cache-control', rule);
    copy.headers.set('cache-control', `public, max-age=${seconds}`);
    ctx.waitUntil(caches.default.put(id, copy));
  }
  return res;
}

// Messenger et Instagram : Meta veut une réponse en moins de 5 secondes, l'assistant en prend davantage.
// Le message signé passe donc par une file d'attente, lue plus bas par queue().
async function webhook(request) {
  if (request.method === 'GET') return (await import('../api/messenger.js')).GET(request);
  if (request.method !== 'POST') return new Response('Méthode non autorisée', { status: 405 });
  const { isFrom, signedBy } = await import('../api/_utils/messenger.js');
  const raw = Buffer.from(await request.arrayBuffer());
  const channels = signedBy(raw, request.headers.get('x-hub-signature-256'));
  if (!channels.length) {
    console.error('webhook : signature refusée. Vérifiez META_APP_SECRET ou INSTAGRAM_APP_SECRET.');
    return new Response('Refusé', { status: 403 });
  }
  try {
    const payload = JSON.parse(raw.toString('utf8'));
    if (isFrom(payload, channels)) await env.MESSAGES.send(payload);
    return new Response('ok');
  } catch (err) {
    console.error('webhook', err);
    return new Response('Erreur', { status: 500 }); // Meta renverra le message
  }
}

async function answer(request, ctx) {
  const url = new URL(request.url), path = url.pathname, same = path + url.search;
  const [, name] = /^\/api\/(\w+)$/.exec(path) || [];
  if (name === 'messenger') return webhook(request);
  if (name && Object.hasOwn(API, name)) return shared(ctx, request, same, () => api(name, request));
  if (path === '/sitemap.xml') return shared(ctx, request, '/api/sitemap', () => api('sitemap', request));
  if (path === '/_vercel/image') return shared(ctx, request, same, () => image(url.searchParams));
  if (/^\/(api|assets|fonts|images|_vercel)\//.test(path)) return new Response('Introuvable', { status: 404 });
  const [, id] = /^\/product\/([^/]+)$/.exec(path) || [];
  if (id && isPreviewRobot(request.headers.get('user-agent'))) return shared(ctx, request, `/api/share?id=${encodeURIComponent(id)}`, () => api('share', request, { id }));
  // Toute autre adresse est une page de la boutique, affichée par le navigateur.
  return env.ASSETS.fetch(new Request(new URL('/index.html', url), { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers: request.headers }));
}

export default {
  async fetch(request, _env, ctx) {
    const url = new URL(request.url), main = mainAddress(url, SITE);
    if (main) return Response.redirect(main, 308);
    const response = await answer(request, ctx).catch(err => { // par exemple une clé absente chez Cloudflare
      console.error('site', url.pathname, err);
      return Response.json({ error: 'Erreur serveur. Veuillez réessayer dans un instant.' }, { status: 500 });
    });
    return withHeaders(response, url.pathname, url.hostname.endsWith('.workers.dev'));
  },
  // En cas de panne avant l'enregistrement, la file redonne le message. Un message déjà enregistré est ignoré par save().
  async queue(batch) {
    const { replyAll, save } = await import('../api/_utils/messenger.js');
    for (const message of batch.messages) await replyAll(await save(message.body));
  },
};
