import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Heart, Sparkles, Menu, X, ShoppingBag, Receipt } from 'lucide-react';
import { usePageMeta } from '../../lib/usePageMeta';
import BottomNav from '../../components/customer/BottomNav';
import ProductCard from '../../components/customer/ProductCard';
import { ProductGridSkeleton } from '../../components/customer/Skeleton';
import { ProductsAPI } from '../../lib/api';
import { cartCount } from '../../lib/cart';
import type { Product, Category } from '../../lib/types';

export default function Home() {
  usePageMeta();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [count, setCount] = useState(cartCount());

  useEffect(() => {
    const h = () => setCount(cartCount());
    window.addEventListener('cart-changed', h);
    return () => window.removeEventListener('cart-changed', h);
  }, []);

  useEffect(() => {
    Promise.all([
      ProductsAPI.getProducts().then(setProducts),
      ProductsAPI.getCategories().then(setCategories),
    ]).catch(e => setErr(e.message)).finally(() => setLoading(false));
  }, []);

  const active = products.filter(p => p.status === 'active');
  const featured = active.filter(p => p.featured).slice(0, 4);
  const selection = featured.length ? featured : active.slice(0, 4);
  const coupsDeCoeur = active.filter(p => !selection.includes(p)).slice(0, 8);

  return (
    <div className="min-h-screen bg-ivory pb-24">

      {/* Hero Banner */}
      <section className="relative h-[420px] md:h-[600px] shadow-[0_12px_40px_-8px_rgba(0,0,0,0.18)]">
        <div className="absolute inset-0 overflow-hidden rounded-t-3xl">
          <img src="/images/hero-campaign.jpg" alt="Laila Shoes" className="absolute inset-0 w-full h-full object-cover object-top" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
        </div>

        {/* Dropdown menu bar - above hero image only */}
        <div className="relative z-20 max-w-md md:max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="tap p-2 -ml-2 text-white"
            aria-label="Menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <Link to="/cart" aria-label={`Panier, ${count} article(s)`} className="tap relative p-2 text-white">
            <ShoppingBag size={20} />
            {count > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-burgundy text-white text-[10px] font-semibold flex items-center justify-center">{count}</span>
            )}
          </Link>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="absolute top-14 inset-x-0 z-30 mx-4 md:max-w-xs rounded-2xl bg-white/95 backdrop-blur-xl shadow-[0_8px_32px_-8px_rgba(0,0,0,0.2)] overflow-hidden"
            >
              <Link to="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-5 py-3 text-ink border-b border-bordergray/60">
                <Sparkles size={18} className="text-gold" /> Accueil
              </Link>
              <Link to="/shop" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-5 py-3 text-ink border-b border-bordergray/60">
                <ChevronRight size={18} className="text-gold" /> Boutique
              </Link>
              <Link to="/cart" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-5 py-3 text-ink border-b border-bordergray/60">
                <ShoppingBag size={18} className="text-gold" /> Panier
              </Link>
              <Link to="/orders" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-5 py-3 text-ink">
                <Receipt size={18} className="text-gold" /> Commandes
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="absolute left-6 md:left-[max(1.25rem,calc(50%-35rem))] top-[42%] md:top-[70%] z-10 text-left max-w-[190px]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className="sr-only">Laila Shoes — chaussures et sacs pour femme</h1>
            <Link to="/shop"
                className="tap inline-block bg-white/85 backdrop-blur-md text-ink border border-gold/50 px-7 py-3 rounded-full text-sm font-semibold tracking-wide shadow-xl hover:bg-white transition-colors"
              >
                Découvrir
            </Link>
          </motion.div>
        </div>
      </section>

      <main className="max-w-md md:max-w-6xl mx-auto px-4">
        {/* Category Cards */}
        <section className="-mt-8 relative z-10">
          <div className="grid grid-cols-2 gap-3 md:gap-6 md:max-w-2xl md:mx-auto">
            {categories.map((c, i) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Link to={`/shop/${c.slug}`}>
                  <div className="relative aspect-[4/5] rounded-2xl overflow-hidden shadow-[0_8px_28px_-8px_rgba(0,0,0,0.2)] group">
                    <img src={c.image} alt={c.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-4">
                      <h3 className="font-serif text-white text-lg leading-tight">{c.name}</h3>
                      <span className="text-gold text-xs flex items-center gap-1 mt-1">Tout voir <ChevronRight size={12} /></span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Sélection */}
        {!loading && selection.length > 0 && (
          <section className="mt-10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-xl text-ink">Sélection</h2>
              <Link to="/shop" className="text-burgundy text-xs font-medium flex items-center gap-1">
                Tout voir <ChevronRight size={14} />
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
              {selection.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
            </div>
          </section>
        )}

        {/* Coups de cœur */}
        {(loading || err || coupsDeCoeur.length > 0 || !active.length) && <section className="mt-10">
          <div className="flex items-center gap-2 mb-4">
            <Heart className="text-burgundy" size={18} fill="currentColor" />
            <h2 className="font-serif text-xl text-ink">Coups de cœur</h2>
          </div>
          {loading ? <ProductGridSkeleton count={4} /> : err ? (
            <p className="text-sm text-rose text-center py-12">{err}</p>
          ) : coupsDeCoeur.length === 0 ? (
            <p className="text-sm text-ink/40 text-center py-12">Aucun produit pour le moment</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
              {coupsDeCoeur.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
            </div>
          )}
        </section>}

        {/* Brand strip */}
        <section className="mt-12 mb-2">
          <div className="bg-burgundy rounded-2xl p-6 text-center shadow-[0_8px_28px_-8px_rgba(76,42,133,0.35)]">
            <Sparkles className="text-gold mx-auto mb-2" size={24} />
            <p className="font-serif text-white text-lg">Livraison dans toute l'Algérie</p>
            <p className="text-white/70 text-xs mt-1">Paiement à la livraison · 58 wilayas</p>
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
