import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Check, ChevronDown, Home, PhoneCall, Store } from 'lucide-react';
import { ApiError, OrdersAPI, forgetCatalog } from '../../lib/api';
import { orderError } from '../../lib/orderError';
import { saveOrderRef } from '../../lib/orders';
import { normalizePhone } from '../../lib/phone';
import { NEW_WILAYAS, WILAYA_AR } from '../../lib/wilayas';
import type { CartItem, Commune, Wilaya } from '../../lib/types';

interface Props {
  items: CartItem[];
  productsTotal: number;
  onNoItems?: () => void; // aucune taille choisie
  onDone?: () => void;
  onRefused?: (prices?: Record<string, number>) => void; // prix ou stock changé
}

type Field = 'name' | 'phone' | 'wilaya' | 'commune';

const box = 'w-full h-13 px-4 rounded-xl border bg-white text-base outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/10';
const da = (n: number) => <bdi dir="ltr" className="whitespace-nowrap">{n.toFixed(0)} DA</bdi>;

export default function OrderForm({ items, productsTotal, onNoItems, onDone, onRefused }: Props) {
  const navigate = useNavigate();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [communesLoading, setCommunesLoading] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [wilaya, setWilaya] = useState('');
  const [commune, setCommune] = useState('');
  const [delivery, setDelivery] = useState<'home' | 'desk'>('home');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  // « 28 », ou « 28:Bou Saâda » pour une nouvelle wilaya rattachée à la 28.
  const [wilayaId, newName] = wilaya.split(':');
  const selected = wilayas.find(w => w.id === Number(wilayaId));
  const newWilaya = NEW_WILAYAS.find(n => n.fr === newName);
  const shipping = selected ? Number(delivery === 'desk' ? selected.desk_shipping_price : selected.home_shipping_price) : null;

  useEffect(() => {
    OrdersAPI.getWilayas().then(setWilayas)
      .catch(() => setErr('تعذّر تحميل الولايات. تحقق من الإنترنت ثم أعد فتح الصفحة.'));
  }, []);

  useEffect(() => {
    setCommune('');
    setCommunes([]);
    if (!wilayaId) return;
    let stale = false; // la cliente a déjà changé de wilaya
    setCommunesLoading(true);
    OrdersAPI.getCommunes(wilayaId)
      .then(list => { if (!stale) setCommunes(list); })
      .catch(() => { if (!stale) setErr('تعذّر تحميل البلديات. اختر الولاية من جديد.'); })
      .finally(() => { if (!stale) setCommunesLoading(false); });
    return () => { stale = true; };
  }, [wilayaId]);

  const clear = (f: Field) => { setErrors(e => ({ ...e, [f]: undefined })); setErr(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErr('');
    if (!items.length) { onNoItems?.(); return; }
    const tel = normalizePhone(phone);
    const bad: Partial<Record<Field, string>> = {};
    if (name.trim().length < 2) bad.name = 'اكتب الاسم';
    if (!tel) bad.phone = 'الرقم غير صحيح. يجب أن يكون من 10 أرقام ويبدأ بـ 05 أو 06 أو 07';
    if (!selected) bad.wilaya = 'اختر الولاية';
    if (!commune) bad.commune = 'اختر البلدية';
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) { document.getElementById(`order-${first}`)?.focus(); return; }

    setLoading(true);
    try {
      const order = await OrdersAPI.createOrder({
        customer_name: name, phone: tel!, address,
        city: communes.find(c => c.id === Number(commune))?.name || '',
        commune_id: Number(commune), items,
        wilaya_id: Number(wilayaId), wilaya_name: selected!.name,
        delivery_type: delivery, payment_method: 'cod',
      });
      forgetCatalog();
      saveOrderRef({ id: order.id, phone: tel! });
      onDone?.();
      navigate(`/order/${order.id}`, { replace: true });
    } catch (e) {
      forgetCatalog();
      if (e instanceof ApiError && e.status === 409) onRefused?.(e.data.prices);
      setErr(orderError(e));
      setLoading(false);
    }
  };

  const field = (id: Field | 'address', label: string, control: ReactNode, hint?: ReactNode) => {
    const error = id === 'address' ? undefined : errors[id];
    return (
      <div>
        <label htmlFor={`order-${id}`} className="text-sm font-medium mb-1.5 block">{label}</label>
        {control}
        {error ? <p id={`order-${id}-error`} className="mt-1.5 text-sm text-rose">{error}</p> : hint}
      </div>
    );
  };
  const look = (f: Field) => `${box} ${errors[f] ? 'border-rose' : 'border-bordergray'}`;
  const aria = (f: Field) => ({ id: `order-${f}`, 'aria-invalid': !!errors[f], 'aria-describedby': errors[f] ? `order-${f}-error` : undefined });
  const arrow = <ChevronDown size={18} className="absolute end-3.5 top-1/2 -translate-y-1/2 text-ink/50 pointer-events-none" />;

  return (
    <form onSubmit={submit} noValidate dir="rtl" lang="ar" className="bg-lavender rounded-2xl p-4 shadow-soft space-y-4">
      <div>
        <h2 className="text-lg font-semibold">معلومات التوصيل</h2>
        <p className="text-sm text-ink/70 mt-0.5">لا تحتاج إلى حساب ولا إلى بطاقة بنكية.</p>
      </div>

      {field('name', 'الاسم واللقب',
        <input {...aria('name')} autoComplete="name" value={name} onChange={e => { setName(e.target.value); clear('name'); }} className={look('name')} />)}

      {field('phone', 'رقم الهاتف',
        <div className="relative">
          <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="0550 12 34 56" value={phone}
            onChange={e => { setPhone(e.target.value); clear('phone'); }} className={`${look('phone')} text-right pl-11`} />
          {normalizePhone(phone) && <Check size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-600" />}
        </div>,
        <p className="mt-1.5 text-xs text-ink/70">سنتصل بهذا الرقم لتأكيد الطلب.</p>)}

      {field('wilaya', 'الولاية',
        <div className="relative">
          <select {...aria('wilaya')} value={wilaya} onChange={e => { setWilaya(e.target.value); clear('wilaya'); }} className={`${look('wilaya')} appearance-none pe-10`}>
            <option value="" disabled>اختر الولاية</option>
            {wilayas.map(w => <option key={w.id} value={w.id}>{w.id} — {WILAYA_AR[w.id] ? `${WILAYA_AR[w.id]} · ` : ''}{w.name}</option>)}
            {wilayas.length > 0 && (
              <optgroup label="الولايات الجديدة">
                {NEW_WILAYAS.filter(n => wilayas.some(w => w.id === n.parent)).map(n => <option key={n.fr} value={`${n.parent}:${n.fr}`}>{n.ar} · {n.fr}</option>)}
              </optgroup>
            )}
          </select>
          {arrow}
        </div>,
        newWilaya && selected && <p className="mt-1.5 text-xs text-ink/70">في التوصيل، {newWilaya.ar} ما زالت تابعة لولاية {WILAYA_AR[selected.id] || selected.name}. اختر البلدية من القائمة التالية.</p>)}

      {field('commune', 'البلدية',
        <div className="relative">
          <select {...aria('commune')} value={commune} disabled={!wilayaId || communesLoading} onChange={e => { setCommune(e.target.value); clear('commune'); }}
            className={`${look('commune')} appearance-none pe-10 disabled:opacity-60`}>
            <option value="" disabled>{!wilayaId ? 'اختر الولاية أولًا' : communesLoading ? 'جارٍ التحميل…' : 'اختر البلدية'}</option>
            {communes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {arrow}
        </div>)}

      <fieldset>
        <legend className="text-sm font-medium mb-1.5">طريقة التوصيل</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['home', 'إلى المنزل', Home], ['desk', 'الاستلام من المكتب', Store]] as const).map(([type, label, Icon]) => {
            const on = delivery === type;
            return (
              <button key={type} type="button" aria-pressed={on} onClick={() => setDelivery(type)}
                className={`tap p-3 rounded-xl border flex flex-col items-center gap-1 ${on ? 'border-2 border-burgundy bg-burgundy/10' : 'border-bordergray bg-white'}`}>
                <Icon size={20} className={on ? 'text-burgundy' : 'text-ink/60'} />
                <span className="text-sm font-medium">{label}</span>
                {selected && <span className="text-sm text-ink/70">{da(Number(type === 'desk' ? selected.desk_shipping_price : selected.home_shipping_price))}</span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      {delivery === 'home' && field('address', 'الحي أو الشارع (اختياري)',
        <input id="order-address" autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} className={`${box} border-bordergray`} />)}

      <div className="border-t border-bordergray pt-3 space-y-1.5 text-sm">
        <div className="flex justify-between"><span>المنتجات</span>{da(productsTotal)}</div>
        <div className="flex justify-between"><span>التوصيل</span>{shipping === null ? <span className="text-ink/70">يظهر بعد اختيار الولاية</span> : da(shipping)}</div>
        <div className="flex justify-between items-baseline pt-1 text-base font-semibold">
          <span>{shipping === null ? 'المجموع دون التوصيل' : 'المبلغ عند الاستلام'}</span>
          <span className="text-xl text-burgundy">{da(productsTotal + (shipping ?? 0))}</span>
        </div>
      </div>

      {err && <p role="alert" className="text-sm text-rose bg-white rounded-xl p-3">{err}</p>}
      <button disabled={loading} className="tap w-full h-14 rounded-xl bg-burgundy text-white text-lg font-semibold flex items-center justify-center disabled:opacity-70">
        {loading ? <span aria-label="جارٍ الإرسال" className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'تأكيد الطلب'}
      </button>
      <ul className="space-y-2 text-sm text-ink/80">
        <li className="flex items-center gap-2"><Banknote size={18} className="text-burgundy shrink-0" /> الدفع نقدًا عند الاستلام، لا تدفع شيئًا الآن.</li>
        <li className="flex items-center gap-2"><PhoneCall size={18} className="text-burgundy shrink-0" /> نتصل بك أولًا، ولا نرسل شيئًا قبل موافقتك.</li>
      </ul>
    </form>
  );
}
