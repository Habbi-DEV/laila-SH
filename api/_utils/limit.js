import crypto from 'node:crypto';
import supabase from './db-client.js';
import { HttpError } from './http.js';

const memory = new Map();
function inMemory(key, max, seconds) {
  const now = Date.now();
  if (memory.size > 5000) memory.clear();
  const recent = (memory.get(key) || []).filter(t => now - t < seconds * 1000);
  if (recent.length >= max) return false;
  memory.set(key, [...recent, now]);
  return true;
}

// Compteur commun à tous les serveurs. Si la base ne répond pas, celui de ce serveur prend le relais.
export async function rateLimit(key, max, seconds) {
  const hashed = crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || 'local').update(key).digest('hex');
  let ok;
  try {
    const { data, error } = await supabase.rpc('take_hit', { p_key: hashed, p_max: max, p_seconds: seconds });
    if (error) throw error;
    ok = data;
  } catch (err) {
    console.error('take_hit', err);
    ok = inMemory(hashed, max, seconds);
  }
  if (!ok) throw new HttpError(429, 'Trop de tentatives. Veuillez patienter quelques minutes.');
}
