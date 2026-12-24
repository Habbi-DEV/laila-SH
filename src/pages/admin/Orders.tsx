import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Download, LayoutGrid, List, ListChecks, MessageCircle, Phone, PhoneMissed, Plus, ShieldAlert, StickyNote } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import OrderEditor from '../../components/admin/OrderEditor';
import OrderSheet from '../../components/admin/OrderSheet';
import { Btn, Chips, Empty, inputLook, Notice, PageHead, SearchBox, StatusBadge, useConfirm, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { OrdersAPI } from '../../lib/api';
import { adminError, ago, da, downloadCsv, FLOW, orderMessage, phoneKey, pieces, STATUSES, statusName, whatsapp } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import supabase from '../../lib/supabase';
import type { Order } from '../../lib/types';

const DAY = 86_400_000;
const PAGE = 30;
const flag = 'inline-flex items-center gap-1 rounded-full px-2.5 h-6 text-xs font-semibold';

export default function AdminOrders() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const [dialog, ask] = useConfirm();
  const [{ orders, at }, setData] = useState<{ orders: Order[] | null; at: number }>({ orders: null, at: 0 });
  const [msg, setMsg] = useState<Msg>(null);
  const [q, setQ] = useState(params.get('q') || '');
  const [since, setSince] = useState('0');
  const [board, setBoard] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<number[] | null>(null); // null : pas de sélection en cours
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(false);

  // Le filtre et la commande ouverte sont dans l'adresse : le tableau de bord et les alertes y mènent.
  const status = params.get('status') || 'all';
  const openId = Number(params.get('open')) || 0;
  const creating = params.has('new');
  const go = useCallback((patch: Record<string, string | null>) => setParams(old => {
    const next = new URLSearchParams(old);
    for (const [k, v] of Object.entries(patch)) if (v === null) next.delete(k); else next.set(k, v);
    return next;
  }, { replace: true }), [setParams]);

  const refresh = useCallback(() => OrdersAPI.getOrders().then(list => setData({ orders: list, at: Date.now() })).catch(e => setMsg({ ok: false, text: adminError(e) })), []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = window.setTimeout(refresh, 400); };
    const channel = supabase.channel('admin-orders-list-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, later)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, later)
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }, [refresh]);

  // Même numéro en moins de 24 h, pas encore expédiées.
  const twins = useMemo(() => {
    const groups = new Map<string, Order[]>();
    for (const o of orders || []) {
      if (!['pending', 'confirmed'].includes(o.status) || at - new Date(o.created_at).getTime() > DAY) continue;
      const k = phoneKey(o.phone);
      if (k) groups.set(k, [...(groups.get(k) || []), o]);
    }
    return new Map([...groups.values()].filter(g => g.length > 1).flatMap(g => g.map(o => [o.id, g.filter(x => x.id !== o.id)] as const)));
  }, [orders, at]);

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, '');
    const from = Number(since) ? at - Number(since) * DAY : 0;
    return (orders || []).filter(o => new Date(o.created_at).getTime() >= from && (!s || String(o.id) === s || o.customer_name?.toLowerCase().includes(s) || (digits.length > 2 && phoneKey(o.phone).includes(digits.replace(/^213/, '0')))
      || o.city?.toLowerCase().includes(s) || o.shipping?.wilaya_name?.toLowerCase().includes(s) || o.tracking_number?.toLowerCase().includes(s)));
  }, [orders, at, q, since]);

  const test = (o: Order) => (status === 'all' ? o.status !== 'merged' : status === 'twins' ? twins.has(o.id) : o.status === status);
  const list = found.filter(test);
  const count = (s: string) => found.filter(o => o.status === s).length;
  const open = orders?.find(o => o.id === openId);

  const applyAll = async (next: string) => {
    const todo = (orders || []).filter(o => picked?.includes(o.id) && o.status !== next && o.status !== 'merged');
    if (!todo.length) return;
    const back = ['cancelled', 'returned'].includes(next);
    if (!await ask({
      title: t(`Passer ${todo.length} commande(s) en « ${statusName(next)} » ?`, `نقل ${todo.length} طلب إلى «${statusName(next)}»؟`), action: t('Appliquer', 'تطبيق'), danger: back,
      text: <><p>{t('Commandes :', 'الطلبات:')} <bdi>{todo.map(o => o.id).join('، ')}</bdi></p>{back && <p className="mt-2">{t('Les articles reviennent dans le stock. Un colis déjà créé chez ZR Express doit être annulé chez eux.', 'ستعود القطع إلى المخزون. الطرد الموجود لدى ZR Express يجب إلغاؤه من حسابك لديهم.')}</p>}</>,
    })) return;
    setBusy('all'); setMsg(null);
    const failed: string[] = [];
    for (const o of todo) await OrdersAPI.updateOrderStatus(o.id, next).catch(e => failed.push(`${o.id}: ${adminError(e)}`));
    await refresh();
    setPicked(null); setBusy('');
    setMsg(failed.length ? { ok: false, text: failed.join(' · ') } : { ok: true, text: t(`${todo.length} commande(s) mises à jour.`, `حُدّث ${todo.length} طلب.`) });
  };

  const drop = (next: string) => async (e: DragEvent) => {
    e.preventDefault();
    const o = orders?.find(x => x.id === Number(e.dataTransfer.getData('text/plain')));
    if (!o || o.status === next) return;
    await OrdersAPI.updateOrderStatus(o.id, next).catch(err => setMsg({ ok: false, text: adminError(err) }));
    refresh();
  };

  const exportCsv = () => downloadCsv('commandes-laila', (picked?.length ? list.filter(o => picked.includes(o.id)) : list).map(o => ({
    [t('Commande', 'الطلب')]: o.id, [t('Date', 'التاريخ')]: new Date(o.created_at).toLocaleString('fr-FR'), [t('Statut', 'الحالة')]: statusName(o.status),
    [t('Client', 'الزبون')]: o.customer_name, [t('Téléphone', 'الهاتف')]: o.phone, [t('Wilaya', 'الولاية')]: o.shipping?.wilaya_name || '', [t('Commune', 'البلدية')]: o.city,
    [t('Livraison', 'التوصيل')]: o.shipping?.delivery_type === 'desk' ? t('Bureau', 'المكتب') : t('Domicile', 'المنزل'), [t('Prix livraison', 'سعر التوصيل')]: Number(o.shipping?.shipping_price || 0),
    [t('Articles', 'المنتجات')]: (o.items || []).map(i => `${i.qty}x ${i.name} ${i.colorName} ${i.size}`).join(' | '), [t('Total', 'المجموع')]: Number(o.total), [t('Suivi', 'رقم التتبع')]: o.tracking_number || '',
  })));

  const card = (o: Order, small = false) => {
    const wa = whatsapp(o.phone, orderMessage(o));
    const on = picked?.includes(o.id);
    return (
      <article key={o.id} draggable={small || undefined} onDragStart={small ? e => e.dataTransfer.setData('text/plain', String(o.id)) : undefined}
        className={`bg-white rounded-[20px] border shadow-soft ${on ? 'border-burgundy ring-1 ring-burgundy' : o.is_blacklisted ? 'border-rose/50' : 'border-bordergray/70'} ${small ? 'cursor-grab active:cursor-grabbing' : ''}`}>
        <button type="button" aria-pressed={picked ? on : undefined} onClick={() => (picked ? setPicked(on ? picked.filter(x => x !== o.id) : [...picked, o.id]) : go({ open: String(o.id) }))} className="w-full p-4 text-start rounded-[20px]">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0"><span className="block text-[17px] font-bold truncate"><bdi>{o.customer_name}</bdi></span><span className="block text-sm text-ink/70"><bdi>{o.id}</bdi> · {ago(o.created_at)}</span></span>
            {!small && <StatusBadge status={o.status} />}
          </span>
          <span className="mt-2.5 flex items-center gap-2.5">
            {!small && <span className="flex -space-x-3 rtl:space-x-reverse shrink-0">{(o.items || []).slice(0, 3).map((i, k) => <span key={k} className="w-10 h-10 rounded-full ring-2 ring-white overflow-hidden bg-lavender">{i.image && <img src={i.image} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>)}</span>}
            <span className="flex-1 min-w-0 text-sm text-ink/80"><span className="block truncate"><bdi>{o.city}</bdi>{o.shipping && <> · {o.shipping.delivery_type === 'desk' ? t('Bureau', 'المكتب') : t('Domicile', 'المنزل')}</>}</span><span>{t(`${pieces(o.items)} article(s)`, `عدد القطع: ${pieces(o.items)}`)}</span></span>
            <b className="text-[17px] text-burgundy whitespace-nowrap"><bdi>{da(Number(o.total))}</bdi></b>
          </span>
          <span className="flex flex-wrap gap-1.5 mt-2.5 empty:hidden">
            {o.is_blacklisted && <span className={`${flag} bg-rose/10 text-rose`}><ShieldAlert size={12} aria-hidden /> {t('Client bloqué', 'زبون محظور')}</span>}
            {twins.has(o.id) && <span className={`${flag} bg-[#FFF3D6] text-[#6B4200]`}><Copy size={12} aria-hidden /> {t('En double', 'مكرر')}</span>}
            {o.status === 'pending' && !!o.calls && <span className={`${flag} bg-lavender text-burgundy`}><PhoneMissed size={12} aria-hidden /> {t(`${o.calls} appel(s)`, `عدد الاتصالات: ${o.calls}`)}</span>}
            {o.tracking_is_fake && <span className={`${flag} bg-rose/10 text-rose`}>{t('Faux numéro de suivi', 'رقم تتبع وهمي')}</span>}
          </span>
          {o.note && !small && <span className="mt-2.5 flex gap-2 text-sm text-ink/80"><StickyNote size={15} aria-hidden className="shrink-0 mt-0.5 text-burgundy" /><span className="line-clamp-2">{o.note}</span></span>}
        </button>
        {!picked && !small && (
          <div className="flex border-t border-bordergray divide-x divide-bordergray rtl:divide-x-reverse">
            <a href={`tel:${o.phone}`} className="tap flex-1 h-12 flex items-center justify-center gap-2 text-sm font-semibold text-burgundy"><Phone size={16} aria-hidden /> <bdi dir="ltr">{o.phone}</bdi></a>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="tap flex-1 h-12 flex items-center justify-center gap-2 text-sm font-semibold text-[#17663A]"><MessageCircle size={16} aria-hidden /> {t('WhatsApp', 'واتساب')}</a>}
          </div>
        )}
      </article>
    );
  };

  return (
    <AdminShell title={t('Commandes', 'الطلبات')}>
      <PageHead title={t('Commandes', 'الطلبات')}>
        <Btn small icon={Download} disabled={!list.length} onClick={exportCsv}>{t('Exporter', 'تصدير')}</Btn>
        <Btn small icon={ListChecks} aria-pressed={!!picked} tone={picked ? 'soft' : 'line'} onClick={() => { setPicked(p => (p ? null : [])); setBoard(false); }}>{t('Sélectionner', 'تحديد')}</Btn>
        <Btn small icon={board ? List : LayoutGrid} onClick={() => { setBoard(b => !b); setPicked(null); }} className="hidden lg:inline-flex">{board ? t('Liste', 'قائمة') : t('Colonnes', 'أعمدة')}</Btn>
        <Btn small tone="main" icon={Plus} onClick={() => go({ new: '1' })}>{t('Nouvelle commande', 'طلب جديد')}</Btn>
      </PageHead>
      <div className="space-y-3 mb-4">
        <div className="flex gap-2">
          <SearchBox value={q} onChange={v => { setQ(v); setLimit(PAGE); }} label={t('Nom, téléphone, ville, numéro', 'اسم أو هاتف أو مدينة أو رقم')} />
          <select aria-label={t('Période', 'الفترة')} value={since} onChange={e => setSince(e.target.value)} className={`${inputLook} w-auto! shrink-0 px-3`}>
            <option value="0">{t('Toutes', 'كل الفترات')}</option><option value="1">{t('24 h', '24 ساعة')}</option><option value="7">{t('7 jours', '7 أيام')}</option><option value="30">{t('30 jours', '30 يومًا')}</option>
          </select>
        </div>
        {!board && <Chips label={t('Statut', 'الحالة')} value={status} onChange={v => { go({ status: v === 'all' ? null : v }); setLimit(PAGE); }} options={[
          { id: 'all', label: t('Toutes', 'الكل'), count: found.filter(o => o.status !== 'merged').length },
          ...(twins.size ? [{ id: 'twins', label: t('En double', 'مكررة'), count: found.filter(o => twins.has(o.id)).length }] : []),
          ...STATUSES.map(s => ({ id: s, label: statusName(s), count: count(s) })),
          ...(count('merged') ? [{ id: 'merged', label: statusName('merged'), count: count('merged') }] : []),
        ]} />}
      </div>
      {!open && <Notice msg={msg} onClose={() => setMsg(null)} />}

      {!orders ? !msg && <Spinner className="py-20" /> : board ? (
        <div className="grid grid-cols-4 gap-3 items-start">
          {FLOW.map(s => (
            <section key={s} aria-label={statusName(s)} onDragOver={e => e.preventDefault()} onDrop={drop(s)} className="rounded-[22px] bg-lavender p-2.5 min-h-60">
              <div className="flex items-center justify-between px-1 pb-2.5"><StatusBadge status={s} /><b>{count(s)}</b></div>
              <div className="space-y-2.5">{found.filter(o => o.status === s).slice(0, limit).map(o => card(o, true))}</div>
            </section>
          ))}
        </div>
      ) : !list.length ? <Empty>{t('Aucune commande ici', 'لا يوجد طلب هنا')}</Empty> : (
        <>
          <div className="grid gap-3 lg:grid-cols-2 items-start">{list.slice(0, limit).map(o => card(o))}</div>
          {list.length > limit && <Btn onClick={() => setLimit(l => l + PAGE)} className="w-full mt-4">{t(`Afficher plus (${list.length - limit})`, `عرض المزيد (${list.length - limit})`)}</Btn>}
        </>
      )}

      {picked && (
        <div className="sticky bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-4 z-30 mt-4 bg-white rounded-[20px] border border-burgundy/30 shadow-lift p-3 flex flex-wrap items-center gap-2">
          <span className="flex-1 min-w-28 px-1 text-[15px] font-semibold">{t(`${picked.length} choisie(s)`, `المحدد: ${picked.length}`)}</span>
          <Btn small onClick={() => setPicked(list.slice(0, limit).map(o => o.id))}>{t('Tout', 'الكل')}</Btn>
          <select aria-label={t('Changer le statut', 'تغيير الحالة')} value="" disabled={!picked.length || !!busy} onChange={e => applyAll(e.target.value)} className={`${inputLook} w-auto! h-10!`}>
            <option value="" disabled>{busy ? t('En cours…', 'جارٍ التنفيذ…') : t('Changer le statut', 'تغيير الحالة')}</option>{STATUSES.slice(1).map(s => <option key={s} value={s}>{statusName(s)}</option>)}
          </select>
        </div>
      )}

      {open && !editing && <OrderSheet key={open.id} order={open} siblings={twins.get(open.id) || []} refresh={refresh} onEdit={() => setEditing(true)} onClose={() => go({ open: null })} />}
      {(creating || (open && editing)) && <OrderEditor order={creating ? null : open!} onClose={() => { setEditing(false); go({ new: null }); }}
        onSaved={async id => { await refresh(); setEditing(false); go({ new: null, open: String(id) }); }} />}
      {dialog}
    </AdminShell>
  );
}
