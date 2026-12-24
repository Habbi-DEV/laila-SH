import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronDown, Search } from 'lucide-react';
import Page from '../../components/customer/Page';
import ProductCard from '../../components/customer/ProductCard';
import { ProductGridSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { effectivePrice } from '../../lib/cart';
import { useLang } from '../../lib/i18n';
import { catalogError } from '../../lib/orderError';
import { isEu, sizeLabel } from '../../lib/sizes';
import { usePageMeta } from '../../lib/usePageMeta';
import type { Product } from '../../lib/types';

interface ShopProduct extends Product {
  cover_image?: string;
  in_stock?: boolean;
  sizes?: string[];
}

// Ces clés doivent correspondre EXACTEMENT au slug des catégories en base
// (table `categories`), sinon l'API silencieusement ignore le filtre et
// renvoie tous les produits. Slugs réels actuels : 'souliers-sandales', 'sacs'.
const CAT_TABS = [
  { key: 'all', fr: 'Tout', ar: 'الكل' },
  { key: 'souliers-sandales', fr: 'Souliers & Sandales', ar: 'أحذية وصنادل' },
  { key: 'sacs', fr: 'Sacs', ar: 'حقائب' },
];

const SHOE_SUBFILTERS = [
  { key: 'all', fr: 'Tous', ar: 'الكل' },
  { key: 'soulier', fr: 'Souliers', ar: 'أحذية' },
  { key: 'sandales', fr: 'Sandales', ar: 'صنادل' },
];

const chip = (on: boolean) => `tap relative shrink-0 h-10 px-4 rounded-[13px] text-[14px] font-semibold after:absolute after:-inset-y-1 after:inset-x-0 ${on ? 'store-main shadow-[0_6px_12px_-3px_rgba(80,41,188,0.4)]' : 'bg-[#F4F3FB] text-[#444]'}`;

type Sort = 'recent' | 'asc' | 'desc';

// minuscules, sans accents
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Shop() {
  const { t } = useLang();
  const { category } = useParams();
  const navigate = useNavigate();
  const catTab = category || 'all'; // l'URL est la seule source de vérité
  const [all, setAll] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [shoeSubFilter, setShoeSubFilter] = useState<string>('all');
  const [selSize, setSelSize] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const tab = CAT_TABS.find(c => c.key === catTab && c.key !== 'all');
  const title = tab ? t(tab.fr, tab.ar) : t('Boutique', 'المتجر');
  usePageMeta(title);

  useEffect(() => {
    ProductsAPI.getProducts()
      .then(data => setAll(data.filter(p => p.status === 'active')))
      .catch(e => setErr(catalogError(e)))
      .finally(() => setLoading(false));
  }, []);

  // Tout le catalogue est déjà chargé : changer d'onglet ne demande rien au serveur.
  const products = useMemo(() => (catTab === 'all' ? all : all.filter(p => p.category_slug === catTab)), [all, catTab]);

  const switchCat = (key: string) => {
    setSelSize(null);
    setShoeSubFilter('all');
    navigate(key === 'all' ? '/shop' : `/shop/${key}`, { replace: true });
  };

  // Dynamically compute available sizes from the currently loaded products
  const availableSizes = useMemo(() => {
    const sizeSet = new Set<string>();
    products.forEach(p => {
      (p.sizes || []).forEach(s => sizeSet.add(s));
    });
    return [...sizeSet].sort((a, b) => {
      const na = Number(a), nb = Number(b);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });
  }, [products]);

  // Filter by shoe sub-type (soulier vs sandales) — based on product name keywords
  const afterSubFilter = useMemo(() => {
    if (catTab !== 'souliers-sandales' || shoeSubFilter === 'all') return products;
    if (shoeSubFilter === 'sandales') {
      return products.filter(p => /sandale|sandals|mule|tong/i.test(p.name));
    }
    // soulier = everything in shoes that's not a sandale
    return products.filter(p => !/sandale|sandals|mule|tong/i.test(p.name));
  }, [products, catTab, shoeSubFilter]);

  const filtered = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const price = (p: ShopProduct) => effectivePrice(Number(p.price), Number(p.discount || 0));
    const list = afterSubFilter.filter(p => {
      const haystack = plain([p.name, p.category_name, ...(p.colors || []).map(c => c.name)].join(' '));
      return (!selSize || (p.sizes || []).includes(selSize)) && words.every(w => haystack.includes(w));
    });
    if (sort === 'asc') return [...list].sort((a, b) => price(a) - price(b));
    if (sort === 'desc') return [...list].sort((a, b) => price(b) - price(a));
    return list; // l'API renvoie déjà les plus récents d'abord
  }, [afterSubFilter, selSize, query, sort]);

  return (
    <Page wide langSwitch>
      <h1 className="text-[24px] font-bold mb-4">{title}</h1>

      <div className="flex gap-2 mb-3 md:max-w-xl">
        <div className="relative flex-1 min-w-0">
          <Search size={18} className="absolute start-4 top-1/2 -translate-y-1/2 text-[#666] pointer-events-none" />
          <input type="search" aria-label={t('Rechercher un produit', 'ابحث عن منتج')} placeholder={t('Chercher', 'ابحث')} value={query} onChange={e => setQuery(e.target.value)}
            className="w-full h-11 ps-11 max-[379px]:ps-10 pe-3 rounded-full bg-[#F4F3FB] text-[16px] placeholder:text-[#666] outline-none focus:ring-2 focus:ring-burgundy" />
        </div>
        <div className="relative">
        <select aria-label={t('Trier', 'الترتيب')} value={sort} onChange={e => setSort(e.target.value as Sort)}
          className="h-11 appearance-none ps-4 pe-9 max-[379px]:ps-3.5 max-[379px]:pe-8 rounded-full bg-[#F4F3FB] text-[16px] font-semibold text-[#444] outline-none focus:ring-2 focus:ring-burgundy">
          <option value="recent">{t('Récents', 'الأحدث')}</option>
          <option value="asc">{t('Moins chers', 'الأرخص أولًا')}</option>
          <option value="desc">{t('Plus chers', 'الأغلى أولًا')}</option>
        </select>
        <ChevronDown size={17} className="absolute end-3 top-1/2 -translate-y-1/2 text-[#555] pointer-events-none" />
        </div>
      </div>

      <div className="flex gap-[9.5px] overflow-x-auto no-scrollbar -mx-[23px] px-[23px] pt-1 pb-3">
        {CAT_TABS.map(c => (
          <button key={c.key} aria-pressed={catTab === c.key} onClick={() => switchCat(c.key)} className={chip(catTab === c.key)}>{t(c.fr, c.ar)}</button>
        ))}
      </div>

      {catTab === 'souliers-sandales' && (
        <div className="fade-in flex gap-5 pb-2">
          {SHOE_SUBFILTERS.map(sf => (
            <button key={sf.key} aria-pressed={shoeSubFilter === sf.key} onClick={() => setShoeSubFilter(sf.key)}
              className={`h-11 min-w-11 text-[14px] font-semibold border-b-2 ${shoeSubFilter === sf.key ? 'border-burgundy text-burgundy' : 'border-transparent text-[#555]'}`}>{t(sf.fr, sf.ar)}</button>
          ))}
        </div>
      )}

      {availableSizes.length > 0 && (
        <div className="flex gap-[9.5px] overflow-x-auto no-scrollbar -mx-[23px] px-[23px] pt-1 pb-3">
          {availableSizes.map(size => (
            <button key={size} aria-pressed={selSize === size} onClick={() => setSelSize(selSize === size ? null : size)} className={chip(selSize === size)}>
              {isEu(size) ? size : sizeLabel(size, t)}
            </button>
          ))}
        </div>
      )}

      {!loading && (
        <p className="text-[13px] text-[#555] mb-3">{t(`${filtered.length} produit${filtered.length > 1 ? 's' : ''}`, `عدد المنتجات: ${filtered.length}`)}</p>
      )}

      {loading ? <ProductGridSkeleton count={6} /> : err ? (
        <p role="alert" className="text-[15px] text-rose text-center py-12">{err}</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-[16px] text-[#444]">{t('Aucun produit ne correspond', 'لا يوجد منتج مطابق')}</p>
          {(selSize || query) && <button onClick={() => { setSelSize(null); setQuery(''); }} className="tap h-11 px-4 mt-3 text-[15px] font-semibold text-burgundy">{t('Effacer les filtres', 'إزالة التصفية')}</button>}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 md:gap-x-5 gap-y-6">
          {filtered.map((p, i) => <ProductCard key={p.id} product={p} priority={i < 2} />)}
        </div>
      )}
    </Page>
  );
}
