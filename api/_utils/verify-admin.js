import supabase from './db-client.js';
import { HttpError } from './http.js';

// Être connecté ne suffit pas : le compte doit être explicitement administrateur, soit
//  - par son email, listé dans la variable d'environnement ADMIN_EMAILS (séparés par des virgules),
//  - soit par app_metadata.role = 'admin' (modifiable uniquement côté serveur Supabase).
// Si rien n'est configuré, personne n'est administrateur.
export function isAdminUser(user, adminEmails = process.env.ADMIN_EMAILS) {
  if (!user) return false;
  if (user.app_metadata?.role === 'admin') return true;
  const allowed = String(adminEmails || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  const confirmed = !!(user.email_confirmed_at || user.confirmed_at);
  return confirmed && !!user.email && allowed.includes(user.email.toLowerCase());
}

// Niveau de la session, lu dans un jeton que Supabase vient de valider.
function sessionLevel(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).aal; } catch { return undefined; }
}

// Validation en deux étapes activée : le mot de passe seul (aal1) ne donne accès à rien.
export const needsSecondStep = (user, token) =>
  (user?.factors || []).some(f => f.status === 'verified') && sessionLevel(token) !== 'aal2';

export async function checkAdmin(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return { user: null };
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !isAdminUser(user)) return { user: null };
    return needsSecondStep(user, token) ? { user: null, mfa: true } : { user };
  } catch {
    return { user: null };
  }
}

export const verifyAdmin = async req => (await checkAdmin(req)).user;

export async function requireAdmin(req) {
  const { user, mfa } = await checkAdmin(req);
  if (mfa) throw new HttpError(401, 'Code de validation requis.', { code: 'MFA_REQUIRED' });
  if (!user) throw new HttpError(403, 'Accès administrateur requis', { code: 'NOT_ADMIN' });
  return user;
}
