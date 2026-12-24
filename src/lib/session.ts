export const LOGIN_FLAG = 'laila_login';

// Déconnexion après 24 h sans utiliser l'administration (téléphone perdu, ordinateur partagé).
const KEY = 'laila_admin_seen';
const MAX_IDLE = 24 * 60 * 60 * 1000;

export const touch = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* sans stockage, pas de limite */ } };
export const isIdle = () => {
  try { const seen = Number(localStorage.getItem(KEY)); return seen > 0 && Date.now() - seen > MAX_IDLE; } catch { return false; }
};
