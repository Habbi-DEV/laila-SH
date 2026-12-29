import { useCallback, useEffect, useState } from 'react';
import { Camera, Copy, ExternalLink, MessageCircle, RefreshCw, Trash2, UserRound } from 'lucide-react';
import { MessengerAPI, type BotChannel, type MessengerStatus } from '../../lib/api';
import { adminError } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import { Btn, buttonLook, Card, IconBtn, Notice, useConfirm, type Msg } from './ui';

const CHANNELS = {
  messenger: { name: 'Messenger', icon: MessageCircle, inbox: 'https://business.facebook.com/latest/inbox', keys: ['META_PAGE_TOKEN', 'META_APP_SECRET'] },
  instagram: { name: 'Instagram', icon: Camera, inbox: 'https://www.instagram.com/direct/inbox/', keys: ['INSTAGRAM_TOKEN', 'INSTAGRAM_APP_SECRET'] },
};

// Interrupteur des réponses automatiques sur Messenger ou Instagram, et conversations récentes.
export default function MessengerBot({ channel, model, modelName, free }: { channel: BotChannel; model: string; modelName: string; free: boolean }) {
  const { t, lang } = useLang();
  const { name: app, icon: Icon, inbox, keys } = CHANNELS[channel];
  const [dialog, ask] = useConfirm();
  const [data, setData] = useState<MessengerStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(() => MessengerAPI.status(channel).then(setData).catch(e => setMsg({ ok: false, text: adminError(e) })), [channel]);
  useEffect(() => { load(); }, [load]);

  const run = async (key: string, body: Parameters<typeof MessengerAPI.act>[1], done: string) => {
    setBusy(key); setMsg(null);
    try { setData(await MessengerAPI.act(channel, body)); setMsg({ ok: true, text: done }); } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };
  const on = async () => {
    if (await ask({
      title: t(`Allumer sur ${app} ?`, `تشغيل البوت في ${app}؟`), action: t('Allumer', 'تشغيل'),
      text: <>
        <p>{t(`L’assistant répondra tout seul aux vraies clientes, avec ${modelName}.`, `سيرد البوت وحده على الزبونات الحقيقيات، بنموذج ${modelName}.`)}</p>
        {free && <p className="mt-2 font-semibold">{t('Activez d’abord le paiement chez Google : avec l’offre gratuite, il peut réutiliser les messages des clientes.', 'فعّل الدفع في Google أولًا: في الخطة المجانية قد تستعمل Google رسائل الزبونات.')}</p>}
      </>,
    })) run('on', { action: 'on', model }, t(`L’assistant répond sur ${app}.`, `البوت يرد الآن في ${app}.`));
  };
  const off = async () => {
    if (await ask({ title: t('Éteindre l’assistant ?', 'إيقاف البوت؟'), action: t('Éteindre', 'إيقاف'), danger: true, text: t('Vous répondrez vous-même à toutes les clientes.', 'سترد أنت على كل الزبونات.') })) run('off', { action: 'off' }, t('Assistant éteint.', 'أُوقف البوت.'));
  };
  const remove = async (chat: string) => {
    if (await ask({
      title: t('Supprimer cette conversation ?', 'حذف هذه المحادثة؟'), action: t('Supprimer', 'حذف'), danger: true,
      text: t(`Elle disparaît du site. Supprimez-la aussi dans ${app} et, s’il y en a, les alertes Telegram.`, `تُحذف من الموقع نهائيًا. احذفها أيضًا من ${app}، واحذف تنبيهاتها من Telegram إن وجدت.`),
    })) run(chat, { action: 'delete', chat }, t('Conversation supprimée.', 'حُذفت المحادثة.'));
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setMsg({ ok: true, text: t('Copié.', 'تم النسخ.') }); } catch { setMsg({ ok: false, text: t('Copie impossible : sélectionnez le texte.', 'تعذر النسخ: حدد النص وانسخه.') }); }
  };
  const when = (d: string) => new Date(d).toLocaleString(lang === 'fr' ? 'fr-FR' : 'ar-DZ', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${data?.on ? 'bg-[#DFF5E6] text-[#17663A]' : 'bg-lavender text-burgundy'}`}><Icon size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1"><h2 className="text-lg">{app}</h2>
          <p className="text-[15px] text-ink/75 mt-0.5 break-words">{!data ? t('Vérification…', 'جارٍ التحقق…')
            : data.on ? <>{t('L’assistant répond sur', 'البوت يرد في')} <bdi className="font-semibold">{data.page}</bdi></>
              : data.ready ? t('Éteint : aucune cliente ne reçoit de réponse automatique.', 'متوقف: لا تصل أي زبونة إلى رد آلي.') : t('Pas encore relié.', 'غير مربوط بعد.')}</p></div>
        {data?.ready && <IconBtn label={t('Actualiser', 'تحديث')} icon={RefreshCw} onClick={load} />}
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} className="mt-4" />
      {data && !data.ready && <p className="mt-4 rounded-[14px] bg-lavender p-3 text-[15px]">{t('Ajoutez ces deux clés dans Vercel, puis redéployez :', 'أضف هذين المفتاحين في Vercel ثم أعد النشر:')} {keys.map(k => <bdi key={k} className="block mt-1 font-mono text-sm break-all">{k}</bdi>)}</p>}
      {data?.ready && (
        <>
          <div className="mt-4">{data.on
            ? <Btn tone="danger" busy={busy === 'off'} disabled={!!busy} onClick={off} className="w-full">{t('Éteindre l’assistant', 'إيقاف البوت')}</Btn>
            : <Btn tone="main" busy={busy === 'on'} disabled={!!busy || !model} onClick={on} className="w-full">{t('Allumer l’assistant', 'تشغيل البوت')}</Btn>}</div>
          {data.on && data.manual && <p className="mt-4 rounded-[14px] bg-lavender p-3 text-[15px]">{t('Dans Meta, la page doit être abonnée à :', 'في Meta، يجب أن تكون الصفحة مشتركة في:')} <bdi className="block mt-1 font-mono text-sm break-words">messages, message_echoes, messaging_postbacks</bdi></p>}
          <details className="mt-4 text-[15px]">
            <summary className="cursor-pointer font-semibold text-burgundy">{t('À recopier dans Meta (Webhooks)', 'للنسخ إلى Meta (Webhooks)')}</summary>
            {([['Callback URL', data.webhook!], ['Verify token', data.word!]]).map(([name, value]) => (
              <div key={name} className="mt-2 flex items-center gap-2 rounded-[14px] bg-lavender ps-3 py-1">
                <span className="min-w-0 flex-1"><bdi className="block text-[13px] text-ink/70">{name}</bdi><bdi className="block font-mono text-[13px] break-all">{value}</bdi></span>
                <IconBtn label={t(`Copier ${name}`, `نسخ ${name}`)} icon={Copy} onClick={() => copy(value)} />
              </div>
            ))}
          </details>
          {!!data.chats?.length && (
            <div className="mt-5">
              <h3 className="font-semibold">{t('Conversations récentes', 'آخر المحادثات')}</h3>
              <ul className="mt-1 divide-y divide-bordergray">
                {data.chats.map(c => (
                  <li key={c.id} className="py-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className="text-[15px] break-words line-clamp-2">{c.last || '…'}</p>
                        <p className="mt-0.5 text-[13px] text-ink/70">{when(c.updated_at)}</p>
                      </div>
                      <IconBtn label={t('Supprimer la conversation', 'حذف المحادثة')} icon={Trash2} disabled={!!busy} onClick={() => remove(c.id)} />
                    </div>
                    {(c.needs_human || c.paused) && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className={`flex items-center gap-1.5 text-[13px] font-semibold ${c.needs_human ? 'text-rose' : 'text-ink/70'}`}><UserRound size={15} aria-hidden />{c.needs_human ? t('Attend votre réponse', 'تنتظر ردك') : t('Vous gérez cette conversation', 'أنت تتولى هذه المحادثة')}</span>
                        <Btn small tone="soft" busy={busy === c.id} disabled={!!busy} onClick={() => run(c.id, { action: 'resume', chat: c.id }, t('L’assistant reprend cette conversation.', 'عاد البوت إلى هذه المحادثة.'))}>{t('Rendre à l’assistant', 'أعدها إلى البوت')}</Btn>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <a href={inbox} target="_blank" rel="noopener noreferrer" className={`${buttonLook('line')} mt-2 w-full`}><ExternalLink size={18} aria-hidden />{t('Ouvrir la messagerie', 'فتح الرسائل')}</a>
            </div>
          )}
        </>
      )}
      {dialog}
    </Card>
  );
}
