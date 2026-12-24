import { useState, type FormEvent } from 'react';
import { Star } from 'lucide-react';
import { ShopAPI } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { orderError } from '../../lib/orderError';

const input = 'w-full px-4 rounded-[14px] border border-bordergray bg-white text-base outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/10';

export default function ReviewForm({ orderId, phone, productId, product }: { orderId: number; phone: string; productId: number; product: string }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) { setErr(t('Choisissez le nombre d’étoiles.', 'اختر عدد النجوم.')); return; }
    setBusy(true); setErr('');
    try { await ShopAPI.addReview({ order_id: orderId, phone, product_id: productId, rating, name, text }); setDone(true); }
    catch (e) { setErr(orderError(e)); }
    setBusy(false);
  };

  if (done) return <p role="status" className="mt-3 rounded-[14px] bg-white p-3 text-[14px]">{t('Merci ! Votre avis paraîtra après vérification.', 'شكرًا! سيظهر رأيك بعد مراجعته.')}</p>;
  if (!open) return <button onClick={() => setOpen(true)} className="tap mt-3 w-full min-h-11 py-2 px-4 rounded-full border border-burgundy text-burgundy text-[14px] font-semibold [overflow-wrap:anywhere]">{t('Donner mon avis', 'أعطِ رأيك')} · <bdi>{product}</bdi></button>;
  return (
    <form onSubmit={send} className="mt-3 rounded-[18px] bg-white p-4 space-y-3">
      <p className="text-[15px] font-bold [overflow-wrap:anywhere]"><bdi>{product}</bdi></p>
      <div role="radiogroup" aria-label={t('Note', 'التقييم')} dir="ltr" className="flex justify-center text-[#F5A623]">
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}/5`} onClick={() => { setRating(n); setErr(''); }} className="tap w-11 h-11 flex items-center justify-center">
            <Star size={30} fill={n <= rating ? 'currentColor' : 'none'} aria-hidden />
          </button>
        ))}
      </div>
      <input aria-label={t('Votre prénom (facultatif)', 'اسمك (اختياري)')} placeholder={t('Votre prénom (facultatif)', 'اسمك (اختياري)')} maxLength={40} value={name} onChange={e => setName(e.target.value)} className={`${input} h-12`} />
      <textarea aria-label={t('Votre avis (facultatif)', 'رأيك (اختياري)')} placeholder={t('Votre avis (facultatif)', 'رأيك (اختياري)')} rows={3} maxLength={600} value={text} onChange={e => setText(e.target.value)} className={`${input} py-3`} />
      <p className="text-[13px] text-[#555]">{t('Le prénom et l’avis seront visibles sur le site.', 'سيظهر الاسم والرأي في الموقع.')}</p>
      {err && <p role="alert" className="text-[14px] text-rose">{err}</p>}
      <button disabled={busy} className="tap store-main w-full h-12 rounded-full text-[15px] font-semibold disabled:opacity-60">{t('Envoyer', 'إرسال')}</button>
    </form>
  );
}
