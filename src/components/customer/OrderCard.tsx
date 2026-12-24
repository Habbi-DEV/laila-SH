import { useLang } from '../../lib/i18n';
import { sizeLabel } from '../../lib/sizes';
import type { TrackedOrder } from '../../lib/types';
import ReviewForm from './ReviewForm';

const status: Record<string, { fr: string; ar: string; color: string }> = {
  pending: { fr: 'Nous allons vous appeler', ar: 'في انتظار اتصالنا', color: 'bg-gold/20 text-ink' },
  confirmed: { fr: 'Confirmée', ar: 'تم التأكيد', color: 'bg-burgundy/10 text-burgundy' },
  shipped: { fr: 'En route', ar: 'في الطريق إليك', color: 'bg-burgundy/10 text-burgundy' },
  delivered: { fr: 'Livrée', ar: 'تم التسليم', color: 'bg-green-100 text-green-700' },
  cancelled: { fr: 'Annulée', ar: 'ملغى', color: 'bg-ink/10 text-ink/60' },
  returned: { fr: 'Retournée', ar: 'مُرجع', color: 'bg-rose/15 text-rose' },
  merged: { fr: 'Regroupée', ar: 'جُمع مع طلب آخر', color: 'bg-ink/10 text-ink/60' },
};

export default function OrderCard({ order: o, phone }: { order: TrackedOrder; phone?: string }) {
  const { t, lang, dir } = useLang();
  const s = status[o.status] || status.pending;
  const toReview = o.status === 'delivered' && phone ? [...new Map(o.items.filter(i => i.productId && !o.reviewed?.includes(i.productId)).map(i => [i.productId, i])).values()] : [];
  return (
    <article dir={dir} lang={lang} className="bg-lavender rounded-[22px] p-4">
      <div className="flex flex-wrap justify-between items-start gap-x-3 gap-y-2">
        <div>
          <p className="font-bold text-[16px]">{t('Commande n°', 'طلب رقم')} <bdi>{o.id}</bdi></p>
          <p className="text-[13px] text-[#555] mt-0.5">
            {new Date(o.created_at).toLocaleDateString(t('fr-FR', 'ar-DZ-u-nu-latn'), { day: 'numeric', month: 'long', year: 'numeric' })} · <bdi>{o.city}</bdi>
          </p>
        </div>
        <span className={`text-[12px] px-3 py-1.5 rounded-full font-semibold whitespace-nowrap ${s.color}`}>{t(s.fr, s.ar)}</span>
      </div>
      <div className="mt-3 space-y-1">
        {o.items.map((i, idx) => (
          <div key={idx} className="flex justify-between text-[14px] text-[#444]">
            <span className="flex-1 min-w-0 [overflow-wrap:anywhere] pe-2"><bdi>{i.name}</bdi> · <bdi>{i.colorName}</bdi> · <bdi>{sizeLabel(i.size, t)}</bdi> · <bdi dir="ltr">× {i.qty}</bdi></span>
            <span dir="ltr" className="shrink-0">{(i.qty * i.price).toFixed(0)} DA</span>
          </div>
        ))}
        <div className="flex justify-between text-[14px] text-[#444]">
          <span>{t('Livraison', 'التوصيل')} ({o.delivery_type === 'desk' ? t('au bureau', 'من المكتب') : t('à domicile', 'إلى المنزل')})</span>
          <span dir="ltr">{o.shipping_price.toFixed(0)} DA</span>
        </div>
      </div>
      <div className="border-t border-bordergray my-3" />
      <div className="flex justify-between font-bold text-[16px]">
        <span>{t('À payer à la livraison', 'المبلغ عند الاستلام')}</span><span dir="ltr" className="text-burgundy">{o.total.toFixed(0)} DA</span>
      </div>
      {toReview.map(i => <ReviewForm key={i.productId} orderId={o.id} phone={phone!} productId={i.productId} product={i.name} />)}
      {o.tracking_number && (
        <p className="mt-3 text-[13px] text-[#444]">{t('Suivi ZR Express :', 'رقم التتبع لدى ZR Express:')} <span className="font-mono font-medium text-ink select-all">{o.tracking_number}</span></p>
      )}
    </article>
  );
}
