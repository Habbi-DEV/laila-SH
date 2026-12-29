import { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Share2, ShoppingBag } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import Img from '../../components/customer/Img';
import PhotoCarousel from '../../components/customer/PhotoCarousel';
import ProductHeader from '../../components/customer/ProductHeader';
import { CartIcon, HeartIcon, TagIcon } from '../../components/customer/ProductIcons';
import QtyPill from '../../components/customer/QtyPill';
import TrustBoxes from '../../components/customer/TrustBoxes';
import DeliveryPromise from '../../components/customer/DeliveryPromise';
import JsonLd from '../../components/customer/JsonLd';
import Reviews from '../../components/customer/Reviews';
import Footer from '../../components/customer/Footer';
import RelatedProducts from '../../components/customer/RelatedProducts';
import SizeGuide from '../../components/customer/SizeGuide';
import OrderForm from '../../components/customer/OrderForm';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { usePageMeta } from '../../lib/usePageMeta';
import { ProductDetailSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI, ShopAPI } from '../../lib/api';
import { addToCart, effectivePrice, maxQtyOf, MAX_PIECES, MAX_QTY } from '../../lib/cart';
import { toggleFavorite, useFavorites } from '../../lib/favorites';
import { descriptionIn } from '../../lib/description';
import { categoryAr, tr, useLang } from '../../lib/i18n';
import { catalogError } from '../../lib/orderError';
import { average } from '../../lib/average';
import { track } from '../../lib/pixel';
import { isEu, sizeLabel } from '../../lib/sizes';
import type { CartItem, Product, ProductVariant, Review } from '../../lib/types';

const qtyLimit = () => tr(`Quantité maximale atteinte : ${MAX_QTY} par taille et ${MAX_PIECES} par commande, selon le stock.`, `وصلت إلى الحد الأقصى: ${MAX_QTY} من كل مقاس و${MAX_PIECES} في الطلب، حسب المتوفر.`);

