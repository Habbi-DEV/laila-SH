import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import supabase, { checkPassword } from '../lib/supabase';
import { LOGIN_FLAG } from '../lib/session';

type User = { id: string; email: string } | null;

interface AuthCtx {
  user: User;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  requestReset: (email: string) => Promise<void>;
  changePassword: (next: string, current?: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthCtx>({
  user: null, loading: true,
  signIn: async () => {}, signOut: async () => {},
  requestReset: async () => {}, changePassword: async () => false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email || '' } : null);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email || '' } : null);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    sessionStorage.setItem(LOGIN_FLAG, '1'); // noté dans le journal une fois l'accès vérifié
  };

  const signOut = async () => { await supabase.auth.signOut({ scope: 'local' }); };

  const requestReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin/reset-password` });
    if (error) throw error;
  };

  // Renvoie true si les autres appareils ont bien été déconnectés.
  const changePassword = async (next: string, current?: string) => {
    if (current !== undefined) await checkPassword(user?.email || '', current);
    const { error } = await supabase.auth.updateUser({ password: next });
    if (error) throw error;
    const { error: serr } = await supabase.auth.signOut({ scope: 'others' });
    return !serr;
  };

  return <AuthContext.Provider value={{ user, loading, signIn, signOut, requestReset, changePassword }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
