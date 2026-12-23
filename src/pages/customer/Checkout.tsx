import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Check, Home, Store, MapPin } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import { getCart, cartTotal, clearCart, updatePrices } from '../../lib/cart';
import { ApiError, OrdersAPI, forgetCatalog } from '../../lib/api';
import { saveOrderRef } from '../../lib/orders';
import { normalizePhone } from '../../lib/phone';
import { usePageMeta } from '../../lib/usePageMeta';
import type { Wilaya, Commune } from '../../lib/types';

// Wilayas créées en 2026 (69 au total). ZR Express classe encore leurs communes sous
// l'ancienne wilaya : le client les trouve par leur nom, la commande garde l'ancienne.
const NEW_WILAYAS: [name: string, parentId: number][] = [
  ['Aflou', 3], ['Aïn Oussera', 17], ['Barika', 5], ['Bir El Ater', 12], ['Bou Saâda', 28], ['El Abiodh Sidi Cheikh', 32],
  ['El Aricha', 13], ['El Kantara', 7], ['Ksar Chellala', 14], ['Ksar El Boukhari', 26], ['Messaad', 17],
];

export default function Checkout() {
  const navigate = useNavigate();
  usePageMeta('Finaliser la commande');
  const items = getCart();
  const productsTotal = cartTotal();
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [communesLoading, setCommunesLoading] = useState(false);
  
  // تحديد أنواع البيانات لحقول الفورم لتكون مطابقة لـ TypeScript
  const [form, setForm] = useState<{
    name: string;
    phone: string;
    address: string;
    commune_id: string;
    wilaya_id: string;
    delivery_type: 'home' | 'desk';
  }>({ 
    name: '', 
    phone: '', 
    address: '', 
    commune_id: '', 
    wilaya_id: '', 
    delivery_type: 'home' 
  });
  
  const [loading, setLoading] = useState(false);
  // « 28 », ou « 28:Bou Saâda » pour une nouvelle wilaya rattachée à la 28.
  const [wilayaId, newWilaya] = form.wilaya_id.split(':');
  const [err, setErr] = useState('');

  // جلب الولايات عبر OrdersAPI
  useEffect(() => { 
    OrdersAPI.getWilayas()
      .then(setWilayas)
      .catch(() => setErr('Impossible de charger les wilayas. Vérifiez votre connexion puis rechargez la page.'));
  }, []);

  // عند تغيير الولاية: جلب بلدياتها وإفراغ اختيار البلدية القديم
  useEffect(() => {
    setForm(f => ({ ...f, commune_id: '' }));
    setCommunes([]);
    if (!wilayaId) return;
    setCommunesLoading(true);
    OrdersAPI.getCommunes(wilayaId)
      .then(setCommunes)
      .catch(() => setErr('Impossible de charger les communes. Choisissez à nouveau votre wilaya.'))
      .finally(() => setCommunesLoading(false));
  }, [wilayaId]);

  const selectedWilaya = wilayas.find(w => w.id === Number(wilayaId));
  const shippingPrice = selectedWilaya
    ? (form.delivery_type === 'desk' ? selectedWilaya.desk_shipping_price : selectedWilaya.home_shipping_price)
    : 0;
  const grandTotal = productsTotal + shippingPrice;

  if (items.length === 0 && !loading) {
    return (
      <div className="min-h-screen bg-ivory">
        <TopBar showBack />
        <div className="max-w-md mx-auto px-5 pt-32 text-center">
          <p className="text-ink/50">Votre panier est vide.</p>
        </div>
      </div>
    );
  }

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setErr('');
    const phone = normalizePhone(form.phone);
    if (form.name.trim().length < 2) { setErr('Veuillez indiquer votre nom'); return; }
    if (!phone) { setErr('Numéro de téléphone invalide (ex. 0550 12 34 56)'); return; }
    if (form.delivery_type === 'home' && !form.address.trim()) { setErr('Veuillez indiquer votre adresse'); return; }
    if (!form.wilaya_id) { 
      setErr('Veuillez sélectionner votre wilaya'); 
      return; 
    }
    if (!form.commune_id) { 
      setErr('Veuillez sélectionner votre commune'); 
      return; 
    }
    setLoading(true);
    
    try {
      // إرسال الطلب عبر OrdersAPI المعرّف في الـ api.ts
      const selectedCommune = communes.find(c => c.id === Number(form.commune_id));
      const order = await OrdersAPI.createOrder({
        customer_name: form.name,
        phone,
        address: form.address,
        city: selectedCommune?.name || '',
        commune_id: Number(form.commune_id),
        items,
        wilaya_id: Number(wilayaId),
        wilaya_name: selectedWilaya?.name || '',
        delivery_type: form.delivery_type,
        payment_method: 'cod',
      });
      
 
      forgetCatalog();
      saveOrderRef({ id: order.id, phone });
      clearCart();
      navigate(`/order/${order.id}`, { replace: true });
    } catch (e) {
      forgetCatalog();
      if (e instanceof ApiError && e.data.prices) updatePrices(e.data.prices);
      setErr((e as Error).message);

      setLoading(false); 
    }
  };

  const field = (k: 'name' | 'phone' | 'address', label: string, autoComplete: string, type = 'text') => (
    <div>
      <label htmlFor={k} className="text-xs text-ink/70 mb-1.5 block">{label}</label>
      <input id={k} type={type} autoComplete={autoComplete} value={form[k]} onChange={e => set(k, e.target.value)}
        className="w-full h-12 px-4 rounded-xl border border-bordergray bg-white text-base focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 outline-none transition" />
    </div>
  );

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar title="Commande" showBack />
      <main className="max-w-md mx-auto px-5 pb-40 pt-4">
        <h1 className="font-serif text-2xl mb-5">Finaliser la commande</h1>

        <section className="bg-lavender rounded-2xl p-4 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)] space-y-4">
          <h2 className="text-sm font-medium">Livraison</h2>
          {field('name', 'Nom complet', 'name')}
          {field('phone', 'Téléphone (ex. 0550 12 34 56)', 'tel', 'tel')}
          {field('address', form.delivery_type === 'desk' ? 'Adresse (facultatif)' : 'Adresse', 'street-address')}
          <div>
            <label className="text-xs text-ink/60 mb-1.5 block" htmlFor="wilaya">Wilaya</label>
            <div className="relative">
              <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
              <select id="wilaya" value={form.wilaya_id} onChange={e => set('wilaya_id', e.target.value)}
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-bordergray bg-white text-base focus:border-burgundy outline-none appearance-none">
                <option value="" disabled>Choisir votre wilaya</option>
                {wilayas.map(w => <option key={w.id} value={w.id}>{w.id} — {w.name}</option>)}
                {wilayas.length > 0 && (
                  <optgroup label="Nouvelles wilayas">
                    {NEW_WILAYAS.filter(([, parent]) => wilayas.some(w => w.id === parent)).map(([name, parent]) => <option key={name} value={`${parent}:${name}`}>{name}</option>)}
                  </optgroup>
                )}
              </select>
            </div>
            {newWilaya && selectedWilaya && <p className="mt-1.5 text-xs text-ink/70">Pour la livraison, {newWilaya} est encore rattachée à {selectedWilaya.name}. Choisissez votre commune ci-dessous.</p>}
          </div>
          <div>
            <label className="text-xs text-ink/60 mb-1.5 block" htmlFor="commune">Commune</label>
            <div className="relative">
              <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
              <select id="commune" value={form.commune_id} onChange={e => set('commune_id', e.target.value)}
                disabled={!form.wilaya_id || communesLoading}
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-bordergray bg-white text-base focus:border-burgundy outline-none appearance-none disabled:opacity-50">
                <option value="" disabled>
                  {!form.wilaya_id ? 'Choisissez d\'abord la wilaya' : communesLoading ? 'Chargement…' : communes.length === 0 ? 'Aucune commune disponible' : 'Choisir votre commune'}
                </option>
                {communes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-ink/60 mb-1.5 block">Type de livraison</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={form.delivery_type === 'home'} onClick={() => set('delivery_type', 'home')} className={`tap p-3 rounded-xl border flex flex-col items-center gap-1 ${form.delivery_type === 'home' ? 'border-burgundy bg-burgundy/5' : 'border-bordergray'}`}>
                <Home size={18} className={form.delivery_type === 'home' ? 'text-burgundy' : 'text-ink/50'} />
                <span className="text-xs font-medium">À domicile</span>
                <span className="text-[10px] text-ink/50">{selectedWilaya ? `${selectedWilaya.home_shipping_price} DA` : '—'}</span>
              </button>
              <button type="button" aria-pressed={form.delivery_type === 'desk'} onClick={() => set('delivery_type', 'desk')} className={`tap p-3 rounded-xl border flex flex-col items-center gap-1 ${form.delivery_type === 'desk' ? 'border-burgundy bg-burgundy/5' : 'border-bordergray'}`}>
                <Store size={18} className={form.delivery_type === 'desk' ? 'text-burgundy' : 'text-ink/50'} />
                <span className="text-xs font-medium">Bureau Stopdesk</span>
                <span className="text-[10px] text-ink/50">{selectedWilaya ? `${selectedWilaya.desk_shipping_price} DA` : '—'}</span>
              </button>
            </div>
          </div>
        </section>

        <section className="bg-lavender rounded-2xl p-4 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)] mt-4">
          <h2 className="text-sm font-medium mb-3">Paiement</h2>
          <div className="w-full p-3.5 rounded-xl border border-burgundy bg-burgundy/5 flex items-center gap-3">
            <Banknote size={20} className="text-burgundy" />
            <div className="text-left flex-1"><p className="text-sm font-medium">Paiement à la livraison (COD)</p><p className="text-xs text-ink/50">Payez en espèces à réception du colis</p></div>
            <Check size={18} className="text-burgundy" />
          </div>
        </section>

        <section className="bg-lavender rounded-2xl p-4 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)] mt-4">
          <div className="flex justify-between text-sm mb-2"><span className="font-medium">Récapitulatif</span><span className="text-ink/50">{items.reduce((s, i) => s + i.qty, 0)} article(s)</span></div>
          {items.map(i => (
            <div key={i.key} className="flex justify-between text-xs text-ink/70 py-1"><span className="truncate flex-1 pr-2">{i.name} · {i.size} ×{i.qty}</span><span>{(i.qty * i.price).toFixed(0)} DA</span></div>
          ))}
          <div className="gold-line my-2" />
          <div className="flex justify-between text-sm text-ink/70"><span>Sous-total produits</span><span>{productsTotal.toFixed(0)} DA</span></div>
          <div className="flex justify-between text-sm text-ink/70 mt-1"><span>Livraison ({form.delivery_type === 'desk' ? 'Stopdesk' : 'Domicile'}{selectedWilaya ? ` · ${selectedWilaya.name}` : ''})</span><span className={shippingPrice ? 'text-gold' : 'text-ink/40'}>{shippingPrice ? `${shippingPrice} DA` : '—'}</span></div>
          <div className="gold-line my-2" />
          <div className="flex justify-between font-semibold"><span>Total à payer</span><span className="text-burgundy">{grandTotal.toFixed(0)} DA</span></div>
        </section>

      </main>

      <div className="fixed bottom-0 inset-x-0 bg-white/90 backdrop-blur-xl border-t border-bordergray/70 pb-[env(safe-area-inset-bottom)]">
        {err && <p role="alert" className="max-w-md mx-auto px-5 pt-3 text-sm text-rose">{err}</p>}
        <div className="max-w-md mx-auto px-5 py-3 flex items-center gap-3">
          <div className="flex-1"><p className="text-[10px] text-ink/50">Total (COD)</p><p className="font-semibold text-burgundy">{grandTotal.toFixed(0)} DA</p></div>
          <button onClick={submit} disabled={loading}
            className="tap h-12 px-8 rounded-xl bg-burgundy text-white font-medium flex items-center justify-center min-w-[160px]">
            {loading ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Confirmer'}
          </button>
        </div>
      </div>
    </div>
  );
}
