import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import BottomNav from '../../components/customer/BottomNav';
import ProductCard from '../../components/customer/ProductCard';
import { ProductGridSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { effectivePrice } from '../../lib/cart';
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
  { key: 'all', label: 'Tout' },
  { key: 'souliers-sandales', label: 'Souliers & Sandales' },
  { key: 'sacs', label: 'Sacs' },
];

const SHOE_SUBFILTERS = [
  { key: 'all', label: 'Tous' },
  { key: 'soulier', label: 'Souliers' },
  { key: 'sandales', label: 'Sandales' },
];

type Sort = 'recent' | 'asc' | 'desc';

// minuscules, sans accents
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Shop() {
  const { category } = useParams();
  const navigate = useNavigate();
  const catTab = category || 'all'; // l'URL est la seule source de vérité
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [shoeSubFilter, setShoeSubFilter] = useState<string>('all');
  const [selSize, setSelSize] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  usePageMeta(CAT_TABS.find(t => t.key === catTab && t.key !== 'all')?.label || 'Boutique');

  useEffect(() => {
    let stale = false; // ignore une réponse arrivée après un changement d'onglet
    setLoading(true); setErr('');
    setSelSize(null);
    setShoeSubFilter('all');
    ProductsAPI.getProducts(catTab === 'all' ? undefined : { category: catTab })
      .then(data => { if (!stale) setProducts(data.filter(p => p.status === 'active')); })
      .catch(e => { if (!stale) setErr(e.message); })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [catTab]);

  const switchCat = (key: string) => navigate(key === 'all' ? '/shop' : `/shop/${key}`, { replace: true });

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
    <div className="min-h-screen bg-ivory">
      <TopBar title="Boutique" />
      <main className="max-w-md md:max-w-6xl mx-auto px-5 pb-28 pt-4">
        <h1 className="font-serif text-2xl mb-4">Boutique</h1>

        <div className="flex gap-2 mb-3 md:max-w-xl">
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/50 pointer-events-none" />
            <input type="search" aria-label="Rechercher un produit" placeholder="Nom ou couleur" value={query} onChange={e => setQuery(e.target.value)}
              className="w-full h-11 pl-10 pr-3 rounded-xl border border-bordergray bg-white text-base focus:border-burgundy outline-none" />
          </div>
          <select aria-label="Trier" value={sort} onChange={e => setSort(e.target.value as Sort)}
            className="h-11 px-2 rounded-xl border border-bordergray bg-white text-sm focus:border-burgundy outline-none">
            <option value="recent">Nouveautés</option>
            <option value="asc">Prix croissant</option>
            <option value="desc">Prix décroissant</option>
          </select>
        </div>

        {/* Category pills */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 mb-3">
          {CAT_TABS.map(tab => (
            <button key={tab.key} onClick={() => switchCat(tab.key)}
              className={`tap shrink-0 h-9 px-4 rounded-full text-sm font-medium border transition-all ${catTab === tab.key
                ? 'border-burgundy bg-burgundy text-white'
                : 'border-bordergray bg-white text-ink/60'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Shoe sub-filters (only when shoes category is active) */}
        <AnimatePresence>
          {catTab === 'souliers-sandales' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mb-3">
              <div className="flex gap-2">
                {SHOE_SUBFILTERS.map(sf => (
                  <button key={sf.key} onClick={() => setShoeSubFilter(sf.key)}
                    className={`tap h-8 px-3 rounded-full text-xs font-medium border transition-all ${shoeSubFilter === sf.key
                      ? 'border-rose bg-rose/10 text-rose'
                      : 'border-bordergray bg-white text-ink/50'}`}>
                    {sf.label}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic size filter pills */}
        {availableSizes.length > 0 && (
          <div className="flex items-center gap-2 mb-4">
            <div className="flex items-center gap-1 shrink-0 text-ink/40">
              <SlidersHorizontal size={13} />
              <span className="text-[11px] font-medium">Tailles</span>
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar flex-1">
              {availableSizes.map(size => (
                <button key={size} onClick={() => setSelSize(selSize === size ? null : size)}
                  className={`tap shrink-0 min-w-[36px] h-9 px-2.5 rounded-lg text-xs font-medium border transition-all ${selSize === size
                    ? 'border-burgundy bg-burgundy text-white'
                    : 'border-bordergray bg-white text-ink/70 hover:border-burgundy/40'}`}>
                  {size}
                </button>
              ))}
              {selSize && (
                <button onClick={() => setSelSize(null)} className="tap shrink-0 h-9 px-2 rounded-lg text-ink/40 flex items-center gap-0.5">
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Results count */}
        {!loading && (
          <p className="text-xs text-ink/40 mb-3">{filtered.length} produit{filtered.length > 1 ? 's' : ''}{selSize && ` · Taille ${selSize}`}</p>
        )}

        {/* Products grid */}
        {loading ? <ProductGridSkeleton count={6} /> : err ? (
          <p className="text-sm text-rose text-center py-12">{err}</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-sm text-ink/40">Aucun produit ne correspond</p>
            {(selSize || query) && <button onClick={() => { setSelSize(null); setQuery(''); }} className="tap text-sm text-burgundy mt-3">Effacer les filtres</button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 md:gap-x-5 gap-y-6">
            {filtered.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
