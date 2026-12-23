import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Share2, ShoppingBag } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import Img from '../../components/customer/Img';
import PhotoCarousel from '../../components/customer/PhotoCarousel';
import ProductHeader from '../../components/customer/ProductHeader';
import { BadgeIcon, CartIcon, HeartIcon, PhoneIcon, TagIcon, TruckIcon } from '../../components/customer/ProductIcons';
import SizeGuide from '../../components/customer/SizeGuide';
import OrderForm from '../../components/customer/OrderForm';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { usePageMeta } from '../../lib/usePageMeta';
import { ProductDetailSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { addToCart, effectivePrice, maxQtyOf } from '../../lib/cart';
import { isFavorite, toggleFavorite } from '../../lib/favorites';
import type { CartItem, Product, ProductVariant } from '../../lib/types';

const TRUST = [
  [TruckIcon, 'توصيل ZR\u00a0Express'],
  [PhoneIcon, 'نتصل بك للتأكيد'],
  [BadgeIcon, 'الدفع عند الاستلام'],
] as const;
const isEu = (s: string) => /^\d{2}$/.test(s);
const sizeName = (s: string) => (isEu(s) ? `EU ${s}` : s === 'Unique' ? 'مقاس واحد' : s);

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
  const [qty, setQty] = useState(1);
  const [favorite, setFavorite] = useState(false);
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
        setFavorite(isFavorite(d.product.id));
        setVariants(d.variants || []);
        const di = (d.variants || []).findIndex((v: ProductVariant) => v.is_default);
        setSelVariant(di >= 0 ? di : 0);
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  // Une taille unique (sacs) est choisie d'office.
  useEffect(() => {
    setQty(1);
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
      size: selSize, qty, price: final, image: images[0] || '',
      maxQty: Number(variant.sizes.find(s => s.size === selSize)?.stock || 0),
  } : null;

  const more = () => {
    if (!item) return askSize();
    if (qty < maxQtyOf(item)) setQty(qty + 1);
    else setErr('وصلت إلى أقصى كمية متوفرة من هذا المقاس');
  };
  const less = () => { setErr(''); setQty(Math.max(1, qty - 1)); };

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

  const favoriteButton = () => setFavorite(toggleFavorite(product.id));
  const euSizes = (variant?.sizes || []).map(x => x.size).filter(isEu);
  const label = 'text-[14px] font-bold text-[#555]';

  return (
    <div className="pdp min-h-screen bg-white md:bg-ivory">
      <div className="hidden md:block"><TopBar showBack /></div>
      <ProductHeader name={product.name} solid={!photoVisible} favorite={favorite} onFavorite={favoriteButton} />

      <main className="max-w-md md:max-w-5xl mx-auto pb-32 md:px-6 md:pt-6 md:grid md:grid-cols-2 md:gap-8 md:items-start">
        <div ref={photoRef} className="relative md:sticky md:top-20">
          <PhotoCarousel key={variant?.id} images={images} name={product.name} />
          <button aria-label="المفضلة" aria-pressed={favorite} onClick={favoriteButton} className="tap hidden md:flex absolute top-[23px] right-[23px] w-[46px] h-[46px] rounded-full bg-[#F8F5FF] text-burgundy items-center justify-center">
            <HeartIcon on={favorite} />
          </button>
        </div>

        {/* Mesures relevées sur la maquette (écran de 390 px) */}
        <div lang="ar" className="relative -mt-[42px] md:mt-0 rounded-t-[42px] md:rounded-[42px] bg-white px-[23px] pt-[23px] md:pb-[23px]">
          <div className="flex items-center justify-between gap-3 h-[15px] text-[12px] leading-[15px] text-[#555]">
            <p lang="fr" className="uppercase truncate">{product.category_name}</p>
            {oldPrice > final && (
              <p dir="ltr" className="flex items-center gap-1 whitespace-nowrap">
                <span className="text-[#F5A623]"><TagIcon /></span>
                <b className="font-bold text-black">−{Math.round((1 - final / oldPrice) * 100)}%</b>
                <span dir="rtl">(توفّر <bdi dir="ltr">{(oldPrice - final).toFixed(0)} DA</bdi>)</span>
              </p>
            )}
          </div>
          <div className="mt-[3px] flex items-start justify-between gap-3">
            <h1 lang="fr" className="text-[24px] font-bold leading-[26px] tracking-normal!">{product.name}</h1>
            <p dir="ltr" className={`shrink-0 flex items-baseline gap-1 leading-[26px] ${product.name.length > 14 ? 'flex-col items-end gap-0' : 'max-[380px]:flex-col max-[380px]:items-end max-[380px]:gap-0'}`}>
              <span className="text-[26px] font-bold text-burgundy whitespace-nowrap">{final.toFixed(0)} DA</span>
              {oldPrice > final && <span className="text-[15px] leading-[18px] font-medium text-[#555] line-through whitespace-nowrap">{oldPrice.toFixed(0)} DA</span>}
            </p>
          </div>

          {variants.length > 0 && (
            <div className="mt-[10px] min-h-[34px] flex items-center justify-between gap-4">
              <p dir="rtl" className={label}>اللون : <bdi className="font-bold text-black uppercase">{variant?.color_name}</bdi></p>
              <div className="flex flex-wrap justify-end gap-[5px]">
                {variants.map((v, i) => (
                  <button key={v.id || i} aria-label={v.color_name} aria-pressed={selVariant === i} onClick={() => setSelVariant(i)}
                    className={`tap relative w-[25px] h-[25px] rounded-full after:absolute after:-inset-y-2.5 after:-inset-x-0.5 ${selVariant === i ? 'border-2 border-burgundy shadow-[0_5px_8px_-2px_rgba(80,41,188,0.4)]' : 'border-2 border-white ring-1 ring-black/10 ring-inset'}`}
                    style={{ background: v.color_hex }} />
                ))}
              </div>
            </div>
          )}

          {variant && variant.sizes?.length > 0 && (
            <div ref={sizeRef}>
              <div className="h-[34px] flex items-center justify-between gap-3">
                <p dir="rtl" className={label}>المقاس : <bdi className="font-bold text-black">{euSizes.length ? 'EU' : 'مقاس واحد'}</bdi>
                  {totalStock > 0 && totalStock <= 3 && <span className="ms-2 text-[12px] font-medium text-rose">باقي {totalStock}</span>}
                </p>
                {euSizes.length > 0 && <SizeGuide sizes={euSizes} />}
              </div>
              <div className="mt-[3px] flex flex-wrap gap-[9.5px]">
                {variant.sizes.map(s => {
                  const out = Number(s.stock) <= 0;
                  const sel = selSize === s.size;
                  return (
                    <button key={s.size} disabled={out} aria-pressed={sel} onClick={() => { setSelSize(s.size); setQty(1); setErr(''); setSizeMissing(false); }}
                      className={`tap relative min-w-[68px] h-10 px-2 rounded-[13px] text-[14px] font-semibold after:absolute after:-inset-1 ${sel ? 'pdp-main shadow-[0_6px_12px_-3px_rgba(80,41,188,0.4)]' : out ? 'bg-[#F4F3FB] text-[#666] line-through' : 'bg-[#F4F3FB] text-[#444]'}`}>
                      {sizeName(s.size)}
                    </button>
                  );
                })}
              </div>
              {sizeMissing && !selSize && <p role="alert" dir="rtl" className="mt-2.5 text-[14px] font-semibold text-rose">اختر المقاس أولًا</p>}
            </div>
          )}

          {product.description && (
            <div className="mt-[14px]">
              <h2 className="sr-only">وصف المنتج</h2>
              <p dir="auto" className={`${/[\u0600-\u06FF]/.test(product.description) ? 'leading-[22px]' : 'pdp-tight leading-[16.6px]'} text-[14px] text-[#333] whitespace-pre-line ${longText && !fullText ? 'line-clamp-2' : ''}`}>{product.description}</p>
              {longText && <button aria-expanded={fullText} onClick={() => setFullText(!fullText)} className="relative block text-[14px] leading-[17px] font-bold text-burgundy after:absolute after:-inset-2">{fullText ? 'إخفاء' : 'اقرأ المزيد'}</button>}
            </div>
          )}

          <ul className="mt-[15px] grid grid-cols-3 gap-3 max-[380px]:gap-2">
            {TRUST.map(([Icon, text]) => (
              <li key={text} className="h-[63px] rounded-[14px] bg-[#F4F2FD] shadow-[0_5px_12px_-4px_rgba(60,50,90,0.14)] flex flex-col items-center justify-center gap-[3px] text-center text-burgundy">
                <Icon /><span dir="rtl" className="text-[12px] max-[380px]:text-[11px] leading-[15px] font-semibold text-black whitespace-nowrap">{text}</span>
              </li>
            ))}
          </ul>

          {totalStock > 0 && (
            <div ref={formRef} dir="rtl" className="mt-9 scroll-mt-16">
              <div className="mb-3 flex items-center gap-3">
                {images[0] && <Img width={128} src={images[0]} className="w-14 h-14 rounded-[14px] object-cover shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] font-bold leading-7">اطلب من هنا</p>
                  <p className="text-[14px] text-[#555]"><bdi>{variant?.color_name}</bdi>{selSize && <>{' · '}<bdi>{sizeName(selSize)}</bdi></>}{qty > 1 && <>{' · '}<bdi dir="ltr">× {qty}</bdi></>}{' · '}<bdi dir="ltr">{(final * qty).toFixed(0)} DA</bdi></p>
                </div>
                {!selSize && <button onClick={askSize} className="tap h-11 px-3.5 rounded-[13px] bg-[#F4F3FB] text-burgundy text-[14px] font-semibold shrink-0">اختر المقاس</button>}
              </div>
              <OrderForm key={product.id} items={item ? [item] : []} productsTotal={final * qty} onNoItems={askSize} onRefused={handleRefused} />
              <button onClick={handleAdd} className="tap mt-3 w-full h-12 rounded-full border border-burgundy text-burgundy text-[15px] font-semibold flex items-center justify-center gap-2">
                {added ? <><Check size={18} /> أضيف إلى السلة</> : <><ShoppingBag size={18} /> أضف إلى السلة وواصل التسوق</>}
              </button>
              {err && <p role="alert" className="mt-2 text-[14px] text-rose text-center">{err}</p>}
            </div>
          )}

          <div dir="rtl">
            <WhatsAppButton message={`السلام عليكم، أريد معلومات عن « ${product.name} »: ${window.location.href}`} />
            <button onClick={handleShare} className="tap mt-2 w-full h-11 text-[14px] font-semibold text-[#555] flex items-center justify-center gap-2">
              {shared ? <><Check size={17} className="text-green-600" /> تم نسخ الرابط</> : <><Share2 size={17} /> أرسل هذا المنتج لصديقة</>}
            </button>
          </div>
        </div>
      </main>

      <div lang="ar" inert={formVisible} className={`fixed bottom-0 inset-x-0 z-40 bg-[#F6F2FC] pb-[env(safe-area-inset-bottom)] transition-transform ${formVisible ? 'translate-y-[120%]' : ''}`}>
        {err && <p role="alert" dir="rtl" className="text-[14px] text-rose text-center pt-2 px-5">{err}</p>}
        <div className="max-w-md md:max-w-5xl mx-auto px-[23px] pt-6 pb-[23px] flex items-center gap-[14px]">
          {totalStock > 0 ? (
            <>
              <div className="w-[102px] h-11 shrink-0 rounded-full bg-white flex items-center justify-between px-[5px]">
                <button aria-label="زيادة الكمية" onClick={more} className="tap w-9 h-11 text-[20px] font-medium">+</button>
                <span aria-live="polite" className="text-[18px] font-bold">{qty}</span>
                <button aria-label="إنقاص الكمية" onClick={less} className="tap w-9 h-11 text-[20px] font-bold">−</button>
              </div>
              <button onClick={handleOrder} className="tap pdp-main flex-1 min-w-0 h-11 rounded-full text-[16px] flex items-center justify-center gap-[7px] whitespace-nowrap">
                <CartIcon size={21} /> <span className="font-semibold">اطلب الآن</span> <b className="font-bold">{(final * qty).toFixed(0)} DA</b>
              </button>
            </>
          ) : <p className="flex-1 h-11 flex items-center justify-center rounded-full bg-white text-[#555] text-[16px] font-medium">نفد هذا اللون</p>}
        </div>
      </div>
    </div>
  );
}
