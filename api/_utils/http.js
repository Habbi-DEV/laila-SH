// Erreur "attendue" : son message peut être montré à l'utilisateur.
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Les erreurs inattendues (base de données, réseau…) sont journalisées mais jamais
// détaillées au visiteur.
export function sendError(res, err, context) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }
  console.error(`[${context}]`, err);
  return res.status(500).json({ error: 'Erreur serveur. Veuillez réessayer dans un instant.' });
}

export function clientIp(req) {
  return String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
}

// Adresse publique du site. Jamais lue dans la requête : elle est écrite dans des pages mises en cache.
export const SITE = 'https://lailashoes.com';

// Deux gestes que l'hébergeur peut remplacer (voir cloudflare/worker.js).
export const host = {
  photo: url => fetch(url, { signal: AbortSignal.timeout(8000) }),
  kept: (_key, make) => make(),
};
