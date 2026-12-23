import { useState } from 'react';
import AdminShell from '../../components/admin/AdminShell';
import PasswordForm from '../../components/admin/PasswordForm';
import { useAuth } from '../../contexts/AuthContext';

export default function AdminAccount() {
  const { user } = useAuth();
  const [msg, setMsg] = useState('');
  return (
    <AdminShell title="Mot de passe">
      <div className="max-w-md">
        <h1 className="font-serif text-2xl">Mot de passe</h1>
        <p className="text-xs text-ink/50 mt-1 mb-4">{user?.email}</p>
        {msg && <p role="status" className="mb-4 rounded-xl bg-green-100 text-green-700 text-sm px-4 py-3">{msg}</p>}
        <PasswordForm askCurrent onDone={others =>
          setMsg(`Mot de passe changé.${others ? ' Vos autres appareils ont été déconnectés.' : ''}`)} />
      </div>
    </AdminShell>
  );
}
