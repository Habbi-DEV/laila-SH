import { Link, useNavigate } from 'react-router-dom';
import AdminRoute from '../../components/admin/AdminRoute';
import AuthPage from '../../components/admin/AuthPage';
import PasswordForm from '../../components/admin/PasswordForm';
import { buttonLook } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import { useLang } from '../../lib/i18n';
import { touch } from '../../lib/session';
import { openedFromRecovery } from '../../lib/supabase';

if (openedFromRecovery) touch(); // le lien vaut une nouvelle connexion

// Page ouverte par le lien « mot de passe oublié » reçu par email. AdminRoute demande d'abord
// le code de validation si les deux étapes sont activées.
export default function ResetPassword() {
  const { user, loading } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const title = t('Nouveau mot de passe', 'كلمة مرور جديدة');
  if (loading) return <AuthPage title={title}><Spinner /></AuthPage>;
  if (user && openedFromRecovery) {
    return (
      <AdminRoute>
        <AuthPage title={title}><PasswordForm askCurrent={false} onDone={() => navigate('/admin/dashboard', { replace: true })} /></AuthPage>
      </AdminRoute>
    );
  }
  return (
    <AuthPage title={title} text={t('Ce lien n’est plus valable. Demandez-en un nouveau depuis la page de connexion.', 'لم يعد هذا الرابط صالحًا. اطلب رابطًا جديدًا من صفحة الدخول.')}>
      <Link to="/admin" className={`${buttonLook('main')} w-full`}>{t('Page de connexion', 'صفحة الدخول')}</Link>
    </AuthPage>
  );
}
