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
  usePageMeta(`طلب رقم ${id}`);

  useEffect(() => {
    if (!ref) return;
    OrdersAPI.trackOrder(ref.id, ref.phone).then(setOrder).catch(e => setErr(e.message));
  }, [ref]);

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar />
      <main dir="rtl" lang="ar" className="max-w-md mx-auto px-5 pb-28 pt-8">
        {ref ? (
          <>
            <div className="text-center mb-6">
              <CheckCircle2 size={48} className="mx-auto text-green-600" />
              <h1 className="text-2xl font-semibold mt-3">شكرًا، تم تسجيل طلبك</h1>
              <p className="text-sm text-ink/70 mt-2">رقم الطلب: <strong><bdi>{ref.id}</bdi></strong></p>
            </div>
            <ol className="bg-white rounded-2xl p-4 shadow-soft mb-4 space-y-3 text-sm">
              {[
                <>نتصل بك على <bdi dir="ltr" className="font-medium">{ref.phone}</bdi> لتأكيد الطلب. أبقِ هاتفك مفتوحًا.</>,
                <>بعد موافقتك، نرسل الطلب مع شركة التوصيل ZR Express.</>,
                <>تدفع نقدًا عند الاستلام فقط.</>,
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-burgundy text-white text-xs font-semibold flex items-center justify-center">{i + 1}</span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {order ? <OrderCard order={order} /> : err
              ? <p className="text-sm text-ink/60 text-center">وصلنا طلبك، لكن تفاصيله لا تظهر الآن.</p>
              : <OrderListSkeleton count={1} />}
            <WhatsAppButton message={`السلام عليكم، بخصوص طلبي رقم ${ref.id}`} />
            <Link to="/shop" className="tap mt-3 h-12 rounded-xl bg-burgundy text-white font-medium flex items-center justify-center">متابعة التسوق</Link>
          </>
        ) : (
          <div className="text-center py-16">
            <p className="text-sm text-ink/70">لرؤية هذا الطلب، أدخل رقم هاتفك.</p>
            <Link to={`/orders?id=${orderId || ''}`} className="tap inline-block mt-5 bg-burgundy text-white text-sm px-6 py-3 rounded-xl">تتبّع طلبي</Link>
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
