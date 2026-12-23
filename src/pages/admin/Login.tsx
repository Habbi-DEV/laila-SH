import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Mail, ArrowRight, Store } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { authMessage } from '../../lib/authMessage';

export default function AdminLogin() {
  const { signIn, requestReset } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);

  const toggleForgot = () => { setForgot(f => !f); setErr(''); setSent(false); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!email || (!forgot && !password)) { setErr('Veuillez remplir tous les champs'); return; }
    setLoading(true);
    try {
      if (forgot) {
        await requestReset(email);
        setSent(true);
        setLoading(false);
        return;
      }
      await signIn(email, password);
      navigate('/admin/dashboard');
    } catch (e) {
      setErr(authMessage(e));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-softgray flex flex-col">
      <div className="flex-1 flex items-center justify-center px-5">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-burgundy mb-4">
              <Store size={28} className="text-white" />
            </div>
            <h1 className="font-serif text-2xl">Laila Shoes</h1>
            <p className="serif-italic text-gold text-sm mt-1">Espace Administration</p>
          </div>

          <form onSubmit={submit} className="bg-white rounded-2xl p-6 shadow-card space-y-4">
            <div>
              <label className="text-xs text-ink/60 mb-1.5 block">Email</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@exemple.com"
                  className="w-full h-12 pl-10 pr-4 rounded-xl border border-bordergray bg-white text-sm focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition" />
              </div>
            </div>
            {forgot && !sent && <p className="text-xs text-ink/60">Vous recevrez un lien pour choisir un nouveau mot de passe.</p>}
            {!forgot && <div>
              <label className="text-xs text-ink/60 mb-1.5 block">Mot de passe</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••"
                  className="w-full h-12 pl-10 pr-4 rounded-xl border border-bordergray bg-white text-sm focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition" />
              </div>
            </div>}
            {sent && <p role="status" className="text-sm text-green-700 bg-green-100 rounded-lg py-2 px-3">Si un compte existe pour cette adresse, un lien vient d’être envoyé. Vérifiez aussi les spams.</p>}
            {err && <p role="alert" className="text-sm text-rose text-center bg-rose/5 rounded-lg py-2">{err}</p>}
            <button type="submit" disabled={loading || sent}
              className="tap w-full h-12 rounded-xl bg-burgundy text-white font-medium flex items-center justify-center gap-2 disabled:opacity-50">
              {loading ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <>{forgot ? 'Envoyer le lien' : 'Se connecter'} <ArrowRight size={18} /></>}
            </button>
            <button type="button" onClick={toggleForgot} className="tap block mx-auto text-xs text-burgundy underline underline-offset-2">
              {forgot ? 'Revenir à la connexion' : 'Mot de passe oublié ?'}
            </button>
          </form>

          <div className="text-center mt-6">
            <Link to="/" className="text-xs text-ink/50 tap">← Retour à la boutique</Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
