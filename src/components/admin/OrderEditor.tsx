import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { OrdersAPI, ProductsAPI } from '../../lib/api';
import { adminError, da, itemsTotal } from '../../lib/admin';
import { effectivePrice } from '../../lib/cart';
import { useLang } from '../../lib/i18n';
import { normalizePhone } from '../../lib/phone';
import { sizeLabel } from '../../lib/sizes';
import type { CartItem, Commune, InventoryProduct, Order, Wilaya } from '../../lib/types';
import { WILAYA_AR } from '../../lib/wilayas';
import Spinner from '../customer/Spinner';
import { Btn, Field, IconBtn, inputLook, Notice, Sheet, type Msg } from './ui';

type Line = Pick<CartItem, 'productId' | 'variantId' | 'name' | 'colorName' | 'size' | 'qty' | 'price' | 'image'>;
const MAX = 10;
const PLACEHOLDER = / \(adresse à confirmer\)$/;

// Nouvelle commande prise par téléphone ou message, ou correction d'une commande existante.
export default function OrderEditor({ order: opened, onClose, onSaved }: { order: Order | null; onClose: () => void; onSaved: (id: number) => void }) {
  const { t, lang } = useLang();
  // Figée à l'ouverture : la liste se rafraîchit en direct, et `rev` doit rester celle des champs affichés.
  const [order] = useState(opened);
  const [wilayas, setWilayas] = useState<Wilaya[] | null>(null);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [name, setName] = useState(order?.customer_name || '');
  const [phone, setPhone] = useState(order?.phone || '');
  const [address, setAddress] = useState(order && !PLACEHOLDER.test(order.address || '') && !/^Stopdesk /.test(order.address || '') ? order.address || '' : '');
  const [wilaya, setWilaya] = useState(String(order?.shipping?.wilaya_id || ''));
  const [commune, setCommune] = useState('');
  const [type, setType] = useState<'home' | 'desk'>(order?.shipping?.delivery_type || 'home');
  const [lines, setLines] = useState<Line[]>(order?.items || []);
  const [pick, setPick] = useState({ product: '', variant: '', size: '' });
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([OrdersAPI.getWilayas(true), ProductsAPI.getInventory()])
      .then(([w, inv]) => { setWilayas(w); setProducts(inv.products); })
      .catch(e => { setWilayas([]); setMsg({ ok: false, text: adminError(e) }); });
  }, []);

  useEffect(() => {
    setCommunes([]); setCommune('');
    if (!wilaya) return;
    let stale = false;
    OrdersAPI.getCommunes(wilaya).then(list => {
      if (stale) return;
      setCommunes(list);
      // Les anciennes commandes n'ont que le nom de la commune.
      if (Number(wilaya) === order?.shipping?.wilaya_id) setCommune(String(list.find(c => c.id === order.commune_id || c.name === order.city)?.id || ''));
    }).catch(e => { if (!stale) setMsg({ ok: false, text: adminError(e) }); });
    return () => { stale = true; };
  }, [wilaya, order]);

  const variants = useMemo(() => new Map(products.flatMap(p => p.variants.map(v => [v.id, v] as const))), [products]);
  const inOrder = (variantId: number, size: string) => (order?.items || []).filter(i => i.variantId === variantId && i.size === size).reduce((s, i) => s + i.qty, 0);
  // Ce qu'on peut mettre : le stock restant, plus ce que cette commande a déjà réservé.
  const available = (variantId: number, size: string) => Math.min(MAX, Number(variants.get(variantId)?.sizes.find(s => s.size === size)?.stock || 0) + inOrder(variantId, size));

  const chosen = products.find(p => p.id === Number(pick.product));
  const chosenVariant = chosen?.variants.find(v => v.id === Number(pick.variant));
  const change = (i: number, patch: Partial<Line>) => setLines(l => l.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const add = () => {
    if (!chosen || !chosenVariant || !pick.size) return;
    const at = lines.findIndex(l => l.variantId === chosenVariant.id && l.size === pick.size);
    if (at >= 0) change(at, { qty: Math.min(available(chosenVariant.id, pick.size), lines[at].qty + 1) });
    else {
      const kept = order?.items.find(i => i.variantId === chosenVariant.id);
      setLines(l => [...l, { productId: chosen.id, variantId: chosenVariant.id, name: chosen.name, colorName: chosenVariant.color_name, size: pick.size, qty: 1, price: kept ? kept.price : effectivePrice(chosen.price, chosen.discount), image: chosenVariant.images[0] || '' }]);
    }
    setPick({ product: '', variant: '', size: '' });
  };

  const w = wilayas?.find(x => x.id === Number(wilaya));
  const same = order?.shipping && order.shipping.wilaya_id === Number(wilaya) && order.shipping.delivery_type === type;
  const shipping = same ? Number(order.shipping!.shipping_price) : w ? Number(type === 'desk' ? w.desk_shipping_price : w.home_shipping_price) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = name.trim().length < 2 ? t('Écrivez le nom du client.', 'اكتب اسم الزبون.')
      : !normalizePhone(phone) ? t('Numéro de téléphone incorrect.', 'رقم الهاتف غير صحيح.')
        : !wilaya || !commune ? t('Choisissez la wilaya et la commune.', 'اختر الولاية والبلدية.')
          : !lines.length ? t('Ajoutez au moins un article.', 'أضف منتجًا واحدًا على الأقل.') : '';
    if (bad) { setMsg({ ok: false, text: bad }); return; }
    setBusy(true); setMsg(null);
    const draft = {
      customer_name: name, phone, address, wilaya_id: Number(wilaya), commune_id: Number(commune), delivery_type: type,
      items: lines.map(({ productId, variantId, size, qty, price }) => ({ productId, variantId, size, qty, price })),
    };
    try {
      const saved = order ? await OrdersAPI.editOrder({ id: order.id, rev: order.rev, ...draft }) : await OrdersAPI.createManual(draft);
      onSaved(saved.id);
    } catch (e) {
      setMsg({ ok: false, text: adminError(e) });
      ProductsAPI.getInventory().then(inv => setProducts(inv.products)).catch(() => {});
      setBusy(false);
    }
  };

  const select = (value: string, onChange: (v: string) => void, label: string, options: { id: string | number; label: string }[], disabled = false) => (
    <select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} className={inputLook}>
      <option value="" disabled>{label}</option>{options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );

  return (
    <Sheet title={order ? t(`Modifier la commande ${order.id}`, `تعديل الطلب ${order.id}`) : t('Nouvelle commande', 'طلب جديد')} onClose={onClose}
      footer={wilayas && <div className="space-y-3">
        <Notice msg={msg} onClose={() => setMsg(null)} className="" />
        <div className="flex items-center gap-3">
          <span className="flex-1 text-sm text-ink/70">{t('Total', 'المجموع')}{shipping !== null && <> ({t('livraison', 'التوصيل')} <bdi>{da(shipping)}</bdi>)</>}<b className="block text-xl text-burgundy"><bdi>{da(itemsTotal(lines) + (shipping || 0))}</bdi></b></span>
          <Btn type="submit" form="order-editor" tone="main" busy={busy}>{order ? t('Enregistrer', 'حفظ التعديل') : t('Créer', 'إضافة الطلب')}</Btn>
        </div>
      </div>}>
      {!wilayas ? <Spinner className="py-20" /> : (
        <form id="order-editor" noValidate onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('Nom', 'الاسم')}><input value={name} onChange={e => setName(e.target.value)} className={inputLook} /></Field>
            <Field label={t('Téléphone', 'الهاتف')}><input type="tel" dir="ltr" value={phone} onChange={e => setPhone(e.target.value)} className={inputLook} /></Field>
            <Field label={t('Wilaya', 'الولاية')}>{select(wilaya, setWilaya, t('Choisir', 'اختر'), wilayas.map(x => ({ id: x.id, label: `${x.id} — ${lang === 'ar' && WILAYA_AR[x.id] ? `${WILAYA_AR[x.id]} · ` : ''}${x.name}` })))}</Field>
            <Field label={t('Commune', 'البلدية')}>{select(commune, setCommune, t('Choisir', 'اختر'), communes.map(c => ({ id: c.id, label: c.name })), !communes.length)}</Field>
            <Field label={t('Livraison', 'التوصيل')}>
              <select value={type} onChange={e => setType(e.target.value as 'home' | 'desk')} className={inputLook}><option value="home">{t('À domicile', 'إلى المنزل')}</option><option value="desk">{t('Retrait au bureau', 'الاستلام من المكتب')}</option></select>
            </Field>
            <Field label={t('Adresse (facultatif)', 'العنوان (اختياري)')}><input value={address} onChange={e => setAddress(e.target.value)} className={inputLook} /></Field>
          </div>

          <section className="border-t border-bordergray pt-4">
            <h3 className="text-base mb-3">{t('Articles', 'المنتجات')}</h3>
            <ul className="space-y-2.5">
              {lines.map((l, i) => {
                const max = available(l.variantId, l.size);
                const sizes = (variants.get(l.variantId)?.sizes || [{ size: l.size, stock: 0 }]).filter(s => s.size === l.size || available(l.variantId, s.size) > 0);
                return (
                  <li key={`${l.variantId}-${l.size}`} className="rounded-[16px] border border-bordergray p-3">
                    <div className="flex items-center gap-2"><span className="flex-1 min-w-0"><b className="block truncate"><bdi className="cut">{l.name}</bdi></b><span className="text-sm text-ink/70"><bdi>{l.colorName}</bdi> · <bdi>{da(l.price)}</bdi></span></span><IconBtn label={t('Retirer', 'حذف')} icon={Trash2} onClick={() => setLines(x => x.filter((_, k) => k !== i))} /></div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <select aria-label={t('Taille', 'المقاس')} value={l.size} onChange={e => change(i, { size: e.target.value, qty: Math.min(l.qty, available(l.variantId, e.target.value)) })} className={`${inputLook} flex-1`}>
                        {sizes.filter(s => s.size === l.size || !lines.some(x => x.variantId === l.variantId && x.size === s.size)).map(s => <option key={s.size} value={s.size}>{sizeLabel(s.size, t)}</option>)}
                      </select>
                      <div dir="ltr" className="flex items-center rounded-full border border-bordergray">
                        <button type="button" aria-label={t('Moins', 'إنقاص')} disabled={l.qty <= 1} onClick={() => change(i, { qty: l.qty - 1 })} className="tap w-11 h-11 flex items-center justify-center disabled:opacity-30"><Minus size={16} /></button>
                        <b aria-live="polite" className="w-6 text-center">{l.qty}</b>
                        <button type="button" aria-label={t('Plus', 'زيادة')} disabled={l.qty >= max} onClick={() => change(i, { qty: l.qty + 1 })} className="tap w-11 h-11 flex items-center justify-center disabled:opacity-30"><Plus size={16} /></button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 rounded-[16px] bg-lavender p-3 space-y-2">
              {select(pick.product, v => { const p = products.find(x => x.id === Number(v)); setPick({ product: v, variant: p?.variants.length === 1 ? String(p.variants[0].id) : '', size: '' }); }, t('Ajouter un produit', 'أضف منتجًا'), products.filter(p => p.status === 'active' && p.variants.some(v => v.sizes.some(s => available(v.id, s.size) > 0))).map(p => ({ id: p.id, label: p.name })))}
              {chosen && <div className="grid grid-cols-2 gap-2">
                {select(pick.variant, v => setPick(p => ({ ...p, variant: v, size: '' })), t('Couleur', 'اللون'), chosen.variants.map(v => ({ id: v.id, label: v.color_name })))}
                {select(pick.size, v => setPick(p => ({ ...p, size: v })), t('Taille', 'المقاس'), (chosenVariant?.sizes || []).filter(s => available(chosenVariant!.id, s.size) > 0).map(s => ({ id: s.size, label: `${sizeLabel(s.size, t)} (${s.stock})` })), !chosenVariant)}
              </div>}
              {chosen && <Btn small tone="main" icon={Plus} disabled={!pick.size} onClick={add} className="w-full">{t('Ajouter à la commande', 'إضافة إلى الطلب')}</Btn>}
            </div>
          </section>
        </form>
      )}
    </Sheet>
  );
}
