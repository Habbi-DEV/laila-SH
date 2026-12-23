import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import BottomNav from '../../components/customer/BottomNav';
import OrderCard from '../../components/customer/OrderCard';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { OrderListSkeleton } from '../../components/customer/Skeleton';
import { OrdersAPI } from '../../lib/api';
import { getOrderRefs } from '../../lib/orders';
import { usePageMeta } from '../../lib/usePageMeta';
import type { TrackedOrder } from '../../lib/types';

export default function OrderConfirm() {
  const { id } = useParams();
  const orderId = Number(id);
  const [ref] = useState(() => getOrderRefs().find(r => r.id === orderId));
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [err, setErr] = useState('');
  usePageMeta(`Commande n° ${id}`);

  useEffect(() => {
    if (!ref) return;
    OrdersAPI.trackOrder(ref.id, ref.phone).then(setOrder).catch(e => setErr(e.message));
  }, [ref]);

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar title="Commande" />
      <main className="max-w-md mx-auto px-5 pb-28 pt-8">
        {ref ? (
          <>
            <div className="text-center mb-6">
              <CheckCircle2 size={48} className="mx-auto text-green-600" />
              <h1 className="font-serif text-2xl mt-3">Merci, votre commande est enregistrée</h1>
              <p className="text-sm text-ink/70 mt-2">Numéro <strong>{ref.id}</strong>. Nous vous appellerons au {ref.phone} pour la confirmer. Vous payez à la livraison.</p>
            </div>
            {order ? <OrderCard order={order} /> : err
              ? <p className="text-sm text-ink/60 text-center">Votre commande est bien reçue, mais son détail ne s’affiche pas pour le moment.</p>
              : <OrderListSkeleton count={1} />}
            <WhatsAppButton message={`Bonjour, à propos de ma commande n° ${ref.id}`} />
            <Link to="/shop" className="tap mt-3 h-12 rounded-xl bg-burgundy text-white font-medium flex items-center justify-center">Continuer mes achats</Link>
          </>
        ) : (
          <div className="text-center py-16">
            <p className="text-sm text-ink/70">Pour voir cette commande, indiquez votre numéro de téléphone.</p>
            <Link to={`/orders?id=${orderId || ''}`} className="tap inline-block mt-5 bg-burgundy text-white text-sm px-6 py-3 rounded-xl">Suivre ma commande</Link>
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
