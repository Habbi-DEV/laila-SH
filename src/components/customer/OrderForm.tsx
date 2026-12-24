import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Check, ChevronDown, Home, PhoneCall, Store } from 'lucide-react';
import { ApiError, OrdersAPI, ShopAPI, forgetCatalog } from '../../lib/api';
import { promoPrice } from '../../lib/cart';
import { tr, useLang } from '../../lib/i18n';
import { orderError } from '../../lib/orderError';
import { saveOrderRef } from '../../lib/orders';
import { normalizePhone } from '../../lib/phone';
import { track } from '../../lib/pixel';
import { useShop } from '../../lib/useShop';
import { NEW_WILAYAS, WILAYA_AR } from '../../lib/wilayas';
import type { CartItem, Commune, Promo, Wilaya } from '../../lib/types';

interface Props {
  items: CartItem[];
  productsTotal: number;
  onNoItems?: () => void; // aucune taille choisie
  onDone?: () => void;
  onRefused?: (prices?: Record<string, number>) => void; // prix ou stock changé
}

type Field = 'name' | 'phone' | 'wilaya' | 'commune';

const box = 'w-full h-13 px-4 rounded-[14px] border bg-white text-base outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/10';
const da = (n: number) => <bdi dir="ltr" className="whitespace-nowrap">{n.toFixed(0)} DA</bdi>;

