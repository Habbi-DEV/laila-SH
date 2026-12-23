import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Banknote, Check, PhoneCall, Share2, ShoppingBag, Truck } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import Img from '../../components/customer/Img';
import PhotoCarousel from '../../components/customer/PhotoCarousel';
import ProductHeader from '../../components/customer/ProductHeader';
import OrderForm from '../../components/customer/OrderForm';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { usePageMeta } from '../../lib/usePageMeta';
import { ProductDetailSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { addToCart, effectivePrice } from '../../lib/cart';
import type { CartItem, Product, ProductVariant } from '../../lib/types';

const TRUST = [
  [Banknote, 'الدفع عند الاستلام'],
  [PhoneCall, 'نتصل بك للتأكيد'],
  [Truck, 'التوصيل مع ZR\u00a0Express'],
] as const;
const main = 'bg-linear-to-l from-burgundy to-violet text-white shadow-[0_10px_24px_-10px_rgba(76,42,133,0.7)]';
const sizeName = (s: string) => (s === 'Unique' ? 'مقاس واحد' : s);

export default function ProductPage() {
  const { id } = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [sizeMissing, setSizeMissing] = useState(false);
  const [selVariant, setSelVariant] = useState(0);
  const [selSize, setSelSize] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [shared, setShared] = useState(false);
  usePageMeta(product?.name, product?.description);
  const sizeRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [photoVisible, setPhotoVisible] = useState(true);
  const [fullText, setFullText] = useState(false);
  const [newPrice, setNewPrice] = useState<number | null>(null); // prix changé pendant la commande

  // Le formulaire a son propre bouton : la barre du bas s'efface quand il est à l'écran.
  useEffect(() => {
    if (!formRef.current) return;
    const o = new IntersectionObserver(([e]) => setFormVisible(e.isIntersecting), { rootMargin: '0px 0px -30% 0px' });
    o.observe(formRef.current);
    return () => o.disconnect();
  }, [product]);

  useEffect(() => {
    if (!photoRef.current) return;
    const o = new IntersectionObserver(([e]) => setPhotoVisible(e.isIntersecting), { rootMargin: '-90px 0px 0px 0px' });
    o.observe(photoRef.current);
    return () => o.disconnect();
  }, [product]);

  useEffect(() => {
    if (!id) return;
    setLoading(true); setErr(''); setProduct(null); setNewPrice(null); setFullText(false);
    ProductsAPI.getProductById(id)
      .then(d => {
        setProduct(d.product);
        setVariants(d.variants || []);
        const di = (d.variants || []).findIndex((v: ProductVariant) => v.is_default);
        setSelVariant(di >= 0 ? di : 0);
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  // Une taille unique (sacs) est choisie d'office.
  useEffect(() => {
    const sizes = variants[selVariant]?.sizes || [];
    setSelSize(sizes.length === 1 && Number(sizes[0].stock) > 0 ? sizes[0].size : null);
  }, [selVariant, variants]);

  const variant = variants[selVariant];
  const images = variant?.images || [];
  const final = newPrice ?? (product ? effectivePrice(Number(product.price), Number(product.discount || 0)) : 0);
  const totalStock = variant?.sizes?.reduce((s, x) => s + Number(x.stock || 0), 0) || 0;

  const askSize = () => {
    setSizeMissing(true);
    sizeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const item: CartItem | null = product && variant && selSize ? {
      key: `${product.id}-${variant.id}-${selSize}`,
      productId: product.id, variantId: variant.id,
      name: product.name, colorName: variant.color_name, colorHex: variant.color_hex,
      size: selSize, qty: 1, price: final, image: images[0] || '',
      maxQty: Number(variant.sizes.find(s => s.size === selSize)?.stock || 0),
  } : null;

  const handleOrder = () => {
    if (!item) return askSize();
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Stock changé pendant la commande : on relit les tailles disponibles.
  const handleRefused = (prices?: Record<string, number>) => {
    if (prices && item && item.key in prices) setNewPrice(prices[item.key]);
    else if (id) ProductsAPI.getProductById(id).then(d => setVariants(d.variants || [])).catch(() => {});
  };

  const handleAdd = () => {
    if (!item) return askSize();
    if (!addToCart(item)) { setErr('وصلت إلى أقصى كمية متوفرة من هذا المقاس'); return; }
    setAdded(true); setErr('');
    setTimeout(() => setAdded(false), 1800);
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product?.name, text: product?.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 1800);
      }
    } catch {
      // partage annulé par l'utilisateur, on ignore
    }
  };

  if (loading) return (<div className="min-h-screen bg-ivory"><div className="hidden md:block"><TopBar showBack /></div><main className="max-w-md md:max-w-5xl mx-auto pb-32 md:px-6 md:pt-6"><ProductDetailSkeleton /></main></div>);
  if (err && !product) return (<div className="min-h-screen bg-ivory"><TopBar showBack /><p className="text-center text-ink/70 py-32 px-5">{err}</p></div>);
  if (!product) return null;

  const oldPrice = Number(product.price);
  const longText = (product.description || '').length > 140 || (product.description || '').split('\n').length > 3;

  return (
    <div className="min-h-screen bg-white md:bg-ivory">
      <div className="hidden md:block"><TopBar showBack /></div>
      <ProductHeader name={product.name} solid={!photoVisible} shared={shared} onShare={handleShare} />

      <main className="max-w-md md:max-w-5xl mx-auto pb-32 md:px-6 md:pt-6 md:grid md:grid-cols-2 md:gap-8 md:items-start">
        <div ref={photoRef} className="relative md:sticky md:top-20">
          <PhotoCarousel key={variant?.id} images={images} name={product.name} />
          <button aria-label={shared ? 'تم نسخ الرابط' : 'مشاركة'} onClick={handleShare} className="tap hidden md:flex absolute top-4 right-4 w-11 h-11 rounded-full bg-white/95 items-center justify-center shadow-soft">
            {shared ? <Check size={18} className="text-green-600" /> : <Share2 size={18} />}
          </button>
        </div>

        <div dir="rtl" lang="ar" className="relative -mt-7 md:mt-0 rounded-t-[1.75rem] md:rounded-3xl bg-white px-5 pt-6 md:p-7 md:shadow-soft">
          <p lang="fr" className="text-xs text-ink/70 mb-1">{product.category_name}</p>
          <h1 lang="fr" className="font-serif text-2xl font-semibold leading-tight">{product.name}</h1>
          <div className="mt-2 flex items-center flex-wrap gap-x-2.5 gap-y-1">
            <span dir="ltr" className="text-3xl font-bold text-burgundy whitespace-nowrap">{final.toFixed(0)} DA</span>
            {oldPrice > final && (
              <>
                <span dir="ltr" className="text-base text-ink/60 line-through whitespace-nowrap">{oldPrice.toFixed(0)} DA</span>
                <span className="text-sm font-medium bg-burgundy/10 text-burgundy px-2.5 py-1 rounded-full">توفّر <bdi dir="ltr">{(oldPrice - final).toFixed(0)} DA</bdi></span>
              </>
            )}
          </div>

          {variants.length > 0 && (
            <div className="mt-5 flex items-center justify-between gap-4">
              <p className="text-base text-ink/70">اللون: <bdi className="text-ink font-semibold">{variant?.color_name}</bdi></p>
              <div className="flex flex-wrap justify-end">
                {variants.map((v, i) => (
                  <button key={v.id || i} aria-label={v.color_name} aria-pressed={selVariant === i} onClick={() => setSelVariant(i)} className="tap p-1.5">
                    <span className={`block w-8 h-8 rounded-full border border-ink/15 transition-all ${selVariant === i ? 'ring-2 ring-burgundy ring-offset-2' : ''}`} style={{ background: v.color_hex }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {variant && variant.sizes?.length > 0 && (
            <div className="mt-4" ref={sizeRef}>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-base text-ink/70">{selSize ? <>المقاس: <bdi className="text-ink font-semibold">{sizeName(selSize)}</bdi></> : <span className="text-ink font-semibold">اختر المقاس</span>}</span>
                {totalStock > 0 && totalStock <= 3 && <span className="text-sm text-rose">الكمية المتبقية: {totalStock}</span>}
              </div>
              <div className={`grid gap-2 rounded-2xl ${variant.sizes.length > 1 ? 'grid-cols-[repeat(auto-fill,minmax(4rem,1fr))]' : 'grid-cols-2'} ${sizeMissing && !selSize ? 'ring-2 ring-rose ring-offset-4' : ''}`}>
                {variant.sizes.map(s => {
                  const out = Number(s.stock) <= 0;
                  const sel = selSize === s.size;
                  return (
                    <button key={s.size} disabled={out} aria-pressed={sel} onClick={() => { setSelSize(s.size); setErr(''); setSizeMissing(false); }}
                      className={`tap h-13 rounded-2xl text-lg font-semibold ${sel ? main : out ? 'bg-softgray text-ink/35 line-through' : 'bg-lavender text-ink'}`}>
                      {sizeName(s.size)}
                    </button>
                  );
                })}
              </div>
              {sizeMissing && !selSize && <p role="alert" className="mt-3 text-sm font-medium text-rose">اختر المقاس أولًا</p>}
            </div>
          )}

          {product.description && (
            <div className="mt-5">
              <h2 className="sr-only">وصف المنتج</h2>
              <p dir="auto" className={`text-base text-ink/75 leading-relaxed whitespace-pre-line ${longText && !fullText ? 'line-clamp-3' : ''}`}>{product.description}</p>
              {longText && <button aria-expanded={fullText} onClick={() => setFullText(!fullText)} className="py-1.5 text-base font-semibold text-burgundy">{fullText ? 'إخفاء' : 'اقرأ المزيد'}</button>}
            </div>
          )}

          <ul className="mt-5 grid grid-cols-3 gap-2">
            {TRUST.map(([Icon, label]) => (
              <li key={label} className="rounded-2xl bg-lavender px-2 py-3.5 flex flex-col items-center gap-2 text-center text-[13px] font-medium leading-snug">
                <Icon size={24} className="text-burgundy" />{label}
              </li>
            ))}
          </ul>

          {totalStock > 0 && (
            <div ref={formRef} className="mt-7 scroll-mt-20">
              <div className="mb-3 flex items-center gap-3">
                {images[0] && <Img width={128} src={images[0]} className="w-16 h-16 rounded-2xl object-cover shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold">اطلب من هنا</p>
                  <p className="text-sm text-ink/70"><bdi>{variant?.color_name}</bdi>{selSize && <> · <bdi>{sizeName(selSize)}</bdi></>} · <bdi dir="ltr">{final.toFixed(0)} DA</bdi></p>
                </div>
                {!selSize && <button onClick={askSize} className="tap h-11 px-3.5 rounded-xl bg-burgundy/10 text-burgundy text-sm font-semibold shrink-0">اختر المقاس</button>}
              </div>
              <OrderForm key={product.id} items={item ? [item] : []} productsTotal={final} onNoItems={askSize} onRefused={handleRefused} />
            </div>
          )}

          <WhatsAppButton message={`السلام عليكم، أريد معلومات عن « ${product.name} »: ${window.location.href}`} />
        </div>
      </main>

      <div dir="rtl" lang="ar" inert={formVisible} className={`fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl rounded-t-3xl shadow-[0_-8px_28px_-12px_rgba(0,0,0,0.2)] pb-[env(safe-area-inset-bottom)] transition-transform ${formVisible ? 'translate-y-[120%]' : ''}`}>
        {err && <p role="alert" className="text-sm text-rose text-center pt-2 px-5">{err}</p>}
        <div className="max-w-md md:max-w-5xl mx-auto px-4 py-3 flex items-center gap-2.5">
          {totalStock > 0 ? (
            <>
              <button onClick={handleOrder} className={`tap flex-1 h-14 rounded-full text-lg font-semibold ${main}`}>
                اطلب الآن · <bdi dir="ltr">{final.toFixed(0)} DA</bdi>
              </button>
              <button onClick={handleAdd} className="tap h-14 w-20 rounded-full bg-lavender text-burgundy text-xs font-semibold flex flex-col items-center justify-center gap-0.5">
                {added ? <><Check size={20} /> أضيف</> : <><ShoppingBag size={20} /> أضف للسلة</>}
              </button>
            </>
          ) : <p className="flex-1 h-14 flex items-center justify-center rounded-full bg-lavender text-ink/70 font-medium">نفد هذا اللون</p>}
        </div>
      </div>
    </div>
  );
}
