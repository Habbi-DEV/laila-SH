import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import Page from '../../components/customer/Page';
import OrderCard from '../../components/customer/OrderCard';
import { OrderListSkeleton } from '../../components/customer/Skeleton';
import { OrdersAPI } from '../../lib/api';
import { getOrderRefs, saveOrderRef } from '../../lib/orders';
import { tr, useLang } from '../../lib/i18n';
import { orderError } from '../../lib/orderError';
import { normalizePhone } from '../../lib/phone';
import { usePageMeta } from '../../lib/usePageMeta';
import type { TrackedOrder } from '../../lib/types';

const input = 'w-full h-12 px-4 rounded-[14px] border border-bordergray bg-white text-base focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition';

export default function Orders() {
  const { t, dir } = useLang();
  const [params] = useSearchParams();
  const [refs] = useState(getOrderRefs);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState(refs.length > 0);
  const [failed, setFailed] = useState(0);
  const [id, setId] = useState(params.get('id') || '');
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState('');
  usePageMeta(t('Mes commandes', 'طلباتي'));

  useEffect(() => {
    if (!refs.length) return;
    Promise.allSettled(refs.slice(0, 10).map(r => OrdersAPI.trackOrder(r.id, r.phone))).then(results => {
      setOrders(results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []));
      setFailed(results.filter(r => r.status === 'rejected').length);
      setLoading(false);
    });
  }, [refs]);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const tel = normalizePhone(phone);
    if (!Number(id) || !tel) { setErr(tr('Entrez le numéro de commande et le téléphone utilisé.', 'أدخل رقم الطلب ورقم الهاتف المستعمل.')); return; }
    setSearching(true);
    try {
      const found = await OrdersAPI.trackOrder(Number(id), tel);
      saveOrderRef({ id: found.id, phone: tel });
      setOrders(list => [found, ...list.filter(o => o.id !== found.id)]);
      setId(''); setPhone('');
    } catch (e) { setErr(orderError(e)); }
    setSearching(false);
  };

  return (
    <Page>
        <h1 className="text-[24px] font-bold mb-5">{t('Mes commandes', 'طلباتي')}</h1>
        {loading ? <OrderListSkeleton count={2} /> : (
          <div className="space-y-3">
            {orders.map(o => <OrderCard key={o.id} order={o} phone={getOrderRefs().find(r => r.id === o.id)?.phone} />)}
            {failed > 0 && <p className="text-[14px] text-rose">{t(`Certaines commandes n’ont pas pu être chargées (${failed}). Réessayez plus tard.`, `تعذّر تحميل بعض الطلبات (${failed}). حاول لاحقًا.`)}</p>}
          </div>
        )}
        <form onSubmit={search} className="mt-6 bg-lavender rounded-[22px] p-4 space-y-4">
          <h2 className="text-[18px] font-bold">{t('Suivre une commande', 'تتبّع طلب')}</h2>
          <div>
            <label htmlFor="track-id" className="text-sm font-medium mb-1.5 block">{t('Numéro de commande', 'رقم الطلب')}</label>
            <input id="track-id" inputMode="numeric" value={id} onChange={e => setId(e.target.value.replace(/\D/g, ''))} className={input} />
          </div>
          <div>
            <label htmlFor="track-phone" className="text-sm font-medium mb-1.5 block">{t('Téléphone', 'رقم الهاتف')}</label>
            <input id="track-phone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} dir="ltr" placeholder="0550 12 34 56" className={`${input} ${dir === 'rtl' ? 'text-right' : ''}`} />
          </div>
          {err && <p role="alert" className="text-sm text-rose">{err}</p>}
          <button disabled={searching} className="tap w-full h-12 rounded-full store-main text-[16px] font-semibold disabled:opacity-50">{searching ? t('Recherche…', 'جارٍ البحث…') : t('Voir ma commande', 'عرض طلبي')}</button>
        </form>
    </Page>
  );
}
