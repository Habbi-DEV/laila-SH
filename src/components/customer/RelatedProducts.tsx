import { useEffect, useState } from 'react';
import { ProductsAPI } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import type { Product } from '../../lib/types';
import ProductCard from './ProductCard';

// Même catégorie d'abord, puis le reste ; jamais un produit épuisé.
export default function RelatedProducts({ product, className = '' }: { product: Product; className?: string }) {
  const { t, dir, lang } = useLang();
  const [list, setList] = useState<Product[]>([]);
  useEffect(() => {
    let live = true;
    ProductsAPI.getProducts().then(all => {
      const others = all.filter(p => p.id !== product.id && p.in_stock !== false);
      const same = (p: Product) => Number(p.category_id === product.category_id);
      if (live) setList(others.sort((a, b) => same(b) - same(a)).slice(0, 4));
    }).catch(() => { /* bloc facultatif : la fiche reste utilisable */ });
    return () => { live = false; };
  }, [product.id, product.category_id]);
  if (!list.length) return null;
  return (
    <section dir={dir} lang={lang} className={className}>
      <h2 className="mb-4 text-[20px] font-bold">{t('Vous aimerez aussi', 'قد يعجبك أيضًا')}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5">
        {list.map(p => <ProductCard key={p.id} product={p} />)}
      </div>
    </section>
  );
}
