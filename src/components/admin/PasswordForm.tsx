import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage, MIN_PASSWORD } from '../../lib/authMessage';

const input = 'w-full h-12 px-4 rounded-xl border border-bordergray bg-white text-sm focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition';

function Field({ id, label, value, onChange, autoComplete, show }: {
  id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; show: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-xs text-ink/60 mb-1.5 block">{label}</label>
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        autoComplete={autoComplete} required className={input} />
    </div>
  );
}

// `askCurrent` : changement depuis l'administration. Sans : arrivée par le lien reçu par email.
export default function PasswordForm({ askCurrent, onDone }: { askCurrent: boolean; onDone: (othersSignedOut: boolean) => void }) {
  const { user, changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (next.length < MIN_PASSWORD) return setErr(`Choisissez au moins ${MIN_PASSWORD} caractères.`);
    if (next !== again) return setErr('Les deux nouveaux mots de passe sont différents.');
    if (askCurrent && next === current) return setErr('Le nouveau mot de passe doit être différent de l’actuel.');
    setBusy(true);
    try {
      const othersSignedOut = await changePassword(next, askCurrent ? current : undefined);
      setCurrent(''); setNext(''); setAgain('');
      onDone(othersSignedOut);
    } catch (e) {
      setErr(authMessage(e, askCurrent ? 'Mot de passe actuel incorrect.' : undefined));
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl p-6 shadow-card space-y-4">
      {/* Permet au gestionnaire de mots de passe de mettre à jour le bon compte */}
      <input type="email" value={user?.email || ''} autoComplete="username" readOnly hidden />
      {askCurrent && <Field id="pw-current" label="Mot de passe actuel" value={current} onChange={setCurrent} autoComplete="current-password" show={show} />}
      <Field id="pw-new" label={`Nouveau mot de passe (${MIN_PASSWORD} caractères minimum)`} value={next} onChange={setNext} autoComplete="new-password" show={show} />
      <Field id="pw-again" label="Répétez le nouveau mot de passe" value={again} onChange={setAgain} autoComplete="new-password" show={show} />
      <label className="flex items-center gap-2 text-xs text-ink/60">
        <input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Afficher les mots de passe
      </label>
      {err && <p role="alert" className="text-sm text-rose text-center bg-rose/5 rounded-lg py-2 px-3">{err}</p>}
      <button type="submit" disabled={busy} className="tap w-full h-12 rounded-xl bg-burgundy text-white font-medium disabled:opacity-50">
        {busy ? 'Enregistrement…' : 'Enregistrer'}
      </button>
    </form>
  );
}
