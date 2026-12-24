import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import AuthPage from '../../components/admin/AuthPage';
import PasswordInput from '../../components/admin/PasswordInput';
import { Btn, Field, Notice, inputLook, type Msg } from '../../components/admin/ui';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage } from '../../lib/authMessage';
import { useLang } from '../../lib/i18n';
import { touch } from '../../lib/session';
import { usePageMeta } from '../../lib/usePageMeta';

export default function AdminLogin() {
  const { user, loading: checking, signIn, requestReset } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  usePageMeta(t('Administration', 'لوحة التحكم'));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null); setBusy(true);
    try {
      if (forgot) {
        await requestReset(email.trim());
        setMsg({ ok: true, text: t('Si un compte existe pour cette adresse, un lien vient d’être envoyé. Vérifiez aussi les spams.', 'إن كان لهذا البريد حساب، فقد أُرسل إليه رابط. راجع أيضًا الرسائل غير المرغوبة.') });
      } else {
        touch();
        await signIn(email.trim(), password);
        navigate('/admin/dashboard');
        return;
      }
    } catch (e) { setMsg({ ok: false, text: authMessage(e) }); }
    setBusy(false);
  };

  if (!checking && user && !busy) return <Navigate to="/admin/dashboard" replace />;
  return (
    <AuthPage title={forgot ? t('Mot de passe oublié', 'نسيت كلمة المرور') : t('Administration', 'لوحة التحكم')}
      text={forgot ? t('Vous recevrez un lien pour en choisir un nouveau.', 'سيصلك رابط لاختيار كلمة مرور جديدة.') : t('Connectez-vous pour gérer la boutique.', 'سجّل الدخول لإدارة المتجر.')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('Email', 'البريد الإلكتروني')}>
          <input type="email" required dir="ltr" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className={inputLook} />
        </Field>
        {!forgot && <Field label={t('Mot de passe', 'كلمة المرور')}><PasswordInput required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>}
        <Notice msg={msg} className="" />
        <Btn type="submit" tone="main" busy={busy} disabled={forgot && msg?.ok} className="w-full">{forgot ? t('Envoyer le lien', 'إرسال الرابط') : t('Se connecter', 'دخول')}</Btn>
        <button type="button" onClick={() => { setForgot(f => !f); setMsg(null); }} className="tap block mx-auto h-11 px-3 text-sm font-semibold text-burgundy">
          {forgot ? t('Revenir à la connexion', 'العودة إلى الدخول') : t('Mot de passe oublié ?', 'نسيت كلمة المرور؟')}
        </button>
      </form>
    </AuthPage>
  );
}
