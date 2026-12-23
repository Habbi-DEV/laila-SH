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

// Limiteur en mémoire, par instance serverless : freine les rafales, ne remplace pas
// un vrai pare-feu (voir Vercel Firewall).
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (recent.length >= max) {
    throw new HttpError(429, 'Trop de tentatives. Veuillez patienter quelques minutes.');
  }
  recent.push(now);
  hits.set(key, recent);
}
