import { useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage } from '../../lib/authMessage';
import { useLang } from '../../lib/i18n';
import supabase from '../../lib/supabase';
import AuthPage from './AuthPage';
import CodeInput from './CodeInput';
import { Btn, Notice, type Msg } from './ui';

// Seconde étape de la connexion : code de l'application de validation.
export default function MfaStep({ onDone }: { onDone: () => void }) {
  const { t } = useLang();
  const { signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true); setMsg(null);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      // Le code peut venir de n'importe lequel des téléphones enregistrés.
      let last: unknown = null;
      for (const f of data.totp) {
        const { error: verr } = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
        if (!verr) { onDone(); return; }
        last = verr;
        if ((verr as { code?: string }).code !== 'mfa_verification_failed') break;
      }
      throw last || new Error('MFA');
    } catch (e) { setMsg({ ok: false, text: authMessage(e) }); setCode(''); }
    setBusy(false);
  };

  return (
    <AuthPage title={t('Code de validation', 'رمز التحقق')} text={t('Ouvrez votre application de validation et saisissez le code affiché pour Laila Shoes.', 'افتح تطبيق التحقق وأدخل الرمز الظاهر أمام Laila Shoes.')}>
      <form onSubmit={submit} className="space-y-4">
        <CodeInput value={code} onChange={setCode} />
        <Notice msg={msg} className="" />
        <Btn type="submit" tone="main" busy={busy} disabled={code.length !== 6} className="w-full">{t('Valider', 'تأكيد')}</Btn>
        <button type="button" onClick={() => signOut()} className="tap block mx-auto h-11 px-3 text-sm font-semibold text-burgundy">{t('Utiliser un autre compte', 'استعمال حساب آخر')}</button>
      </form>
    </AuthPage>
  );
}
