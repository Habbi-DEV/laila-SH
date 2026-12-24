import { useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { SystemAPI } from '../../lib/api';
import { authMessage, MIN_PASSWORD } from '../../lib/authMessage';
import { useLang } from '../../lib/i18n';
import PasswordInput from './PasswordInput';
import { Btn, Field, Notice, type Msg } from './ui';

// `askCurrent` : changement depuis l'administration. Sans : arrivée par le lien reçu par email.
export default function PasswordForm({ askCurrent, onDone }: { askCurrent: boolean; onDone: (othersSignedOut: boolean) => void }) {
  const { user, changePassword } = useAuth();
  const { t } = useLang();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const bad = (text: string) => setMsg({ ok: false, text });
    if (next.length < MIN_PASSWORD) return bad(t(`Choisissez au moins ${MIN_PASSWORD} caractères.`, `اختر ${MIN_PASSWORD} أحرف على الأقل.`));
    if (next !== again) return bad(t('Les deux nouveaux mots de passe sont différents.', 'كلمتا المرور الجديدتان غير متطابقتين.'));
    if (askCurrent && next === current) return bad(t('Le nouveau mot de passe doit être différent de l’actuel.', 'يجب أن تختلف كلمة المرور الجديدة عن الحالية.'));
    setBusy(true);
    try {
      const othersSignedOut = await changePassword(next, askCurrent ? current : undefined);
      SystemAPI.logSecurity('password').catch(() => {});
      setCurrent(''); setNext(''); setAgain('');
      onDone(othersSignedOut);
    } catch (e) {
      bad(authMessage(e, askCurrent ? t('Mot de passe actuel incorrect.', 'كلمة المرور الحالية غير صحيحة.') : undefined));
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* Permet au gestionnaire de mots de passe de mettre à jour le bon compte */}
      <input type="email" value={user?.email || ''} autoComplete="username" readOnly hidden />
      {askCurrent && <Field label={t('Mot de passe actuel', 'كلمة المرور الحالية')}><PasswordInput required value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" /></Field>}
      <Field label={t('Nouveau mot de passe', 'كلمة المرور الجديدة')} hint={t(`${MIN_PASSWORD} caractères minimum. Une phrase courte est facile à retenir.`, `${MIN_PASSWORD} أحرف على الأقل. جملة قصيرة يسهل تذكّرها.`)}>
        <PasswordInput required value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" />
      </Field>
      <Field label={t('Répétez le nouveau mot de passe', 'أعد كتابة كلمة المرور الجديدة')}><PasswordInput required value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" /></Field>
      <Notice msg={msg} className="" />
      <Btn type="submit" tone="main" busy={busy} className="w-full">{t('Enregistrer', 'حفظ')}</Btn>
    </form>
  );
}
