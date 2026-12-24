import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, MessageCircle, Phone, ShieldAlert } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import { Btn, buttonLook, Chips, Empty, inputLook, Notice, PageHead, SearchBox, Sheet, StatusBadge, useConfirm, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { UsersAPI } from '../../lib/api';
import { adminError, ago, da, day, downloadCsv, whatsapp } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import type { CustomerSummary } from '../../lib/types';

type Show = 'all' | 'loyal' | 'risk' | 'blocked';
const PAGE = 40;
const count = (c: CustomerSummary, s: string) => c.orders.filter(o => o.status === s).length;
// Fidèle : au moins deux commandes reçues. À risque : au moins un retour.
const tests: Record<Show, (c: CustomerSummary) => boolean> = {
  all: () => true, loyal: c => count(c, 'delivered') >= 2, risk: c => count(c, 'returned') > 0, blocked: c => c.is_blacklisted,
};

export default function AdminCustomers() {
  const { t } = useLang();
  const [dialog, ask] = useConfirm();
  const [customers, setCustomers] = useState<CustomerSummary[] | null>(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [limit, setLimit] = useState(PAGE);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);

  const refresh = useCallback(() => UsersAPI.getCustomers().then(setCustomers).catch(e => setMsg({ ok: false, text: adminError(e) })), []);
  useEffect(() => { refresh(); }, [refresh]);

  const s = q.trim().toLowerCase();
  const digits = s.replace(/\D/g, '');
  const found = (customers || []).filter(c => !s || c.name?.toLowerCase().includes(s) || (digits.length > 2 && c.phone.includes(digits.replace(/^213/, '0'))) || c.city?.toLowerCase().includes(s));
  const list = found.filter(tests[show]);
  const open = customers?.find(c => c.phone === phone);

  const save = async (key: string, data: { notes?: string; is_blacklisted?: boolean }, done: string) => {
    setBusy(key); setMsg(null);
    try { await UsersAPI.updateCustomer({ phone, ...data }); await refresh(); setMsg({ ok: true, text: done }); } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };
  const block = async (c: CustomerSummary) => {
    if (!c.is_blacklisted && !await ask({ title: t('Bloquer ce client ?', 'حظر هذا الزبون؟'), action: t('Bloquer', 'حظر'), danger: true, text: t(`Le numéro ${c.phone} ne pourra plus commander sur le site.`, `لن يستطيع الرقم ${c.phone} الطلب من الموقع.`) })) return;
    await save('block', { is_blacklisted: !c.is_blacklisted }, c.is_blacklisted ? t('Client débloqué.', 'رُفع الحظر عن الزبون.') : t('Client bloqué.', 'حُظر الزبون.'));
  };

  const names: Record<Show, string> = { all: t('Tous', 'الكل'), loyal: t('Fidèles', 'أوفياء'), risk: t('Avec retour', 'لديهم مُرجع'), blocked: t('Bloqués', 'محظورون') };
  const wa = open && whatsapp(open.phone);

  return (
    <AdminShell title={t('Clients', 'الزبائن')}>
      <PageHead title={t('Clients', 'الزبائن')}>
        <Btn small icon={Download} disabled={!list.length} onClick={() => downloadCsv('clients-laila', list.map(c => ({
          [t('Nom', 'الاسم')]: c.name || '', [t('Téléphone', 'الهاتف')]: c.phone, [t('Ville', 'المدينة')]: c.city || '', [t('Commandes', 'الطلبات')]: c.orders.length, [t('Livrées', 'المسلّمة')]: count(c, 'delivered'),
          [t('Retours', 'المُرجعة')]: count(c, 'returned'), [t('Total payé', 'مجموع ما دفع')]: c.spent, [t('Bloqué', 'محظور')]: c.is_blacklisted ? t('Oui', 'نعم') : '', [t('Notes', 'ملاحظات')]: c.notes || '',
        })))}>{t('Exporter', 'تصدير')}</Btn>
      </PageHead>
      <div className="space-y-3 mb-4">
        <SearchBox value={q} onChange={setQ} label={t('Nom, téléphone ou ville', 'اسم أو هاتف أو مدينة')} />
        <Chips label={t('Filtrer', 'تصفية')} value={show} onChange={setShow} options={(Object.keys(tests) as Show[]).map(id => ({ id, label: names[id], count: found.filter(tests[id]).length }))} />
      </div>
      {!open && <Notice msg={msg} onClose={() => setMsg(null)} />}
      {!customers ? !msg && <Spinner className="py-20" /> : !list.length ? <Empty>{t('Aucun client ici', 'لا يوجد زبون هنا')}</Empty> : (
        <>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {list.slice(0, limit).map(c => (
              <li key={c.phone}>
                <button type="button" onClick={() => { setPhone(c.phone); setNotes(c.notes || ''); setMsg(null); }} className={`tap w-full h-full bg-white rounded-[20px] border shadow-soft p-4 text-start ${c.is_blacklisted ? 'border-rose/50' : 'border-bordergray/70'}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0"><b className="block text-[17px] truncate"><bdi className="cut">{c.name || c.phone}</bdi></b><span className="text-sm text-ink/70"><bdi dir="ltr">{c.phone}</bdi>{c.city && <> · <bdi>{c.city}</bdi></>}</span></span>
                    {c.is_blacklisted && <span className="inline-flex items-center gap-1 rounded-full px-2.5 h-6 text-xs font-semibold bg-rose/10 text-rose shrink-0"><ShieldAlert size={12} aria-hidden /> {t('Bloqué', 'محظور')}</span>}
                  </span>
                  <span className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span>{t('Commandes', 'الطلبات')} <b>{c.orders.length}</b></span><span>{t('Livrées', 'المسلّمة')} <b>{count(c, 'delivered')}</b></span>
                    {count(c, 'returned') > 0 && <span className="text-rose">{t('Retours', 'المُرجعة')} <b>{count(c, 'returned')}</b></span>}
                    <span>{t('Payé', 'دفع')} <b><bdi>{da(c.spent)}</bdi></b></span>
                    {c.last_order && <span className="text-ink/70">{ago(c.last_order)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {list.length > limit && <Btn onClick={() => setLimit(l => l + PAGE)} className="w-full mt-4">{t(`Afficher plus (${list.length - limit})`, `عرض المزيد (${list.length - limit})`)}</Btn>}
        </>
      )}
      {open && (
        <Sheet title={open.name || open.phone} onClose={() => { setPhone(''); setMsg(null); }}>
          <div className="space-y-5">
            <Notice msg={msg} onClose={() => setMsg(null)} className="" />
            <div className="grid grid-cols-2 gap-2.5">
              <a href={`tel:${open.phone}`} className={buttonLook('soft')}><Phone size={18} aria-hidden /> <bdi dir="ltr">{open.phone}</bdi></a>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonLook()}><MessageCircle size={18} aria-hidden /> {t('WhatsApp', 'واتساب')}</a>}
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[[t('Commandes', 'الطلبات'), open.orders.length], [t('Livrées', 'المسلّمة'), count(open, 'delivered')], [t('Retours', 'المُرجعة'), count(open, 'returned')]].map(([k, v]) => <div key={k} className="rounded-[16px] bg-lavender px-1 py-3"><dt className="text-sm text-ink/70">{k}</dt><dd className="text-2xl font-bold">{v}</dd></div>)}
            </dl>
            <div>
              <label htmlFor="c-notes" className="block mb-1.5 text-sm font-medium">{t('Notes, visibles par vous seul', 'ملاحظات تراها أنت فقط')}</label>
              <textarea id="c-notes" rows={3} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} className={`${inputLook} h-auto! py-3`} />
              <Btn small tone="soft" busy={busy === 'notes'} disabled={!!busy || notes === (open.notes || '')} onClick={() => save('notes', { notes }, t('Note enregistrée.', 'حُفظت الملاحظة.'))} className="mt-2">{t('Enregistrer la note', 'حفظ الملاحظة')}</Btn>
            </div>
            <div className="border-t border-bordergray pt-4">
              <h3 className="text-base mb-1">{t('Commandes', 'الطلبات')}</h3>
              {!open.orders.length ? <p className="py-4 text-ink/70">{t('Aucune commande', 'لا توجد طلبات')}</p> : <ul className="divide-y divide-bordergray">{[...open.orders].reverse().map(o => (
                <li key={o.id}><Link to={`/admin/orders?open=${o.id}`} className="flex items-center justify-between gap-3 py-3"><span><b><bdi>{o.id}</bdi></b> <span className="text-sm text-ink/70">{day(o.created_at)}</span><span className="block text-[15px]"><bdi>{da(o.total)}</bdi></span></span><StatusBadge status={o.status} /></Link></li>
              ))}</ul>}
            </div>
            <Btn tone={open.is_blacklisted ? 'line' : 'danger'} icon={ShieldAlert} busy={busy === 'block'} disabled={!!busy} onClick={() => block(open)} className="w-full">{open.is_blacklisted ? t('Débloquer le client', 'رفع الحظر عن الزبون') : t('Bloquer le client', 'حظر الزبون')}</Btn>
          </div>
        </Sheet>
      )}
      {dialog}
    </AdminShell>
  );
}
