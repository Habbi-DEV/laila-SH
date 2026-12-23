import { Link, useNavigate } from 'react-router-dom';
import PasswordForm from '../../components/admin/PasswordForm';
import Spinner from '../../components/customer/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { openedFromRecovery } from '../../lib/supabase';

// Page ouverte par le lien « mot de passe oublié » reçu par email.
export default function ResetPassword() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-softgray flex items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <h1 className="font-serif text-2xl text-center mb-6">Nouveau mot de passe</h1>
        {loading ? <Spinner /> : user && openedFromRecovery ? (
          <PasswordForm askCurrent={false} onDone={() => navigate('/admin/dashboard', { replace: true })} />
        ) : (
          <div className="bg-white rounded-2xl p-6 shadow-card text-center space-y-4">
            <p className="text-sm text-ink/70">Ce lien n’est plus valable. Demandez-en un nouveau depuis la page de connexion.</p>
            <Link to="/admin" className="tap inline-flex items-center h-11 px-5 rounded-xl bg-burgundy text-white text-sm">Page de connexion</Link>
          </div>
        )}
      </div>
    </div>
  );
}
