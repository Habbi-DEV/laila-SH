import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

// Lu avant createClient, qui efface ensuite l'adresse.
export const openedFromRecovery = /[#&]type=recovery(&|$)/.test(window.location.hash);

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Vérifie un mot de passe sans toucher à la session en cours : se reconnecter lui ferait
// perdre la validation en deux étapes.
export async function checkPassword(email: string, password: string) {
  const other = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'laila-check' } });
  const { error } = await other.auth.signInWithPassword({ email, password });
  if (error) throw error;
  await other.auth.signOut({ scope: 'local' }).catch(() => {});
}

export default supabase;
