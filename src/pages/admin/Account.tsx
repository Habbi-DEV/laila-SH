import { useCallback, useEffect, useState } from 'react';
import AdminShell from '../../components/admin/AdminShell';
import InstallCard from '../../components/admin/InstallCard';
import PasswordForm from '../../components/admin/PasswordForm';
import TelegramAlerts from '../../components/admin/TelegramAlerts';
import TwoStep from '../../components/admin/TwoStep';
import { Btn, Card, Notice, PageHead, type Msg } from '../../components/admin/ui';
import { useAuth } from '../../contexts/AuthContext';
import { SystemAPI } from '../../lib/api';
import { adminError, dateTime, describeEvent } from '../../lib/admin';
import { authMessage } from '../../lib/authMessage';
import { useLang } from '../../lib/i18n';
import supabase from '../../lib/supabase';
import type { AdminEvent } from '../../lib/types';

function device(ua: string) {
  const os = /iPhone|iPad|Android/.exec(ua)?.[0] || /Windows|Mac OS|Linux/.exec(ua)?.[0] || '';
  const app = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, app].filter(Boolean).join(' · ');
}

export default function AdminAccount() {
  const { user } = useAuth();
  const { t } = useLang();
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => SystemAPI.getEvents().then(setEvents).catch(e => setErr(adminError(e))), []);
  useEffect(() => { load(); }, [load]);

  const others = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    setMsg(error ? { ok: false, text: authMessage(error) } : { ok: true, text: t('Vos autres appareils sont déconnectés. Un appareil déjà ouvert peut garder l’accès jusqu’à une heure.', 'سُجّل خروج أجهزتك الأخرى. قد يبقى جهاز مفتوح متصلًا لمدة تصل إلى ساعة.') });
    setBusy(false);
  };

  return (
    <AdminShell title={t('Sécurité', 'الحماية')}>
      <PageHead title={t('Sécurité', 'الحماية')} text={<bdi>{user?.email}</bdi>} />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        <div className="space-y-4">
          <TelegramAlerts onChange={load} />
          <TwoStep />
          <InstallCard />
          <Card><h2 className="text-lg mb-4">{t('Changer le mot de passe', 'تغيير كلمة المرور')}</h2>
            <PasswordForm askCurrent onDone={o => { setMsg({ ok: true, text: `${t('Mot de passe changé.', 'غُيّرت كلمة المرور.')}${o ? ` ${t('Vos autres appareils ont été déconnectés.', 'سُجّل خروج أجهزتك الأخرى.')}` : ''}` }); load(); window.scrollTo(0, 0); }} /></Card>
          <Card><h2 className="text-lg">{t('Autres appareils', 'الأجهزة الأخرى')}</h2><p className="text-[15px] text-ink/75 mt-1 mb-4">{t('Un téléphone perdu ou un ordinateur partagé ? Déconnectez tout sauf cet appareil.', 'ضاع هاتفك أو دخلت من جهاز مشترك؟ أخرج كل الأجهزة ما عدا هذا.')}</p>
            <Btn busy={busy} onClick={others} className="w-full">{t('Déconnecter les autres appareils', 'تسجيل خروج الأجهزة الأخرى')}</Btn></Card>
        </div>
        <Card>
          <h2 className="text-lg">{t('Journal d’activité', 'سجل النشاط')}</h2>
          <p className="text-[15px] text-ink/75 mt-1 mb-3">{t('Les 100 dernières actions. Une connexion que vous ne reconnaissez pas ? Changez le mot de passe.', 'آخر 100 عملية. إن رأيت دخولًا لا تعرفه، غيّر كلمة المرور.')}</p>
          {err ? <Notice msg={{ ok: false, text: err }} className="" /> : !events ? null : !events.length ? <p className="py-6 text-center text-ink/70">{t('Rien pour le moment', 'لا شيء بعد')}</p> : (
            <ul className="divide-y divide-bordergray max-h-[640px] overflow-y-auto">{events.map(e => (
              <li key={e.id} className="py-3"><p className="text-[15px] break-words">{e.order_id && <b>{t(`Commande ${e.order_id}`, `طلب ${e.order_id}`)} · </b>}{describeEvent(e)}</p>
                <p className="text-[13px] text-ink/70">{dateTime(e.created_at)}{e.detail.device ? <> · <bdi>{device(String(e.detail.device))}</bdi></> : null}</p></li>
            ))}</ul>
          )}
        </Card>
      </div>
    </AdminShell>
  );
}
