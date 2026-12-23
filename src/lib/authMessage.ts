export const MIN_PASSWORD = 8;

// Messages de Supabase Auth, en français.
export function authMessage(e: unknown, badCredentials = 'Email ou mot de passe incorrect.') {
  const { code, status, message } = (e || {}) as { code?: string; status?: number; message?: string };
  if (code === 'invalid_credentials') return badCredentials;
  if (code === 'same_password') return 'Le nouveau mot de passe doit être différent de l’ancien.';
  if (code === 'weak_password') return 'Ce mot de passe est trop simple. Essayez-en un plus long.';
  if (code === 'over_email_send_rate_limit') return 'Trop d’emails demandés. Réessayez dans une heure.';
  if (code === 'email_address_not_authorized') return 'Supabase ne peut pas envoyer d’email à cette adresse : configurez un serveur SMTP.';
  if (status === 429) return 'Trop de tentatives. Patientez quelques minutes.';
  return message || 'Une erreur est survenue. Réessayez.';
}
