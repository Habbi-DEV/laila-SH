import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import TopBar from '../../components/customer/TopBar';
import BottomNav from '../../components/customer/BottomNav';
import OrderCard from '../../components/customer/OrderCard';
import { OrderListSkeleton } from '../../components/customer/Skeleton';
import { OrdersAPI } from '../../lib/api';
import { getOrderRefs, saveOrderRef } from '../../lib/orders';
import { normalizePhone } from '../../lib/phone';
import { usePageMeta } from '../../lib/usePageMeta';
import type { TrackedOrder } from '../../lib/types';

const input = 'w-full h-12 px-4 rounded-xl border border-bordergray bg-white text-base focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition';

export default function Orders() {
  const [params] = useSearchParams();
  const [refs] = useState(getOrderRefs);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState(refs.length > 0);
  const [failed, setFailed] = useState(0);
  const [id, setId] = useState(params.get('id') || '');
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState('');
  usePageMeta('Mes commandes');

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
    if (!Number(id) || !tel) { setErr('Indiquez le numéro de commande et le téléphone utilisé.'); return; }
    setSearching(true);
    try {
      const found = await OrdersAPI.trackOrder(Number(id), tel);
      saveOrderRef({ id: found.id, phone: tel });
      setOrders(list => [found, ...list.filter(o => o.id !== found.id)]);
      setId(''); setPhone('');
    } catch (e) { setErr((e as Error).message); }
    setSearching(false);
  };

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar title="Commandes" />
      <main className="max-w-md mx-auto px-5 pb-28 pt-4">
        <h1 className="font-serif text-2xl mb-5">Mes commandes</h1>
        {loading ? <OrderListSkeleton count={2} /> : (
          <div className="space-y-3">
            {orders.map(o => <OrderCard key={o.id} order={o} />)}
            {failed > 0 && <p className="text-xs text-rose">{failed} commande(s) n’ont pas pu être chargées. Réessayez plus tard.</p>}
          </div>
        )}
        <form onSubmit={search} className="mt-6 bg-white rounded-2xl p-4 shadow-soft space-y-3">
          <h2 className="text-base">Suivre une commande</h2>
          <div>
            <label htmlFor="track-id" className="text-xs text-ink/70 mb-1.5 block">Numéro de commande</label>
            <input id="track-id" inputMode="numeric" value={id} onChange={e => setId(e.target.value.replace(/\D/g, ''))} className={input} />
          </div>
          <div>
            <label htmlFor="track-phone" className="text-xs text-ink/70 mb-1.5 block">Téléphone</label>
            <input id="track-phone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0550 12 34 56" className={input} />
          </div>
          {err && <p role="alert" className="text-sm text-rose">{err}</p>}
          <button disabled={searching} className="tap w-full h-12 rounded-xl bg-burgundy text-white font-medium disabled:opacity-50">{searching ? 'Recherche…' : 'Voir ma commande'}</button>
        </form>
      </main>
      <BottomNav />
    </div>
  );
}
