import type { TrackedOrder } from '../../lib/types';

const status: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente', color: 'bg-gold/20 text-ink' },
  confirmed: { label: 'Confirmée', color: 'bg-burgundy/10 text-burgundy' },
  shipped: { label: 'Expédiée', color: 'bg-burgundy/10 text-burgundy' },
  delivered: { label: 'Livrée', color: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Annulée', color: 'bg-ink/10 text-ink/60' },
  returned: { label: 'Retournée', color: 'bg-rose/15 text-rose' },
  merged: { label: 'Regroupée avec une autre commande', color: 'bg-ink/10 text-ink/60' },
};

export default function OrderCard({ order: o }: { order: TrackedOrder }) {
  const s = status[o.status] || status.pending;
  return (
    <article className="bg-lavender rounded-2xl p-4 shadow-soft">
      <div className="flex justify-between items-start gap-3">
        <div>
          <p className="font-medium text-sm">Commande n° {o.id}</p>
          <p className="text-xs text-ink/60 mt-0.5">
            {new Date(o.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} · {o.city}
          </p>
        </div>
        <span className={`text-[11px] px-2.5 py-1 rounded-full font-medium ${s.color}`}>{s.label}</span>
      </div>
      <div className="mt-3 space-y-1">
        {o.items.map((i, idx) => (
          <div key={idx} className="flex justify-between text-xs text-ink/70">
            <span className="flex-1 pr-2">{i.name} · {i.colorName} · T.{i.size} ×{i.qty}</span>
            <span>{(i.qty * i.price).toFixed(0)} DA</span>
          </div>
        ))}
        <div className="flex justify-between text-xs text-ink/70">
          <span>Livraison ({o.delivery_type === 'desk' ? 'Stopdesk' : 'à domicile'})</span>
          <span>{o.shipping_price.toFixed(0)} DA</span>
        </div>
      </div>
      <div className="gold-line my-2" />
      <div className="flex justify-between font-semibold text-sm">
        <span>Total à la livraison</span><span className="text-burgundy">{o.total.toFixed(0)} DA</span>
      </div>
      {o.tracking_number && (
        <p className="mt-3 text-xs text-ink/70">N° de suivi ZR Express : <span className="font-mono font-medium text-ink select-all">{o.tracking_number}</span></p>
      )}
    </article>
  );
}
