import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError, UsersAPI } from '../../lib/api';
import Spinner from '../customer/Spinner';

// Le serveur décide qui est administrateur ; être connecté ne suffit pas.
let verifiedUserId: string | null = null;

export default function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<'checking' | 'ok' | 'denied' | 'error'>(userId && verifiedUserId === userId ? 'ok' : 'checking');

  useEffect(() => {
    if (!userId || verifiedUserId === userId) return;
    UsersAPI.verifySession()
      .then(() => { verifiedUserId = userId; setState('ok'); })
      .catch(e => setState(e instanceof ApiError && e.status < 500 ? 'denied' : 'error'));
  }, [userId]);

  if (!loading && !user) return <Navigate to="/admin" replace />;
  if (state === 'ok') return <>{children}</>;
  return (
    <div className="min-h-screen bg-softgray flex flex-col items-center justify-center gap-4 px-6 text-center">
      {loading || state === 'checking' ? <Spinner /> : (
        <>
          <p className="text-sm text-ink/70 max-w-sm">
            {state === 'denied'
              ? 'Ce compte n’a pas accès à l’administration. S’il s’agit du vôtre, ajoutez son email à ADMIN_EMAILS dans Vercel puis redéployez.'
              : 'Impossible de vérifier votre accès. Vérifiez votre connexion puis rechargez la page.'}
          </p>
          <button onClick={() => signOut()} className="tap h-10 px-5 rounded-xl bg-burgundy text-white text-sm">Se déconnecter</button>
        </>
      )}
    </div>
  );
}
