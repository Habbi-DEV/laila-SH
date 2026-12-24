import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { SystemAPI } from '../../lib/api';
import { day } from '../../lib/admin';
import { authMessage } from '../../lib/authMessage';
import { useLang } from '../../lib/i18n';
import supabase from '../../lib/supabase';
import CodeInput from './CodeInput';
import { Btn, Card, Notice, Sheet, useConfirm, type Msg } from './ui';

interface Factor { id: string; friendly_name?: string; created_at: string }
interface Setup { id: string; qr: string; secret: string }

// Validation en deux étapes : un code du téléphone en plus du mot de passe. Facultative.
export default function TwoStep() {
  const { t } = useLang();
  const [dialog, ask] = useConfirm();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const fail = (e: unknown) => setMsg({ ok: false, text: authMessage(e) });

  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    setFactors(data.totp);
    return data.all;
  }, []);
  useEffect(() => { load().catch(e => setMsg({ ok: false, text: authMessage(e) })); }, [load]);

  const start = async () => {
    setBusy(true); setMsg(null); setCode('');
    try {
      // Une activation abandonnée laisse un appareil jamais validé : on repart de zéro.
      for (const f of (await load()).filter(x => x.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Laila Shoes', friendlyName: `Laila ${new Date().toISOString().slice(0, 19)}` });
      if (error) throw error;
      setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!setup || code.length !== 6) return;
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code });
      if (error) throw error;
      SystemAPI.logSecurity('mfa_on').catch(() => {});
      await load();
      setSetup(null);
      setMsg({ ok: true, text: t('Activé. Un code sera demandé à chaque connexion.', 'تم التفعيل. سيُطلب الرمز عند كل دخول.') });
    } catch (e) { fail(e); setCode(''); }
    setBusy(false);
  };

  const remove = async (f: Factor) => {
    const last = factors?.length === 1;
    if (!await ask({
      title: t('Retirer cet appareil ?', 'إزالة هذا الجهاز؟'), action: t('Retirer', 'إزالة'), danger: true,
      text: last ? t('C’est le seul : le mot de passe suffira de nouveau pour entrer dans l’administration.', 'هو الجهاز الوحيد، وستكفي كلمة المرور وحدها للدخول إلى لوحة التحكم.') : t('Ses codes ne fonctionneront plus.', 'لن تعمل رموزه بعد الآن.'),
    })) return;
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (error) throw error;
      SystemAPI.logSecurity('mfa_off').catch(() => {});
      await supabase.auth.refreshSession();
      await load();
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const on = !!factors?.length;
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${on ? 'bg-[#DFF5E6] text-[#17663A]' : 'bg-lavender text-burgundy'}`}><ShieldCheck size={21} aria-hidden /></span>
        <div><h2 className="text-lg">{t('Validation en deux étapes', 'التحقق بخطوتين')}</h2>
          <p className="text-[15px] text-ink/75 mt-0.5">{on ? t('Activée : sans votre téléphone, le mot de passe ne suffit pas.', 'مفعّل: كلمة المرور وحدها لا تكفي دون هاتفك.') : t('Un code de votre téléphone en plus du mot de passe. Même volé, le mot de passe ne suffira plus.', 'رمز من هاتفك إضافة إلى كلمة المرور. حتى لو سُرقت كلمة المرور، لن تكفي للدخول.')}</p></div>
      </div>
      {!setup && <Notice msg={msg} onClose={() => setMsg(null)} className="mt-4" />}
      {on && <ul className="mt-4 divide-y divide-bordergray border-y border-bordergray">{factors!.map((f, i) => (
        <li key={f.id} className="flex items-center gap-3 py-2.5"><Smartphone size={19} aria-hidden className="text-burgundy" /><span className="flex-1 text-[15px]">{t(`Appareil ${i + 1}`, `الجهاز ${i + 1}`)}<span className="block text-sm text-ink/70">{t('Ajouté le', 'أُضيف في')} {day(f.created_at)}</span></span><Btn small tone="danger" disabled={busy} onClick={() => remove(f)}>{t('Retirer', 'إزالة')}</Btn></li>
      ))}</ul>}
      {factors?.length === 1 && <p className="mt-3 text-sm text-[#6B4200] bg-[#FFF3D6] rounded-[14px] p-3">{t('Ajoutez un deuxième téléphone : si vous perdez celui-ci, vous pourrez encore entrer.', 'أضف هاتفًا ثانيًا، حتى تستطيع الدخول إن ضاع هذا الهاتف.')}</p>}
      {factors && <Btn tone={on ? 'soft' : 'main'} busy={busy && !setup} onClick={start} className="w-full mt-4">{on ? t('Ajouter un autre appareil', 'إضافة جهاز آخر') : t('Activer', 'تفعيل')}</Btn>}
      {setup && (
        <Sheet small title={t('Ajouter votre téléphone', 'إضافة هاتفك')} onClose={() => setSetup(null)}>
          <form onSubmit={confirm} className="space-y-4 text-[15px]">
            <p>{t('1. Installez Google Authenticator, puis scannez ce code avec l’application.', '1. ثبّت تطبيق Google Authenticator ثم امسح هذا الرمز به.')}</p>
            <img src={setup.qr} alt={t('Code QR', 'رمز QR')} className="w-48 h-48 mx-auto bg-white" />
            <details><summary className="cursor-pointer py-2.5 font-semibold text-burgundy">{t('L’application est sur ce même téléphone ?', 'التطبيق على هذا الهاتف نفسه؟')}</summary>
              <p className="mt-2">{t('Choisissez « Saisir une clé » dans l’application et collez :', 'اختر «إدخال مفتاح الإعداد» في التطبيق والصق:')}</p><code dir="ltr" className="mt-1.5 block select-all break-all rounded-[12px] bg-lavender p-3 text-sm">{setup.secret}</code></details>
            <p>{t('2. Saisissez le code à 6 chiffres affiché.', '2. أدخل الرمز المكوّن من 6 أرقام.')}</p>
            <CodeInput value={code} onChange={setCode} />
            <Notice msg={msg} className="" />
            <Btn type="submit" tone="main" busy={busy} disabled={code.length !== 6} className="w-full">{t('Activer', 'تفعيل')}</Btn>
          </form>
        </Sheet>
      )}
      {dialog}
    </Card>
  );
}
