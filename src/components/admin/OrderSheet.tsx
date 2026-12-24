import { useEffect, useState } from 'react';
import { Ban, Check, CheckCheck, FileText, GitMerge, MessageCircle, Pencil, Phone, PhoneMissed, ShieldAlert, Truck, Undo2 } from 'lucide-react';
import { ApiError, OrdersAPI, UsersAPI, type CarrierHub } from '../../lib/api';
import { adminError, ago, CALLS, canEdit, da, dateTime, describeEvent, hasParcel, itemsTotal, ltr, orderMessage, STATUSES, statusName, whatsapp } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import { sizeLabel } from '../../lib/sizes';
import type { AdminEvent, Order } from '../../lib/types';
import { WILAYA_AR } from '../../lib/wilayas';
import { Btn, buttonLook, inputLook, Notice, Sheet, StatusBadge, useConfirm, type Msg } from './ui';

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="border-t border-bordergray pt-4"><h3 className="text-base mb-2.5">{title}</h3>{children}</section>;

export default function OrderSheet({ order: o, siblings, onClose, onEdit, refresh }: { order: Order; siblings: Order[]; onClose: () => void; onEdit: () => void; refresh: () => Promise<void> }) {
  const { t, lang } = useLang();
  const [dialog, ask] = useConfirm();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [hubs, setHubs] = useState<CarrierHub[] | null>(null);
  const [note, setNote] = useState('');
  const [events, setEvents] = useState<AdminEvent[]>([]);

  const stamp = `${o.id}-${o.status}-${o.rev}-${o.calls}-${o.note}-${o.tracking_number}`;
  useEffect(() => {
    let stale = false;
    OrdersAPI.getEvents(o.id).then(e => { if (!stale) setEvents(e); }).catch(() => {}); // l'historique n'est pas indispensable
    return () => { stale = true; };
  }, [o.id, stamp]);

  const run = async (key: string, action: () => Promise<unknown>, done = '') => {
    setBusy(key); setMsg(null);
    try {
      await action();
      if (done) setMsg({ ok: true, text: done });
    } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    await refresh();
    setBusy('');
  };

  const setStatus = async (status: string) => {
    const back = ['cancelled', 'returned'].includes(status) && !['cancelled', 'returned'].includes(o.status);
    if (back && !await ask({
      title: status === 'cancelled' ? t('Annuler cette commande ?', 'إلغاء هذا الطلب؟') : t('Marquer comme retournée ?', 'تسجيل الطلب كمُرجع؟'),
      action: status === 'cancelled' ? t('Annuler la commande', 'إلغاء الطلب') : t('Retournée', 'مُرجع'), danger: true,
      text: <>
        <p>{t('Les articles reviennent dans le stock.', 'ستعود القطع إلى المخزون.')}</p>
        {status === 'cancelled' && hasParcel(o) && <p className="mt-2 font-semibold text-rose">{t(`Le colis ${o.tracking_number} existe chez ZR Express : annulez-le aussi dans votre espace ZR Express.`, `الطرد ${ltr(o.tracking_number)} موجود لدى ZR Express. ألغِه أيضًا من حسابك لديهم.`)}</p>}
      </>,
    })) return;
    await run(status, () => OrdersAPI.updateOrderStatus(o.id, status));
  };

  const ship = async (hubId?: string) => {
    if (!hubId && !await ask({
      title: t('Envoyer à ZR Express ?', 'إرسال إلى ZR Express؟'), action: t('Créer le colis', 'إنشاء الطرد'),
      text: t(`Un vrai colis de ${da(Number(o.total))} sera créé pour ${o.customer_name}, ${o.city}.`, `سيُنشأ طرد حقيقي بمبلغ ${da(Number(o.total))} باسم ${o.customer_name}، ${o.city}.`),
    })) return;
    setBusy('ship'); setMsg(null); setHubs(null);
    try {
      const r = await OrdersAPI.createShippingParcel(o.id, hubId);
      setMsg({ ok: true, text: `${t(`Colis créé : ${r.tracking_number}.`, `أُنشئ الطرد برقم ${ltr(r.tracking_number)}.`)}${r.note ? ` ${r.note}` : ''}` });
    } catch (e) {
      if (e instanceof ApiError && e.data.code === 'choose_hub') setHubs(e.data.hubs || []);
      else setMsg({ ok: false, text: adminError(e) });
    }
    await refresh();
    setBusy('');
  };

  // Le lien du bordereau expire : on en demande un nouveau à chaque impression.
  // L'onglet s'ouvre avant la réponse, sinon le navigateur le bloque.
  const openLabel = async () => {
    setMsg(null);
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const { url } = await OrdersAPI.getLabel(o.id);
      if (tab) tab.location.href = url; else window.location.href = url;
    } catch (e) { tab?.close(); setMsg({ ok: false, text: adminError(e) }); }
  };

  const merge = async () => {
    const ids = siblings.map(s => s.id);
    if (await ask({
      title: t('Regrouper ces commandes ?', 'جمع هذه الطلبات؟'), action: t('Regrouper', 'جمع'),
      text: t(`Les articles des commandes ${ids.join(', ')} passeront dans la commande ${o.id}, avec une seule livraison.`, `ستنتقل قطع الطلبات ${ids.join('، ')} إلى الطلب ${o.id}، بتوصيل واحد.`),
    })) await run('merge', () => OrdersAPI.mergeOrders(o.id, ids), t('Commandes regroupées.', 'جُمعت الطلبات.'));
  };

  const block = async (on: boolean) => {
    if (on && !await ask({
      title: t('Bloquer ce client ?', 'حظر هذا الزبون؟'), action: t('Bloquer', 'حظر'), danger: true,
      text: t(`Le numéro ${o.phone} ne pourra plus commander sur le site.`, `لن يستطيع الرقم ${o.phone} الطلب من الموقع.`),
    })) return;
    await run('block', () => UsersAPI.updateCustomer({ phone: o.phone, is_blacklisted: on, name: o.customer_name }));
  };

  const wa = whatsapp(o.phone, orderMessage(o));
  const s = o.shipping;
  const canShip = canEdit(o) || (o.tracking_is_fake && o.status === 'shipped');
  const wilaya = s ? (lang === 'ar' ? WILAYA_AR[s.wilaya_id] || s.wilaya_name : s.wilaya_name) : '';

  const footer = o.status === 'pending' ? <Btn tone="main" icon={Check} busy={busy === 'confirmed'} disabled={!!busy} onClick={() => setStatus('confirmed')} className="w-full">{t('Le client confirme', 'الزبون أكّد الطلب')}</Btn>
    : canShip ? (
      <div className="grid grid-cols-2 gap-2.5">
        <Btn tone="main" icon={Truck} busy={busy === 'ship'} disabled={!!busy} onClick={() => ship()}>ZR Express</Btn>
        <Btn busy={busy === 'shipped'} disabled={!!busy || o.status === 'shipped'} onClick={() => setStatus('shipped')}>{t('Envoyée autrement', 'أُرسل بطريقة أخرى')}</Btn>
      </div>
    ) : o.status === 'confirmed' ? <Btn tone="main" icon={Truck} busy={busy === 'shipped'} disabled={!!busy} onClick={() => setStatus('shipped')} className="w-full">{t('Remise au livreur', 'سُلِّم لشركة التوصيل')}</Btn>
      : o.status === 'shipped' ? (
        <div className="grid grid-cols-2 gap-2.5">
          <Btn tone="main" icon={CheckCheck} busy={busy === 'delivered'} disabled={!!busy} onClick={() => setStatus('delivered')}>{t('Livrée', 'تم التسليم')}</Btn>
          <Btn tone="danger" icon={Undo2} busy={busy === 'returned'} disabled={!!busy} onClick={() => setStatus('returned')}>{t('Retournée', 'مُرجع')}</Btn>
        </div>
      ) : undefined;

  return (
    <Sheet title={t(`Commande ${o.id}`, `طلب رقم ${o.id}`)} onClose={onClose} footer={footer}>
      <div className="space-y-4">
        <Notice msg={msg} onClose={() => setMsg(null)} className="" />
        <div className="flex items-center justify-between gap-3"><StatusBadge status={o.status} /><span className="text-sm text-ink/70">{dateTime(o.created_at)}</span></div>

        {o.is_blacklisted && <p className="rounded-[16px] bg-rose/10 text-rose p-3.5 flex gap-2.5 text-[15px]"><ShieldAlert size={19} aria-hidden className="shrink-0 mt-0.5" />{t('Client bloqué : il a déjà posé problème. Vérifiez avant d’envoyer.', 'زبون محظور سبق أن سبّب مشكلة. تأكد قبل الإرسال.')}</p>}
        {siblings.length > 0 && canEdit(o) && (
          <div className="rounded-[16px] bg-[#FFF3D6] text-[#6B4200] p-3.5">
            <p className="text-[15px]">{t(`Même numéro, moins de 24 h : commande(s) ${siblings.map(x => x.id).join(', ')}.`, `طلب آخر من نفس الرقم خلال 24 ساعة: ${siblings.map(x => x.id).join('، ')}.`)}</p>
            <Btn small icon={GitMerge} busy={busy === 'merge'} disabled={!!busy} onClick={merge} className="mt-2.5">{t('Regrouper dans celle-ci', 'جمعها في هذا الطلب')}</Btn>
          </div>
        )}
        {hubs && (
          <div role="group" aria-label={t('Bureau ZR Express', 'مكتب ZR Express')} className="rounded-[16px] bg-lavender p-3.5">
            <p className="text-[15px] font-semibold mb-2.5">{t(`Retrait au bureau (${o.city}). Quel bureau ?`, `الاستلام من المكتب (${o.city}). أي مكتب؟`)}</p>
            <div className="space-y-2">{hubs.map(h => <button key={h.id} type="button" disabled={!!busy} onClick={() => ship(h.id)} className="tap w-full rounded-[14px] border border-bordergray bg-white px-4 py-3 text-start hover:border-burgundy"><b className="block text-[15px]"><bdi>{h.name}</bdi></b><bdi className="text-sm text-ink/70">{[h.district, h.street].filter(Boolean).join(' · ')}</bdi></button>)}</div>
          </div>
        )}

        <div>
          <p className="text-lg font-bold"><bdi>{o.customer_name}</bdi></p>
          <p className="text-[15px] text-ink/80"><bdi dir="ltr">{o.phone}</bdi></p>
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <a href={`tel:${o.phone}`} className={buttonLook('soft')}><Phone size={18} aria-hidden /> {t('Appeler', 'اتصال')}</a>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${buttonLook()} text-[#17663A]!`}><MessageCircle size={18} aria-hidden /> {t('WhatsApp', 'واتساب')}</a>}
          </div>
          {o.status === 'pending' && (
            <div className="mt-3">
              <p className="text-sm text-ink/70 mb-2">{t('Résultat de l’appel', 'نتيجة الاتصال')}{!!o.calls && ` · ${t(`${o.calls} déjà noté(s)`, `مسجّل: ${o.calls}`)}`}</p>
              <div className="flex flex-wrap gap-2">
                {(['no_answer', 'later', 'wrong_number'] as const).map(r => <Btn key={r} small icon={r === 'no_answer' ? PhoneMissed : undefined} busy={busy === r} disabled={!!busy} onClick={() => run(r, () => OrdersAPI.addCall(o.id, r), t('Appel noté.', 'سُجّل الاتصال.'))}>{t(CALLS[r].fr, CALLS[r].ar)}</Btn>)}
              </div>
              {o.last_call && <p className="mt-2 text-sm text-ink/70">{t('Dernier :', 'آخر اتصال:')} {t(CALLS[o.last_call.result]?.fr, CALLS[o.last_call.result]?.ar)}، {ago(o.last_call.at)}</p>}
            </div>
          )}
        </div>

        <Block title={t('Articles', 'المنتجات')}>
          <ul className="space-y-3">
            {(o.items || []).map((i, k) => (
              <li key={k} className="flex items-center gap-3">
                <span className="w-14 h-14 shrink-0 rounded-[12px] overflow-hidden bg-lavender">{i.image && <img src={i.image} alt="" className="w-full h-full object-cover" />}</span>
                <span className="flex-1 min-w-0"><span className="block font-medium truncate"><bdi className="cut">{i.name}</bdi></span><span className="block text-sm text-ink/75"><bdi>{i.colorName}</bdi> · <b><bdi>{sizeLabel(i.size, t)}</bdi></b> · <bdi dir="ltr">× {i.qty}</bdi></span></span>
                <bdi className="font-semibold">{da(i.qty * i.price)}</bdi>
              </li>
            ))}
          </ul>
          <dl className="mt-3 pt-3 border-t border-bordergray space-y-1 text-[15px]">
            <div className="flex justify-between"><dt>{t('Produits', 'المنتجات')}</dt><dd><bdi>{da(itemsTotal(o.items))}</bdi></dd></div>
            {(o.items || []).some(i => i.promo) && <div className="flex justify-between"><dt>{t('Code promo (déjà déduit)', 'كود التخفيض (محسوب)')}</dt><dd><bdi>{o.items.find(i => i.promo)!.promo}</bdi></dd></div>}<div className="flex justify-between"><dt>{t('Livraison', 'التوصيل')}</dt><dd><bdi>{s ? da(Number(s.shipping_price)) : '—'}</bdi></dd></div>
            <div className="flex justify-between text-lg font-bold"><dt>{t('À encaisser', 'المبلغ عند الاستلام')}</dt><dd className="text-burgundy"><bdi>{da(Number(o.total))}</bdi></dd></div>
          </dl>
        </Block>

        <Block title={t('Livraison', 'التوصيل')}>
          <p className="text-[15px] leading-relaxed">{s && <><b>{s.delivery_type === 'desk' ? t('Retrait au bureau', 'الاستلام من المكتب') : t('À domicile', 'إلى المنزل')}</b> · {s.wilaya_id} {wilaya}<br /></>}<bdi>{o.city}</bdi>{o.address && o.address !== o.city && !/ \(adresse à confirmer\)$|^Stopdesk /.test(o.address) && <><br /><bdi>{o.address}</bdi></>}</p>
          {o.tracking_number && (
            <div className={`mt-3 rounded-[16px] p-3.5 flex items-center gap-3 ${o.tracking_is_fake ? 'bg-rose/10 text-rose' : 'bg-lavender'}`}>
              <span className="flex-1 min-w-0"><span className="block text-sm">{o.tracking_is_fake ? t('Faux numéro : ce colis n’existe pas', 'رقم وهمي: هذا الطرد غير موجود') : t('Suivi ZR Express', 'رقم التتبع لدى ZR Express')}</span><b className="font-mono select-all break-all" dir="ltr">{o.tracking_number}</b></span>
              {hasParcel(o) && <Btn small icon={FileText} onClick={openLabel}>{t('Bordereau', 'الملصق')}</Btn>}
            </div>
          )}
          {canEdit(o) && <Btn small icon={Pencil} onClick={onEdit} className="mt-3">{t('Modifier la commande', 'تعديل الطلب')}</Btn>}
        </Block>

        <Block title={t('Notes et historique', 'الملاحظات والسجل')}>
          <form onSubmit={e => { e.preventDefault(); if (note.trim()) run('note', async () => { await OrdersAPI.addNote(o.id, note); setNote(''); }); }} className="flex gap-2">
            <input value={note} maxLength={500} onChange={e => setNote(e.target.value)} aria-label={t('Note interne', 'ملاحظة داخلية')} placeholder={t('Note visible par vous seul', 'ملاحظة تراها أنت فقط')} className={inputLook} />
            <Btn type="submit" tone="soft" busy={busy === 'note'} disabled={!note.trim() || !!busy}>{t('Ajouter', 'إضافة')}</Btn>
          </form>
          <ol className="mt-4 space-y-3 border-s-2 border-bordergray ps-4">
            {events.map(e => <li key={e.id}><p className="text-[15px] break-words">{describeEvent(e)}</p><p className="text-[13px] text-ink/70">{dateTime(e.created_at)}</p></li>)}
            {!events.some(e => e.action === 'order.create') && <li><p className="text-[15px]">{t('Commande passée sur le site', 'أُرسل الطلب من الموقع')}</p><p className="text-[13px] text-ink/70">{dateTime(o.created_at)}</p></li>}
          </ol>
        </Block>

        {o.status !== 'merged' && (
          <Block title={t('Autres actions', 'إجراءات أخرى')}>
            <div className="flex flex-wrap gap-2">
              {['pending', 'confirmed', 'shipped'].includes(o.status) && <Btn small tone="danger" icon={Ban} busy={busy === 'cancelled'} disabled={!!busy} onClick={() => setStatus('cancelled')}>{t('Annuler la commande', 'إلغاء الطلب')}</Btn>}
              {o.status === 'delivered' && <Btn small tone="danger" icon={Undo2} busy={busy === 'returned'} disabled={!!busy} onClick={() => setStatus('returned')}>{t('Retournée', 'مُرجع')}</Btn>}
              <Btn small tone={o.is_blacklisted ? 'line' : 'danger'} icon={ShieldAlert} busy={busy === 'block'} disabled={!!busy} onClick={() => block(!o.is_blacklisted)}>{o.is_blacklisted ? t('Débloquer le client', 'رفع الحظر عن الزبون') : t('Bloquer le client', 'حظر الزبون')}</Btn>
            </div>
            <label className="block mt-4 text-sm text-ink/70">{t('Corriger le statut à la main', 'تصحيح حالة الطلب يدويًا')}
              <select value={o.status} disabled={!!busy} onChange={e => setStatus(e.target.value)} className={`${inputLook} mt-1.5 text-ink`}>{STATUSES.map(x => <option key={x} value={x}>{statusName(x)}</option>)}</select>
            </label>
          </Block>
        )}
      </div>
      {dialog}
    </Sheet>
  );
}