export default function OrderForm({ items, productsTotal, onNoItems, onDone, onRefused }: Props) {
  const navigate = useNavigate();
  const { t, lang, dir } = useLang();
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
  const [shop, setShop] = useShop();
  const [code, setCode] = useState('');
  const [promo, setPromo] = useState<Promo | null>(null);
  const [promoErr, setPromoErr] = useState('');
  const [checking, setChecking] = useState(false);

  // « 28 », ou « 28:Bou Saâda » pour une nouvelle wilaya rattachée à la 28.
  const [wilayaId, newName] = wilaya.split(':');
  const selected = wilayas.find(w => w.id === Number(wilayaId));
  const newWilaya = NEW_WILAYAS.find(n => n.fr === newName);
  // Même calcul que le serveur : rabais article par article, puis livraison offerte sur ce qui reste.
  const products = promo && items.length ? items.reduce((s, i) => s + i.qty * promoPrice(i.price, promo.percent), 0) : promo ? promoPrice(productsTotal, promo.percent) : productsTotal;
  const freeFrom = shop?.free_from || 0;
  const free = freeFrom > 0 && products >= freeFrom;
  const fee = (w: Wilaya, type: 'home' | 'desk') => (free ? 0 : Number(type === 'desk' ? w.desk_shipping_price : w.home_shipping_price));
  const shipping = selected ? fee(selected, delivery) : null;

  useEffect(() => {
    OrdersAPI.getWilayas().then(setWilayas)
      .catch(() => setErr(tr('Impossible de charger les wilayas. Vérifiez votre connexion, puis rouvrez la page.', 'تعذّر تحميل الولايات. تحقق من الإنترنت ثم أعد فتح الصفحة.')));
  }, []);

  useEffect(() => {
    setCommune('');
    setCommunes([]);
    if (!wilayaId) return;
    let stale = false; // la cliente a déjà changé de wilaya
    setCommunesLoading(true);
    OrdersAPI.getCommunes(wilayaId)
      .then(list => { if (!stale) setCommunes(list); })
      .catch(() => { if (!stale) setErr(tr('Impossible de charger les communes. Choisissez de nouveau la wilaya.', 'تعذّر تحميل البلديات. اختر الولاية من جديد.')); })
      .finally(() => { if (!stale) setCommunesLoading(false); });
    return () => { stale = true; };
  }, [wilayaId]);

  const clear = (f: Field) => { setErrors(e => ({ ...e, [f]: undefined })); setErr(''); };

  const applyPromo = async () => {
    if (!code.trim() || checking) return;
    setChecking(true); setPromoErr('');
    try { setPromo(await ShopAPI.checkPromo(code)); setErr(''); }
    catch (e) { setPromo(null); setPromoErr(e instanceof ApiError && e.data.code === 'PROMO_INVALID' ? tr('Ce code n’est pas valable.', 'هذا الكود غير صالح.') : orderError(e)); }
    setChecking(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErr('');
    if (!items.length) { onNoItems?.(); return; }
    const tel = normalizePhone(phone);
    const bad: Partial<Record<Field, string>> = {};
    if (name.trim().length < 2) bad.name = t('Écrivez votre nom', 'اكتب الاسم');
    if (!tel) bad.phone = t('Numéro incorrect : 10 chiffres, commençant par 05, 06 ou 07', 'الرقم غير صحيح. يجب أن يكون من 10 أرقام ويبدأ بـ 05 أو 06 أو 07');
    if (!selected) bad.wilaya = t('Choisissez la wilaya', 'اختر الولاية');
    if (!commune) bad.commune = t('Choisissez la commune', 'اختر البلدية');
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
        delivery_type: delivery, payment_method: 'cod', shipping_price: shipping!, promo: promo || undefined,
      });
      track('Purchase', items.map(i => ({ ...i, price: promo ? promoPrice(i.price, promo.percent) : i.price })), order);
      forgetCatalog();
      saveOrderRef({ id: order.id, phone: tel! });
      onDone?.();
      navigate(`/order/${order.id}`, { replace: true });
    } catch (e) {
      forgetCatalog();
      const shippingChanged = e instanceof ApiError && e.data.code === 'SHIPPING_CHANGED';
      if (shippingChanged) await Promise.all([OrdersAPI.getWilayas(true).then(setWilayas), ShopAPI.getSettings(true).then(setShop)]).catch(() => {});
      else if (e instanceof ApiError && e.data.code === 'PROMO_INVALID') setPromo(null);
      else if (e instanceof ApiError && e.status === 409) onRefused?.(e.data.prices);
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
    <form onSubmit={submit} noValidate dir={dir} lang={lang} className="bg-lavender rounded-[22px] p-4 space-y-4">
      <div>
        <h2 className="text-lg font-bold">{t('Livraison', 'معلومات التوصيل')}</h2>
        <p className="text-sm text-ink/70 mt-0.5">{t('Sans compte ni carte bancaire.', 'لا تحتاج إلى حساب ولا إلى بطاقة بنكية.')}</p>
      </div>

      {field('name', t('Nom et prénom', 'الاسم واللقب'),
        <input {...aria('name')} autoComplete="name" value={name} onChange={e => { setName(e.target.value); clear('name'); }} className={look('name')} />)}

      {field('phone', t('Téléphone', 'رقم الهاتف'),
        <div className="relative">
          <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="0550 12 34 56" value={phone}
            onChange={e => { setPhone(e.target.value); clear('phone'); }} className={`${look('phone')} ${dir === 'rtl' ? 'text-right pl-11' : 'pr-11'}`} />
          {normalizePhone(phone) && <Check size={20} className="absolute end-3.5 top-1/2 -translate-y-1/2 text-green-600" />}
        </div>,
        <p className="mt-1.5 text-xs text-ink/70">{t('Nous appelons ce numéro pour confirmer la commande.', 'سنتصل بهذا الرقم لتأكيد الطلب.')}</p>)}

      {field('wilaya', t('Wilaya', 'الولاية'),
        <div className="relative">
          <select {...aria('wilaya')} value={wilaya} onChange={e => { setWilaya(e.target.value); clear('wilaya'); }} className={`${look('wilaya')} appearance-none pe-10`}>
            <option value="" disabled>{t('Choisissez la wilaya', 'اختر الولاية')}</option>
            {wilayas.map(w => <option key={w.id} value={w.id}>{w.id} — {lang === 'ar' && WILAYA_AR[w.id] ? `${WILAYA_AR[w.id]} · ` : ''}{w.name}</option>)}
            {wilayas.length > 0 && (
              <optgroup label={t('Nouvelles wilayas', 'الولايات الجديدة')}>
                {NEW_WILAYAS.filter(n => wilayas.some(w => w.id === n.parent)).map(n => <option key={n.fr} value={`${n.parent}:${n.fr}`}>{t(n.fr, `${n.ar} · ${n.fr}`)}</option>)}
              </optgroup>
            )}
          </select>
          {arrow}
        </div>,
        newWilaya && selected && <p className="mt-1.5 text-xs text-ink/70">{t(`Pour la livraison, ${newWilaya.fr} dépend encore de la wilaya de ${selected.name}. Choisissez la commune dans la liste suivante.`, `في التوصيل، ${newWilaya.ar} ما زالت تابعة لولاية ${WILAYA_AR[selected.id] || selected.name}. اختر البلدية من القائمة التالية.`)}</p>)}

      {field('commune', t('Commune', 'البلدية'),
        <div className="relative">
          <select {...aria('commune')} value={commune} disabled={!wilayaId || communesLoading} onChange={e => { setCommune(e.target.value); clear('commune'); }}
            className={`${look('commune')} appearance-none pe-10 disabled:opacity-60`}>
            <option value="" disabled>{!wilayaId ? t('Choisissez d’abord la wilaya', 'اختر الولاية أولًا') : communesLoading ? t('Chargement…', 'جارٍ التحميل…') : t('Choisissez la commune', 'اختر البلدية')}</option>
            {communes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {arrow}
        </div>)}

      <fieldset>
        <legend className="text-sm font-medium mb-1.5">{t('Mode de livraison', 'طريقة التوصيل')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['home', t('À domicile', 'إلى المنزل'), Home], ['desk', t('Retrait au bureau', 'الاستلام من المكتب'), Store]] as const).map(([type, label, Icon]) => {
            const on = delivery === type;
            return (
              <button key={type} type="button" aria-pressed={on} onClick={() => setDelivery(type)}
                className={`tap p-3 rounded-[14px] border flex flex-col items-center gap-1 ${on ? 'border-2 border-burgundy bg-burgundy/10' : 'border-bordergray bg-white'}`}>
                <Icon size={20} className={on ? 'text-burgundy' : 'text-ink/60'} />
                <span className="text-sm font-medium">{label}</span>
                {selected && <span className="text-sm text-ink/70">{free ? t('Offerte', 'مجاني') : da(fee(selected, type))}</span>}
              </button>
            );
          })}
        </div>
      </fieldset>

      {delivery === 'home' && field('address', t('Quartier ou rue (facultatif)', 'الحي أو الشارع (اختياري)'),
        <input id="order-address" autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} className={`${box} border-bordergray`} />)}

      {(shop?.promo || promo) && (
        <div>
          <label htmlFor="order-promo" className="text-sm font-medium mb-1.5 block">{t('Code promo (facultatif)', 'كود التخفيض (اختياري)')}</label>
          <div className="flex gap-2">
            <input id="order-promo" dir="ltr" autoCapitalize="characters" autoComplete="off" maxLength={20} value={code} onChange={e => { setCode(e.target.value.toUpperCase()); setPromo(null); setPromoErr(''); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } }} className={`${box} flex-1 min-w-0 border-bordergray`} />
            <button type="button" disabled={checking || !!promo} onClick={applyPromo} className="tap shrink-0 h-13 px-4 rounded-[14px] bg-white border border-burgundy text-burgundy text-[15px] font-semibold disabled:opacity-60">{promo ? <Check size={20} aria-label={t('Appliqué', 'مُفعّل')} /> : t('Appliquer', 'تطبيق')}</button>
          </div>
          {promoErr && <p role="alert" className="mt-1.5 text-sm text-rose">{promoErr}</p>}
        </div>
      )}

      <div className="border-t border-bordergray pt-3 space-y-1.5 text-sm">
        <div className="flex justify-between"><span>{t('Produits', 'المنتجات')}</span>{da(productsTotal)}</div>
        {promo && <div className="flex justify-between text-green-700"><span>{t('Rabais', 'التخفيض')} <bdi>{promo.code}</bdi> (<bdi>{promo.percent}%</bdi>)</span><bdi dir="ltr" className="whitespace-nowrap">−{(productsTotal - products).toFixed(0)} DA</bdi></div>}
        <div className="flex justify-between"><span>{t('Livraison', 'التوصيل')}</span>{free ? <b className="text-green-700">{t('Offerte', 'مجاني')}</b> : shipping === null ? <span className="text-ink/70">{t('Selon la wilaya', 'يظهر بعد اختيار الولاية')}</span> : da(shipping)}</div>
        <div className="flex justify-between items-baseline pt-1 text-base font-semibold">
          <span>{shipping === null && !free ? t('Total hors livraison', 'المجموع دون التوصيل') : t('À payer à la livraison', 'المبلغ عند الاستلام')}</span>
          <span className="text-xl text-burgundy">{da(products + (shipping ?? 0))}</span>
        </div>
        {freeFrom > 0 && !free && products > 0 && <p className="text-burgundy">{t(<>Plus que {da(freeFrom - products)} pour la livraison offerte.</>, <>أضف {da(freeFrom - products)} ليصبح التوصيل مجانيًا.</>)}</p>}
      </div>

      {err && <p role="alert" className="text-sm text-rose bg-white rounded-[14px] p-3">{err}</p>}
      <button disabled={loading} className="tap store-main w-full h-14 rounded-full text-lg font-semibold flex items-center justify-center disabled:opacity-70">
        {loading ? <span aria-label={t('Envoi en cours', 'جارٍ الإرسال')} className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t('Confirmer la commande', 'تأكيد الطلب')}
      </button>
      <ul className="space-y-2 text-sm text-ink/80">
        <li className="flex items-center gap-2"><Banknote size={18} className="text-burgundy shrink-0" /> {t('Paiement en espèces à la livraison, rien à payer maintenant.', 'الدفع نقدًا عند الاستلام، لا تدفع شيئًا الآن.')}</li>
        <li className="flex items-center gap-2"><PhoneCall size={18} className="text-burgundy shrink-0" /> {t('Nous vous appelons d’abord : rien n’est envoyé sans votre accord.', 'نتصل بك أولًا، ولا نرسل شيئًا قبل موافقتك.')}</li>
      </ul>
      <p className="text-[13px] text-ink/70">{t('En commandant, vous acceptez les', 'بتأكيد الطلب، أنت توافق على')} <a href="/terms" target="_blank" className="inline-block py-1 font-semibold text-burgundy underline underline-offset-2">{t('conditions', 'الشروط والخصوصية')}</a>.</p>
    </form>
  );
}