export default function ProductPage() {
  const { id } = useParams();
  // Lien envoyé à une cliente (/product/5?color=12&size=38) : son choix est déjà fait, le formulaire s'ouvre. Sans taille, seule la couleur est choisie.
  const [search] = useSearchParams();
  const wantedVariant = Number(search.get('color')) || 0, wantedSize = search.get('size') || '';
  const { t, lang, dir } = useLang();
  const [product, setProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [sizeMissing, setSizeMissing] = useState(false);
  const [selVariant, setSelVariant] = useState(0);
  const [selSize, setSelSize] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [shared, setShared] = useState(false);
  const description = descriptionIn(lang, product?.description);
  usePageMeta(product?.name, description);
  const sizeRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [photoVisible, setPhotoVisible] = useState(true);
  const [fullText, setFullText] = useState(false);
  const [qty, setQty] = useState(1);
  const favorite = useFavorites().includes(Number(id));
  const [reviews, setReviews] = useState<Review[]>([]);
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
    setLoading(true); setErr(''); setProduct(null); setNewPrice(null); setFullText(false);    ProductsAPI.getProductById(id)
      .then(d => {
        setProduct(d.product);
        setVariants(d.variants || []);
        track('ViewContent', [{ productId: d.product.id, name: d.product.name, qty: 1, price: effectivePrice(Number(d.product.price), Number(d.product.discount || 0)) }]);
        const list: ProductVariant[] = d.variants || [];
        const wanted = list.findIndex(v => v.id === wantedVariant);
        setSelVariant(wanted >= 0 ? wanted : Math.max(0, list.findIndex(v => v.is_default)));
      })
      .catch(e => setErr(catalogError(e)))
      .finally(() => setLoading(false));
  }, [id, wantedVariant]);

  useEffect(() => {
    let live = true;
    setReviews([]);
    ShopAPI.getReviews(Number(id)).then(list => { if (live) setReviews(list); }).catch(() => {});
    return () => { live = false; };
  }, [id]);

  // Une taille unique (sacs) est choisie d'office.
  useEffect(() => {
    setQty(1);
    const sizes = variants[selVariant]?.sizes || [];
    const auto = sizes.length === 1 ? sizes[0].size : variants[selVariant]?.id === wantedVariant ? wantedSize : '';
    setSelSize(sizes.some(s => s.size === auto && Number(s.stock) > 0) ? auto : null);
  }, [selVariant, variants, wantedVariant, wantedSize]);

  useEffect(() => {
    if (product && wantedVariant && wantedSize) formRef.current?.scrollIntoView({ block: 'start' });
  }, [product, wantedVariant, wantedSize]);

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
    else setErr(qtyLimit());
  };
  const less = () => { setErr(''); setQty(Math.max(1, qty - 1)); };

  const handleOrder = () => {
    if (!item) return askSize();
    track('InitiateCheckout', [item]);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Stock changé pendant la commande : on relit les tailles disponibles.
  const handleRefused = (prices?: Record<string, number>) => {
    if (prices && item && item.key in prices) setNewPrice(prices[item.key]);
    else if (id) ProductsAPI.getProductById(id).then(d => setVariants(d.variants || [])).catch(() => {});
  };

  const handleAdd = () => {
    if (!item) return askSize();
    if (!addToCart(item)) { setErr(qtyLimit()); return; }
    track('AddToCart', [item]);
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

  if (loading) return (<div className="store min-h-screen bg-white"><div className="hidden md:block"><TopBar showBack /></div><main className="max-w-md md:max-w-5xl mx-auto pb-32 md:px-6 md:pt-6"><ProductDetailSkeleton /></main></div>);
  if (err && !product) return (<div className="store min-h-screen bg-white"><TopBar showBack /><p lang={lang} dir={dir} className="text-center text-[16px] text-[#444] py-32 px-5">{err}</p></div>);
  if (!product) return null;

  const oldPrice = Number(product.price);
  const longText = description.length > 140 || description.split('\n').length > 3;

  const favoriteButton = () => toggleFavorite(product.id);
  const euSizes = (variant?.sizes || []).map(x => x.size).filter(isEu);
  const label = 'text-[14px] font-bold text-[#555]';

  return (
    <div className="store min-h-screen bg-white md:bg-[#FAF9FE]">
      <div className="hidden md:block"><TopBar showBack /></div>
      <ProductHeader name={product.name} solid={!photoVisible} favorite={favorite} onFavorite={favoriteButton} />

      <main className="max-w-md md:max-w-5xl mx-auto pb-32 md:px-6 md:pt-6 md:grid md:grid-cols-2 md:gap-8 md:items-start">
        {/* La colonne arrête la photo fixe : sans elle, la photo descend sur les articles similaires. */}
        <div className="md:self-stretch">
          <div ref={photoRef} className="relative md:sticky md:top-20 md:mx-auto md:w-[min(100%,max(336px,calc(80dvh-208px)))]">
            <PhotoCarousel key={variant?.id} images={images} name={product.name} />
            <button aria-label={t('Ajouter aux favoris', 'أضف إلى المفضلة')} aria-pressed={favorite} onClick={favoriteButton} className="tap hidden md:flex absolute top-[23px] right-[23px] w-[46px] h-[46px] rounded-full bg-[#F8F5FF] text-burgundy items-center justify-center">
              <HeartIcon on={favorite} />
            </button>
          </div>
        </div>

        {/* Mesures relevées sur la maquette (écran de 390 px) */}
        <div lang={lang} className="relative -mt-[42px] md:mt-0 rounded-t-[42px] md:rounded-[42px] bg-white px-[23px] pt-[23px] md:pb-[23px]">
          <div className="flex items-center justify-between gap-3 h-[15px] text-[12px] leading-[15px] text-[#555]">
            <p className="uppercase truncate">{t(product.category_name || '', categoryAr(product.category_name))}</p>
            {oldPrice > final && (
              <p dir="ltr" className="flex items-center gap-1 whitespace-nowrap">
                <span className="text-[#F5A623]"><TagIcon /></span>
                <b className="font-bold text-black">−{Math.round((1 - final / oldPrice) * 100)}%</b>
                <span dir={dir} className={lang === 'fr' ? 'max-[379px]:hidden' : ''}>({t('économisez', 'توفّر')} <bdi dir="ltr">{(oldPrice - final).toFixed(0)} DA</bdi>)</span>
              </p>
            )}
          </div>
          <div className="mt-[3px] flex items-start justify-between gap-3">
            <h1 lang="fr" className="min-w-0 [overflow-wrap:anywhere] text-[24px] font-bold leading-[26px] tracking-normal!">{product.name}</h1>
            <p dir="ltr" className={`shrink-0 flex items-baseline gap-1 leading-[26px] ${product.name.length > 14 ? 'flex-col items-end gap-0' : 'max-[380px]:flex-col max-[380px]:items-end max-[380px]:gap-0'}`}>
              <span className="text-[26px] font-bold text-burgundy whitespace-nowrap">{final.toFixed(0)} DA</span>
              {oldPrice > final && <span className="text-[15px] leading-[18px] font-medium text-[#555] line-through whitespace-nowrap">{oldPrice.toFixed(0)} DA</span>}
            </p>
          </div>

          {variants.length > 0 && (
            <div className="mt-[10px] min-h-[34px] flex items-center justify-between gap-4">
              <p dir={dir} className={label}>{t('COULEUR', 'اللون')} : <bdi className="font-bold text-black uppercase">{variant?.color_name}</bdi></p>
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
                <p dir={dir} className={label}>{t('TAILLE', 'المقاس')} : <bdi className="font-bold text-black">{euSizes.length ? 'EU' : t('UNIQUE', 'مقاس واحد')}</bdi>
                  {totalStock > 0 && totalStock <= 3 && <span className="ms-2 text-[12px] font-medium text-rose">{t(`Plus que ${totalStock}`, `باقي ${totalStock}`)}</span>}
                </p>
                {euSizes.length > 0 && <SizeGuide sizes={euSizes} />}
              </div>
              <div className="mt-[3px] flex flex-wrap gap-[9.5px]">
                {variant.sizes.map(s => {
                  const out = Number(s.stock) <= 0;
                  const sel = selSize === s.size;
                  return (
                    <button key={s.size} disabled={out} aria-pressed={sel} onClick={() => { setSelSize(s.size); setQty(1); setErr(''); setSizeMissing(false); }}
                      className={`tap relative min-w-[68px] h-10 px-2 rounded-[13px] text-[14px] font-semibold after:absolute after:-inset-1 ${sel ? 'store-main shadow-[0_6px_12px_-3px_rgba(80,41,188,0.4)]' : out ? 'bg-[#F4F3FB] text-[#666] line-through' : 'bg-[#F4F3FB] text-[#444]'}`}>
                      {sizeLabel(s.size, t)}
                    </button>
                  );
                })}
              </div>
              {sizeMissing && !selSize && <p role="alert" dir={dir} className="mt-2.5 text-[14px] font-semibold text-rose">{t('Choisissez d’abord la taille', 'اختر المقاس أولًا')}</p>}
            </div>
          )}

          {description && (
            <div className="mt-[14px]">
              <h2 className="sr-only">{t('Description', 'وصف المنتج')}</h2>
              <p dir="auto" className={`${/[\u0600-\u06FF]/.test(description) ? 'leading-[22px]' : 'tight leading-[16.6px]'} text-[14px] text-[#333] whitespace-pre-line ${longText && !fullText ? 'line-clamp-2' : ''}`}>{description}</p>
              {longText && <button aria-expanded={fullText} onClick={() => setFullText(!fullText)} className="relative block text-[14px] leading-[17px] font-bold text-burgundy after:absolute after:-inset-2">{fullText ? t('Réduire', 'إخفاء') : t('Lire la suite', 'اقرأ المزيد')}</button>}
            </div>
          )}

          <TrustBoxes className="mt-[15px]" />
          <DeliveryPromise shoes={euSizes.length > 0} className="mt-3" />

          {totalStock > 0 && (
            <div ref={formRef} dir={dir} className="mt-9 scroll-mt-28">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                {images[0] && <Img width={128} src={images[0]} className="w-14 h-14 rounded-[14px] object-cover shrink-0" />}
                <div className="min-w-[110px] flex-1">
                  <p className="text-[18px] font-bold leading-7">{t('Commandez ici', 'اطلب من هنا')}</p>
                  <p className="text-[14px] text-[#555]"><bdi>{variant?.color_name}</bdi>{selSize && <>{' · '}<bdi>{sizeLabel(selSize, t)}</bdi></>}{qty > 1 && <>{' · '}<bdi dir="ltr">× {qty}</bdi></>}{' · '}<bdi dir="ltr">{(final * qty).toFixed(0)} DA</bdi></p>
                </div>
                {!selSize && <button onClick={askSize} className="tap h-11 px-3.5 rounded-[13px] bg-[#F4F3FB] text-burgundy text-[14px] font-semibold shrink-0">{t('Choisir la taille', 'اختر المقاس')}</button>}
              </div>
              <OrderForm key={product.id} items={item ? [item] : []} productsTotal={final * qty} onNoItems={askSize} onRefused={handleRefused} />
              <button onClick={handleAdd} className="tap mt-3 w-full h-12 rounded-full border border-burgundy text-burgundy text-[15px] font-semibold flex items-center justify-center gap-2">
                {added ? <><Check size={18} /> {t('Ajouté au panier', 'أضيف إلى السلة')}</> : <><ShoppingBag size={18} /> {t('Ajouter au panier', 'أضف إلى السلة وواصل التسوق')}</>}
              </button>
              {err && <p role="alert" className="mt-2 text-[14px] text-rose text-center">{err}</p>}
            </div>
          )}

          <div dir={dir}>
            <WhatsAppButton message={t(`Bonjour, je voudrais des informations sur « ${product.name} » : ${window.location.href}`, `السلام عليكم، أريد معلومات عن « ${product.name} »: ${window.location.href}`)} />
            <button onClick={handleShare} className="tap mt-2 w-full h-11 text-[14px] font-semibold text-[#555] flex items-center justify-center gap-2">
              {shared ? <><Check size={17} className="text-green-600" /> {t('Lien copié', 'تم نسخ الرابط')}</> : <><Share2 size={17} /> {t('Envoyer à une amie', 'أرسل هذا المنتج لصديقة')}</>}
            </button>
          </div>
        </div>
        <Reviews list={reviews} className="mt-9 px-[23px] md:px-0 md:mt-4 md:col-span-2" />
        <RelatedProducts product={product} className="mt-9 px-[23px] md:px-0 md:mt-4 md:col-span-2" />
        <Footer className="mx-[23px] md:mx-0 md:col-span-2" />
      </main>
      <JsonLd data={{
        '@type': 'Product', name: product.name, description: description || undefined, sku: String(product.id),
        image: variants.flatMap(v => v.images),
        aggregateRating: reviews.length ? { '@type': 'AggregateRating', ratingValue: average(reviews), reviewCount: reviews.length } : undefined,
        offers: {
          '@type': 'Offer', url: `${window.location.origin}/product/${product.id}`, price: final, priceCurrency: 'DZD',
          availability: `https://schema.org/${variants.some(v => v.sizes.some(s => Number(s.stock) > 0)) ? 'InStock' : 'OutOfStock'}`,
        },
      }} />

      <div lang={lang} inert={formVisible} className={`fixed bottom-0 inset-x-0 z-40 bg-[#F6F2FC] pb-[env(safe-area-inset-bottom)] transition-transform ${formVisible ? 'translate-y-[120%]' : ''}`}>
        {err && <p role="alert" dir={dir} className="text-[14px] text-rose text-center pt-2 px-5">{err}</p>}
        <div className="max-w-md md:max-w-5xl mx-auto px-[23px] pt-6 pb-[23px] short:py-2 flex items-center gap-[14px]">
          {totalStock > 0 ? (
            <>
              <QtyPill qty={qty} onLess={less} onMore={more} />
              <button onClick={handleOrder} className="tap store-main flex-1 min-w-0 h-11 rounded-full text-[16px] max-[350px]:text-[15px] flex items-center justify-center gap-[7px] max-[350px]:gap-1.5 whitespace-nowrap">
                <span className="max-[379px]:hidden"><CartIcon size={21} /></span> <span className="font-semibold">{t('Commander', 'اطلب الآن')}</span> <b className="font-bold">{(final * qty).toFixed(0)} DA</b>
              </button>
            </>
          ) : <p className="flex-1 h-11 flex items-center justify-center rounded-full bg-white text-[#555] text-[16px] font-medium">{t('Couleur épuisée', 'نفد هذا اللون')}</p>}
        </div>
      </div>
    </div>
  );
}
