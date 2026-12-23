import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Banknote, Check, ShoppingBag, Share2 } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import Img from '../../components/customer/Img';
import OrderForm from '../../components/customer/OrderForm';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { usePageMeta } from '../../lib/usePageMeta';
import { ProductDetailSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { addToCart, effectivePrice } from '../../lib/cart';
import type { CartItem, Product, ProductVariant } from '../../lib/types';

export default function ProductPage() {
  const { id } = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [sizeMissing, setSizeMissing] = useState(false);
  const [selVariant, setSelVariant] = useState(0);
  const [selSize, setSelSize] = useState<string | null>(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [added, setAdded] = useState(false);
  const [shared, setShared] = useState(false);
  usePageMeta(product?.name, product?.description);
  const sizeRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [newPrice, setNewPrice] = useState<number | null>(null); // prix changé pendant la commande

  // Le formulaire a son propre bouton : la barre du bas s'efface quand il est à l'écran.
  useEffect(() => {
    if (!formRef.current) return;
    const o = new IntersectionObserver(([e]) => setFormVisible(e.isIntersecting), { rootMargin: '0px 0px -30% 0px' });
    o.observe(formRef.current);
    return () => o.disconnect();
  }, [product]);

  useEffect(() => {
    if (!id) return;
    setLoading(true); setErr(''); setProduct(null); setNewPrice(null);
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
    setImgIdx(0);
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

  if (loading) return (<div className="min-h-screen bg-ivory"><TopBar showBack /><main className="max-w-md mx-auto pb-32"><ProductDetailSkeleton /></main></div>);
  if (err && !product) return (<div className="min-h-screen bg-ivory"><TopBar showBack /><p className="text-center text-ink/70 py-32 px-5">{err}</p></div>);
  if (!product) return null;

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar showBack />
      <main className="max-w-md md:max-w-5xl mx-auto pb-32 md:grid md:grid-cols-2 md:gap-8 md:pt-6">
        <div>
        <div className="px-4 pt-3 flex gap-3">
          <div className="flex-1 aspect-[4/5] rounded-2xl overflow-hidden shadow-[0_8px_28px_-8px_rgba(0,0,0,0.18)] bg-lavender">
            {images.length ? (
              <Img width={960} loading="eager" fetchPriority="high" src={images[imgIdx]} alt={`${product.name} ${imgIdx + 1}`} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full shimmer" />
            )}
          </div>
          {images.length > 1 && (
            <div className="flex flex-col gap-2 w-16 overflow-y-auto no-scrollbar">
              {images.map((src, i) => (
                <button
                  key={i}
                  onClick={() => setImgIdx(i)}
                  className={`tap w-16 aspect-square rounded-xl overflow-hidden border shrink-0 transition-all ${i === imgIdx ? 'border-2 border-gold' : 'border-bordergray'}`}
                >
                  <Img width={128} src={src} alt={`${product.name} miniature ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 pt-3 flex items-center justify-between">
          <div className="flex gap-1.5">
            {images.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === imgIdx ? 'w-5 bg-burgundy' : 'w-1.5 bg-ink/25'}`} />
            ))}
          </div>
          <button aria-label="Partager" onClick={handleShare} className="tap w-11 h-11 rounded-full bg-white flex items-center justify-center shadow-[0_4px_16px_-4px_rgba(0,0,0,0.15)]">
            <Share2 size={16} />
          </button>
        </div>
        {shared && <p className="text-xs text-ink/60 text-center -mt-1">Lien copié</p>}
        </div>

        <div dir="rtl" lang="ar" className="px-5 pt-4">
          <p lang="fr" className="text-xs text-ink/70 mb-1">{product.category_name}</p>
          <div className="flex items-baseline justify-between gap-3">
            <h1 lang="fr" className="font-serif text-xl leading-tight">{product.name}</h1>
            <div className="flex items-baseline gap-1.5 shrink-0">
              {Number(product.discount) > 0 && <span className="text-xs text-ink/40 line-through whitespace-nowrap" dir="ltr">{Number(product.price).toFixed(0)} DA</span>}
              <span dir="ltr" className="text-xl font-semibold text-burgundy whitespace-nowrap">{final.toFixed(0)} DA</span>
            </div>
          </div>
          {Number(product.discount) > 0 && (
            <span dir="ltr" className="inline-block mt-1 text-xs bg-burgundy/10 text-burgundy px-2 py-0.5 rounded-full">−{product.discount}%</span>
          )}

          {variants.length > 0 && (
            <div className="mt-3">
              <p className="text-sm text-ink/60 mb-1.5">اللون: <bdi className="text-ink font-medium">{variant?.color_name}</bdi></p>
              <div className="flex gap-2 flex-wrap">
                {variants.map((v, i) => (
                  <button key={v.id || i} aria-label={v.color_name} aria-pressed={selVariant === i} onClick={() => setSelVariant(i)} className="tap relative p-1.5 -m-1">
                    <span className={`block w-7 h-7 rounded-full border transition-all ${selVariant === i ? 'border-2 border-gold' : 'border border-bordergray'}`} style={{ background: v.color_hex }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {variant && variant.sizes?.length > 0 && (
            <div className="mt-4" ref={sizeRef}>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-base font-medium">{selSize ? <>المقاس: <bdi>{selSize}</bdi></> : 'اختر المقاس'}</span>
                {totalStock > 0 && totalStock <= 3 && <span className="text-xs text-rose">الكمية المتبقية: {totalStock}</span>}
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-2">
                {variant.sizes.map(s => {
                  const out = Number(s.stock) <= 0;
                  const sel = selSize === s.size;
                  return (
                    <button key={s.size} disabled={out} onClick={() => { setSelSize(s.size); setErr(''); setSizeMissing(false); }}
                      className={`tap h-12 rounded-xl text-base font-medium border transition-all ${sel ? 'border-burgundy bg-burgundy text-white' : out ? 'border-bordergray bg-lavender text-ink/25 line-through' : 'border-bordergray bg-white text-ink hover:border-burgundy/40'}`}>
                      {s.size}
                    </button>
                  );
                })}
              </div>
              {sizeMissing && !selSize && <p role="alert" className="mt-2 text-sm font-medium text-rose">اختر المقاس أولًا</p>}
            </div>
          )}

          {totalStock > 0 && (
            <div ref={formRef} className="mt-6 scroll-mt-20">
              <p className="mb-3 flex items-center gap-2 text-sm font-medium"><Banknote size={18} className="text-burgundy shrink-0" /> الدفع عند الاستلام</p>
              <OrderForm key={product.id} items={item ? [item] : []} productsTotal={final} onNoItems={askSize} onRefused={handleRefused} />
            </div>
          )}

          {product.description && (
            <div className="mt-5">
              <h2 className="text-sm font-medium mb-2">وصف المنتج</h2>
              <p dir="auto" className="text-sm text-ink/70 leading-relaxed whitespace-pre-line">{product.description}</p>
            </div>
          )}

          <WhatsAppButton message={`السلام عليكم، أريد معلومات عن « ${product.name} »: ${window.location.href}`} />
        </div>
      </main>

      <div dir="rtl" lang="ar" inert={formVisible} className={`fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-bordergray/70 pb-[env(safe-area-inset-bottom)] transition-transform ${formVisible ? 'translate-y-full' : ''}`}>
        {err && <p role="alert" className="text-sm text-rose text-center pt-2 px-5">{err}</p>}
        <div className="max-w-md md:max-w-5xl mx-auto px-5 py-3 flex items-center gap-2">
          {totalStock > 0 ? (
            <>
              <button onClick={handleOrder} className="tap flex-1 h-13 rounded-xl bg-burgundy text-white text-lg font-semibold">
                اطلب الآن · <bdi dir="ltr">{final.toFixed(0)} DA</bdi>
              </button>
              <button onClick={handleAdd} className="tap h-13 px-3.5 rounded-xl border border-burgundy text-burgundy text-sm font-medium flex items-center gap-1.5">
                {added ? <><Check size={18} /> أضيف</> : <><ShoppingBag size={18} /> أضف للسلة</>}
              </button>
            </>
          ) : <p className="flex-1 h-13 flex items-center justify-center rounded-xl bg-lavender text-ink/70 font-medium">نفد هذا اللون</p>}
        </div>
      </div>
    </div>
  );
}
