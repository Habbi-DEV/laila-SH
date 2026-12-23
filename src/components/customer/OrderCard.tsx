import type { TrackedOrder } from '../../lib/types';

const status: Record<string, { label: string; color: string }> = {
  pending: { label: 'في انتظار اتصالنا', color: 'bg-gold/20 text-ink' },
  confirmed: { label: 'تم التأكيد', color: 'bg-burgundy/10 text-burgundy' },
  shipped: { label: 'في الطريق إليك', color: 'bg-burgundy/10 text-burgundy' },
  delivered: { label: 'تم التسليم', color: 'bg-green-100 text-green-700' },
  cancelled: { label: 'ملغى', color: 'bg-ink/10 text-ink/60' },
  returned: { label: 'مُرجع', color: 'bg-rose/15 text-rose' },
  merged: { label: 'جُمع مع طلب آخر', color: 'bg-ink/10 text-ink/60' },
};

export default function OrderCard({ order: o }: { order: TrackedOrder }) {
  const s = status[o.status] || status.pending;
  return (
    <article dir="rtl" lang="ar" className="bg-lavender rounded-2xl p-4 shadow-soft">
      <div className="flex justify-between items-start gap-3">
        <div>
          <p className="font-medium text-sm">طلب رقم <bdi>{o.id}</bdi></p>
          <p className="text-xs text-ink/60 mt-0.5">
            {new Date(o.created_at).toLocaleDateString('ar-DZ-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })} · <bdi>{o.city}</bdi>
          </p>
        </div>
        <span className={`text-[11px] px-2.5 py-1 rounded-full font-medium ${s.color}`}>{s.label}</span>
      </div>
      <div className="mt-3 space-y-1">
        {o.items.map((i, idx) => (
          <div key={idx} className="flex justify-between text-xs text-ink/70">
            <span className="flex-1 pe-2"><bdi>{i.name}</bdi> · <bdi>{i.colorName}</bdi> · المقاس <bdi>{i.size}</bdi> · العدد {i.qty}</span>
            <span dir="ltr">{(i.qty * i.price).toFixed(0)} DA</span>
          </div>
        ))}
        <div className="flex justify-between text-xs text-ink/70">
          <span>التوصيل ({o.delivery_type === 'desk' ? 'من المكتب' : 'إلى المنزل'})</span>
          <span dir="ltr">{o.shipping_price.toFixed(0)} DA</span>
        </div>
      </div>
      <div className="gold-line my-2" />
      <div className="flex justify-between font-semibold text-sm">
        <span>المبلغ عند الاستلام</span><span dir="ltr" className="text-burgundy">{o.total.toFixed(0)} DA</span>
      </div>
      {o.tracking_number && (
        <p className="mt-3 text-xs text-ink/70">رقم التتبع لدى ZR Express: <span className="font-mono font-medium text-ink select-all">{o.tracking_number}</span></p>
      )}
    </article>
  );
}
