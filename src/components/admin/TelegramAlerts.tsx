import { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { SystemAPI, type TelegramStatus } from '../../lib/api';
import { adminError } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import { Btn, buttonLook, Card, Notice, useConfirm, type Msg } from './ui';

// Une alerte Telegram à chaque commande de la boutique. Le téléphone se lie en deux touches.
export default function TelegramAlerts({ onChange }: { onChange: () => void }) {
  const { t, lang } = useLang();
  const [dialog, ask] = useConfirm();
  const [data, setData] = useState<TelegramStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(() => SystemAPI.getTelegram().then(setData), []);
  useEffect(() => { load().catch(e => setMsg({ ok: false, text: adminError(e) })); }, [load]);

  const run = async (action: 'link' | 'test' | 'off', done: string) => {
    setBusy(action); setMsg(null);
    try {
      await SystemAPI.telegram(action, lang);
      setMsg({ ok: true, text: done });
    } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    if (action !== 'test') { await load().catch(() => {}); onChange(); }
    setBusy('');
  };
  const off = async () => {
    if (await ask({ title: t('Couper les alertes ?', 'إيقاف التنبيهات؟'), action: t('Couper', 'إيقاف'), danger: true, text: t('Les commandes continueront d’arriver dans l’administration.', 'ستستمر الطلبات في الوصول إلى لوحة التحكم.') })) run('off', t('Alertes coupées.', 'أُوقفت التنبيهات.'));
  };

  const on = !!data?.linked;
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${on ? 'bg-[#DFF5E6] text-[#17663A]' : 'bg-lavender text-burgundy'}`}><Send size={20} aria-hidden /></span>
        <div className="min-w-0"><h2 className="text-lg">{t('Alertes Telegram', 'تنبيهات Telegram')}</h2>
          <p className="text-[15px] text-ink/75 mt-0.5 break-words">{on
            ? <>{t('Chaque commande de la boutique est envoyée à', 'كل طلب جديد من المتجر يصل إلى')} <bdi className="font-semibold">{data?.name || 'Telegram'}</bdi></>
            : t('Recevez chaque nouvelle commande sur votre téléphone, avec le nom, le numéro et le montant.', 'يصلك كل طلب جديد على هاتفك، مع الاسم والرقم والمبلغ.')}</p></div>
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} className="mt-4" />
      {data && !data.ready && <p className="mt-4 rounded-[14px] bg-lavender p-3 text-[15px] break-words">{t('Il manque la clé du bot : ajoutez TELEGRAM_BOT_TOKEN dans Vercel, puis redéployez.', 'ينقص مفتاح البوت: أضف TELEGRAM_BOT_TOKEN في Vercel ثم أعد النشر.')}</p>}
      {data?.ready && !on && (
        <ol className="mt-4 space-y-3 text-[15px]">
          <li><p className="mb-2">{t('1. Ouvrez le bot et appuyez sur « Démarrer ».', '1. افتح البوت واضغط «ابدأ» (Start).')}</p>
            <a href={data.url} target="_blank" rel="noreferrer" className={`${buttonLook('main')} w-full`}><Send size={18} aria-hidden />{t('Ouvrir Telegram', 'فتح Telegram')}</a></li>
          <li><p className="mb-2">{t('2. Revenez ici pour terminer.', '2. ارجع إلى هنا لإتمام الربط.')}</p>
            <Btn busy={busy === 'link'} disabled={!!busy} onClick={() => run('link', t('C’est fait : un message vient d’arriver dans Telegram.', 'تم الربط، ووصلتك رسالة في Telegram.'))} className="w-full">{t('J’ai appuyé sur Démarrer', 'ضغطت على ابدأ')}</Btn></li>
        </ol>
      )}
      {data?.ready && on && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn busy={busy === 'test'} disabled={!!busy} onClick={() => run('test', t('Message d’essai envoyé.', 'أُرسلت رسالة التجربة.'))} className="flex-1">{t('Envoyer un essai', 'إرسال تجربة')}</Btn>
          <Btn tone="danger" busy={busy === 'off'} disabled={!!busy} onClick={off} className="flex-1">{t('Couper', 'إيقاف')}</Btn>
        </div>
      )}
      {dialog}
    </Card>
  );
}
