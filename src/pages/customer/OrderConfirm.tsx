import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Page from '../../components/customer/Page';
import { BadgeIcon } from '../../components/customer/ProductIcons';
import { DELIVERY_AR, DELIVERY_FR } from '../../components/customer/DeliveryPromise';
import OrderCard from '../../components/customer/OrderCard';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { OrderListSkeleton } from '../../components/customer/Skeleton';
import { OrdersAPI } from '../../lib/api';
import { getOrderRefs } from '../../lib/orders';
import { useLang } from '../../lib/i18n';
import { usePageMeta } from '../../lib/usePageMeta';
import type { TrackedOrder } from '../../lib/types';

export default function OrderConfirm() {
  const { id } = useParams();
  const { t } = useLang();
  const orderId = Number(id);
  const [ref] = useState(() => getOrderRefs().find(r => r.id === orderId));
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [err, setErr] = useState('');
  usePageMeta(t(`Commande n° ${id}`, `طلب رقم ${id}`));

  useEffect(() => {
    if (!ref) return;
    OrdersAPI.trackOrder(ref.id, ref.phone).then(setOrder).catch(e => setErr(e.message));
  }, [ref]);

  return (
    <Page>
        {ref ? (
          <>
            <div className="text-center mb-6">
              <span className="mx-auto w-20 h-20 rounded-full bg-lavender text-burgundy flex items-center justify-center [&_svg]:w-11 [&_svg]:h-11"><BadgeIcon /></span>
              <h1 className="text-[24px] font-bold mt-4">{t('Merci, votre commande est enregistrée', 'شكرًا، تم تسجيل طلبك')}</h1>
              <p className="text-[15px] text-[#555] mt-2">{t('Numéro de commande :', 'رقم الطلب:')} <strong><bdi>{ref.id}</bdi></strong></p>
            </div>
            <ol className="mb-5 space-y-3.5 text-[15px]">
              {[
                t(<>Nous vous appelons au <bdi className="font-bold">{ref.phone}</bdi> pour confirmer. Gardez votre téléphone allumé.</>, <>نتصل بك على <bdi dir="ltr" className="font-bold">{ref.phone}</bdi> لتأكيد الطلب. أبقِ هاتفك مفتوحًا.</>),
                t(<>Après votre accord, ZR Express vous livre en {DELIVERY_FR}.</>, <>بعد موافقتك، يصلك الطلب مع ZR Express {DELIVERY_AR}.</>),
                t(<>Vous payez en espèces, seulement à la livraison.</>, <>تدفع نقدًا عند الاستلام فقط.</>),
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-7 h-7 shrink-0 rounded-full store-main text-[14px] font-bold flex items-center justify-center">{i + 1}</span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {order ? <OrderCard order={order} phone={ref.phone} /> : err
              ? <p className="text-[15px] text-[#555] text-center">{t('Votre commande est bien reçue, mais son détail ne s’affiche pas pour le moment.', 'وصلنا طلبك، لكن تفاصيله لا تظهر الآن.')}</p>
              : <OrderListSkeleton count={1} />}
            <WhatsAppButton message={t(`Bonjour, au sujet de ma commande n° ${ref.id}`, `السلام عليكم، بخصوص طلبي رقم ${ref.id}`)} />
            <Link to="/shop" className="tap mt-4 h-12 rounded-full store-main text-[16px] font-semibold flex items-center justify-center">{t('Continuer mes achats', 'متابعة التسوق')}</Link>
          </>
        ) : (
          <div className="text-center py-16">
            <p className="text-[16px] text-[#444]">{t('Pour voir cette commande, entrez votre numéro de téléphone.', 'لرؤية هذا الطلب، أدخل رقم هاتفك.')}</p>
            <Link to={`/orders?id=${orderId || ''}`} className="tap inline-block mt-6 store-main text-[16px] font-semibold px-7 py-3 rounded-full">{t('Suivre ma commande', 'تتبّع طلبي')}</Link>
          </div>
        )}
    </Page>
  );
}
