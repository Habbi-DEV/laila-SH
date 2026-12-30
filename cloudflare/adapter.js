import settings from '../vercel.json' with { type: 'json' };

// Les fonctions de /api parlent le langage de Vercel (req, res) : traduction depuis et vers celui de Cloudflare.
const MAX_BODY = 4_500_000; // même limite que Vercel

export async function callApi(handler, request, query) {
  const url = new URL(request.url);
  const params = query ? new URLSearchParams(query) : url.searchParams;
  const headers = Object.fromEntries(request.headers);
  headers.host = url.host;
  // Seule adresse que le visiteur ne peut pas inventer : les limites de commandes s'appuient dessus.
  headers['x-real-ip'] = headers['x-forwarded-for'] = headers['cf-connecting-ip'] || 'unknown';
  const req = { method: request.method, url: url.pathname + url.search, headers, query: {}, body: undefined };
  for (const key of new Set(params.keys())) { const all = params.getAll(key); req.query[key] = all.length > 1 ? all : all[0]; }

  if (!['GET', 'HEAD'].includes(request.method)) {
    if (Number(headers['content-length']) > MAX_BODY) return new Response('Trop volumineux', { status: 413 });
    const raw = await request.text();
    if (raw.length > MAX_BODY) return new Response('Trop volumineux', { status: 413 });
    if (/^application\/json/i.test(headers['content-type'] || '')) {
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch { return Response.json({ error: 'Requête illisible' }, { status: 400 }); }
    } else if (raw) req.body = raw;
  }

  const out = { status: 200, headers: new Headers(), body: null };
  const res = {
    setHeader(key, value) { out.headers.set(key, value); return res; },
    status(code) { out.status = code; return res; },
    send(body) {
      if (!out.headers.has('content-type')) out.headers.set('content-type', typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/octet-stream');
      out.body = body;
      return res;
    },
    json(body) {
      if (!out.headers.has('content-type')) out.headers.set('content-type', 'application/json; charset=utf-8');
      out.body = JSON.stringify(body);
      return res;
    },
  };
  try { await handler(req, res); } catch (err) {
    console.error('api', url.pathname, err);
    return Response.json({ error: 'Erreur serveur. Veuillez réessayer dans un instant.' }, { status: 500 });
  }
  return new Response(request.method === 'HEAD' ? null : out.body, out);
}

// Mêmes en-têtes de sécurité et de cache que sur Vercel : vercel.json reste la seule liste.
export function withHeaders(response, path, test = false) {
  const res = new Response(response.body, response);
  for (const { source, headers } of settings.headers) {
    if (new RegExp(`^${source}$`).test(path)) for (const h of headers) {
      if (response.ok || h.key !== 'Cache-Control') res.headers.set(h.key, h.value); // une erreur ne se garde pas un an
    }
  }
  if (test) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

// Même liste, au format du fichier _headers, pour les fichiers que Cloudflare sert sans passer par worker.js.
export const headersFile = () => settings.headers.flatMap(({ source, headers }) => {
  const [, choices] = /^\/\(([\w|]+)\)\//.exec(source) || [];
  const paths = choices ? choices.split('|').map(c => `/${c}/*`) : [source.replace('(.*)', '*')];
  return paths.map(p => [p, ...headers.map(h => `  ${h.key}: ${h.value}`)].join('\n'));
}).concat('https://:name.:account.workers.dev/*\n  X-Robots-Tag: noindex, nofollow').join('\n\n') + '\n';

// www et http mènent à l'adresse principale, comme sur Vercel. null : l'adresse est déjà la bonne.
export function mainAddress(url, site) {
  const { host } = new URL(site);
  if (url.host !== `www.${host}` && !(url.host === host && url.protocol === 'http:')) return null;
  return site + url.pathname + url.search;
}

// Photo redimensionnée demandée par Img.tsx : mêmes tailles et mêmes adresses permises que sur Vercel.
export function imageRequest(params) {
  const { sizes, qualities, remotePatterns } = settings.images;
  const width = Number(params.get('w'));
  if (!sizes.includes(width) || !qualities.includes(Number(params.get('q')))) return null;
  let url;
  try { url = new URL(params.get('url')); } catch { return null; }
  const allowed = remotePatterns.some(p => url.protocol === `${p.protocol}:` && url.host === p.hostname && url.pathname.startsWith(p.pathname.replace('**', '')));
  return allowed ? { url: url.origin + url.pathname, width, quality: qualities[0], keep: settings.images.minimumCacheTTL } : null;
}

const robots = new RegExp(settings.rewrites.find(r => r.source === '/product/:id').has[0].value);
export const isPreviewRobot = agent => robots.test(agent || '');
