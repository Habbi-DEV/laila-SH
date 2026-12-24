import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../../lib/usePageMeta';
import { useLang, categoryAr } from '../../lib/i18n';
import { catalogError } from '../../lib/orderError';
import BottomNav from '../../components/customer/BottomNav';
import Footer from '../../components/customer/Footer';
import Img from '../../components/customer/Img';
import ProductCard from '../../components/customer/ProductCard';
import TopBar from '../../components/customer/TopBar';
import TrustBoxes from '../../components/customer/TrustBoxes';
import { ProductGridSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import type { Product, Category } from '../../lib/types';

export default function Home() {
  usePageMeta();
  const { t, lang, dir } = useLang();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([
      ProductsAPI.getProducts().then(setProducts),
      ProductsAPI.getCategories().then(setCategories),
    ]).catch(e => setErr(catalogError(e))).finally(() => setLoading(false));
  }, []);

  const active = products.filter(p => p.status === 'active');
  const featured = active.filter(p => p.featured).slice(0, 4);
  const selection = featured.length ? featured : active.slice(0, 4);
  const coupsDeCoeur = active.filter(p => !selection.includes(p)).slice(0, 8);

  return (
    <div className="store min-h-screen bg-white pb-28">
      <section dir="ltr" className="relative h-[430px] short:h-[320px] md:h-[600px]">
        <img src="/images/hero.webp" srcSet="/images/hero-800.webp 800w, /images/hero.webp 1402w" sizes="100vw" alt="" className="absolute inset-0 w-full h-full object-cover object-top" fetchPriority="high" />
        <TopBar overlay langSwitch wide />
        <div className="absolute z-10 left-[23px] sm:left-[max(23px,calc(50%-21rem+23px))] md:left-[max(23px,calc(50%-36rem+23px))] top-[92px] md:top-[36%] flex flex-col items-start gap-4 md:gap-7">
          <h1 className="sr-only">{t('Laila Shoes, chaussures et sacs pour femme', 'Laila Shoes، أحذية وحقائب نسائية')}</h1>
          <Link to="/shop" lang={lang} className="tap store-main h-11 px-6 rounded-full text-[15px] font-semibold flex items-center shadow-[0_8px_18px_-6px_rgba(80,41,188,0.6)]">{t('Voir la boutique', 'تصفّح المتجر')}</Link>
        </div>
      </section>

      <main lang={lang} dir={dir} className="relative -mt-[42px] rounded-t-[42px] bg-white">
        <div className="max-w-md sm:max-w-2xl md:max-w-6xl mx-auto px-[23px] pt-[23px]">
          <section aria-label={t('Catégories', 'الأقسام')} className="grid grid-cols-2 gap-3 md:gap-6 sm:max-w-md md:max-w-2xl sm:mx-auto">
            {categories.map(c => (
              <Link key={c.id} to={`/shop/${c.slug}`} className="tap group relative aspect-[4/5] rounded-2xl overflow-hidden shadow-[0_8px_28px_-8px_rgba(0,0,0,0.2)]">
                <Img width={480} loading="eager" src={c.image} alt="" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent" />
                <span className="absolute bottom-0 inset-x-0 p-4 text-white">
                  <span className="block text-[18px] leading-6 font-bold">{t(c.name, categoryAr(c.name))}</span>
                  <span className="block text-[13px] font-medium mt-0.5">{t('Tout voir', 'عرض الكل')}</span>
                </span>
              </Link>
            ))}
          </section>

          <TrustBoxes className="mt-5 sm:max-w-md md:max-w-2xl sm:mx-auto" />

          {!loading && selection.length > 0 && (
            <section className="mt-9">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[22px] font-bold">{t('Sélection', 'مختارات')}</h2>
                <Link to="/shop" className="py-2.5 text-[14px] font-semibold text-burgundy">{t('Tout voir', 'عرض الكل')}</Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-5">
                {selection.map(p => <ProductCard key={p.id} product={p} />)}
              </div>
            </section>
          )}

          {(loading || err || coupsDeCoeur.length > 0 || !active.length) && <section className="mt-9">
            <h2 className="text-[22px] font-bold mb-4">{t('Coups de cœur', 'نالت إعجابنا')}</h2>
            {loading ? <ProductGridSkeleton count={4} /> : err ? (
              <p role="alert" className="text-[15px] text-rose text-center py-12">{err}</p>
            ) : coupsDeCoeur.length === 0 ? (
              <p className="text-[15px] text-[#555] text-center py-12">{t('Aucun produit pour le moment', 'لا توجد منتجات حاليًا')}</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-5">
                {coupsDeCoeur.map(p => <ProductCard key={p.id} product={p} />)}
              </div>
            )}
          </section>}
          <Footer />
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
