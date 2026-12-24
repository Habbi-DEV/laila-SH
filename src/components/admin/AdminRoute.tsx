import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError, SystemAPI, UsersAPI } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { isIdle, LOGIN_FLAG, touch } from '../../lib/session';
import Spinner from '../customer/Spinner';
import AuthPage from './AuthPage';
import MfaStep from './MfaStep';
import { Btn } from './ui';

// Le serveur décide qui est administrateur ; être connecté ne suffit pas.
let verifiedUserId: string | null = null;

export default function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const { t } = useLang();
  const userId = user?.id;
  const [state, setState] = useState<'checking' | 'ok' | 'mfa' | 'denied' | 'error'>(userId && verifiedUserId === userId ? 'ok' : 'checking');

  useEffect(() => {
    if (loading) return;
    if (!userId) { verifiedUserId = null; return; }
    if (state !== 'checking') return;
    if (isIdle()) { signOut(); return; }
    let gone = false;
    UsersAPI.verifySession()
      .then(() => {
        verifiedUserId = userId;
        touch();
        if (sessionStorage.getItem(LOGIN_FLAG)) { sessionStorage.removeItem(LOGIN_FLAG); SystemAPI.logSecurity('login').catch(() => {}); }
        if (!gone) setState('ok');
      })
      .catch(e => { if (!gone) setState(!(e instanceof ApiError) || e.status === 0 || e.status >= 500 ? 'error' : e.data.code === 'MFA_REQUIRED' ? 'mfa' : 'denied'); });
    return () => { gone = true; };
  }, [userId, loading, state, signOut]);

  // La validation en deux étapes vient d'être activée depuis un autre appareil.
  useEffect(() => {
    const need = () => { verifiedUserId = null; setState('mfa'); };
    window.addEventListener('mfa-required', need);
    return () => window.removeEventListener('mfa-required', need);
  }, []);

  useEffect(() => {
    if (state !== 'ok') return;
    let last = 0;
    const seen = () => { if (Date.now() - last > 60_000) { last = Date.now(); if (isIdle()) signOut(); else touch(); } };
    const back = () => { if (!document.hidden) seen(); };
    seen();
    window.addEventListener('pointerdown', seen);
    window.addEventListener('keydown', seen);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('pointerdown', seen); window.removeEventListener('keydown', seen); document.removeEventListener('visibilitychange', back); };
  }, [state, signOut]);

  if (!loading && !user) return <Navigate to="/admin" replace />;
  if (state === 'ok') return <>{children}</>;
  if (state === 'mfa') return <MfaStep onDone={() => setState('checking')} />;
  if (loading || state === 'checking') return <div className="store admin min-h-dvh bg-softgray flex items-center justify-center"><Spinner /></div>;
  return (
    <AuthPage title={state === 'denied' ? t('Accès refusé', 'الدخول غير مسموح') : t('Vérification impossible', 'تعذّر التحقق')}
      text={state === 'denied'
        ? t('Ce compte n’a pas accès à l’administration. S’il s’agit du vôtre, ajoutez son email à ADMIN_EMAILS dans Vercel puis redéployez.', 'ليس لهذا الحساب حق دخول لوحة التحكم. إن كان حسابك، أضف بريده إلى ADMIN_EMAILS في Vercel ثم أعد النشر.')
        : t('Vérifiez votre connexion puis réessayez.', 'تحقق من الإنترنت ثم حاول مرة أخرى.')}>
      <div className="grid grid-cols-1 gap-2.5">
        {state === 'error' && <Btn tone="main" onClick={() => setState('checking')}>{t('Réessayer', 'إعادة المحاولة')}</Btn>}
        <Btn onClick={() => signOut()}>{t('Se déconnecter', 'تسجيل الخروج')}</Btn>
      </div>
    </AuthPage>
  );
}
