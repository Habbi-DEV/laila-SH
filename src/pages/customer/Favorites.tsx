import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Page, { Empty } from '../../components/customer/Page';
import ProductCard from '../../components/customer/ProductCard';
import { HeartIcon } from '../../components/customer/ProductIcons';
import { ProductGridSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { useFavorites } from '../../lib/favorites';
import { useLang } from '../../lib/i18n';
import { catalogError } from '../../lib/orderError';
import { usePageMeta } from '../../lib/usePageMeta';
import type { Product } from '../../lib/types';

export default function Favorites() {
  const { t } = useLang();
  const ids = useFavorites();
  const [all, setAll] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  usePageMeta(t('Mes favoris', 'المفضلة'));

  useEffect(() => {
    ProductsAPI.getProducts().then(setAll).catch(e => setErr(catalogError(e))).finally(() => setLoading(false));
  }, []);

  const list = ids.flatMap(id => all.filter(p => p.id === id && p.status === 'active'));

  return (
    <Page wide>
      <h1 className="text-[24px] font-bold mb-5">{t('Mes favoris', 'المفضلة')}</h1>
      {loading ? <ProductGridSkeleton count={2} /> : err ? <p role="alert" className="text-[15px] text-rose text-center py-12">{err}</p>
        : list.length === 0 ? (
          <Empty icon={<HeartIcon on={false} />} text={t('Touchez le cœur sur un produit pour le retrouver ici.', 'اضغط على القلب في صفحة أي منتج لتجده هنا.')}
            action={<Link to="/shop" className="tap store-main h-12 px-7 rounded-full text-[16px] font-semibold flex items-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>} />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">{list.map(p => <ProductCard key={p.id} product={p} />)}</div>
        )}
    </Page>
  );
}
