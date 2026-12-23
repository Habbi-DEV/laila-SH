import supabase from './db-client.js';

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

export async function verifyAdmin(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return null;
  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !isAdminUser(user)) return null;
    return user;
  } catch {
    return null;
  }
}
