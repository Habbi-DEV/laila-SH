import { Link } from 'react-router-dom';
import type { Product } from '../../lib/types';
import Img from './Img';
import { ProductsAPI } from '../../lib/api';
import { effectivePrice } from '../../lib/cart';

interface CardProduct extends Product { cover_image?: string; in_stock?: boolean }

export default function ProductCard({ product, priority = false }: { product: CardProduct; priority?: boolean }) {
  const final = effectivePrice(Number(product.price), Number(product.discount || 0));
  // Dès que le doigt ou la souris touche la carte, la fiche commence à charger.
  const prefetch = () => { ProductsAPI.getProductById(product.id).catch(() => {}); };
  return (
    <Link to={`/product/${product.id}`} onPointerEnter={prefetch} onFocus={prefetch} dir="ltr" lang="fr" className="classic block">
      <div className="group">
        <div className="rounded-2xl overflow-hidden bg-lavender shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)]">
          <div className="relative aspect-[4/5] bg-white">
            {product.cover_image ? (
              <Img width={480} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} src={product.cover_image} alt={product.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
            ) : (
              <div className="w-full h-full shimmer" />
            )}
            {Number(product.discount) > 0 && (
              <span className="absolute top-3 left-3 bg-burgundy text-white text-[10px] font-semibold tracking-wide px-2.5 py-1 rounded-full">−{product.discount}%</span>
            )}
            {product.in_stock === false && (
              <span className="absolute top-3 right-3 bg-ink/70 text-white text-[10px] tracking-wide px-2.5 py-1 rounded-full">Épuisé</span>
            )}
          </div>
          <div className="p-3">
            <h3 className="font-serif text-[15px] leading-snug text-ink truncate">{product.name}</h3>
            {product.colors && product.colors[0]?.name && (
              <p className="text-xs text-ink/50 mt-0.5">{product.colors[0].name}</p>
            )}
            <div className="flex items-center justify-between gap-2 mt-1.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                {Number(product.discount) > 0 && <span className="text-xs text-ink/40 line-through whitespace-nowrap">{Number(product.price).toFixed(0)} DA</span>}
                <span className="text-sm font-semibold text-burgundy whitespace-nowrap">{final.toFixed(0)} DA</span>
              </div>
              {product.colors && product.colors.length > 0 && (
                <div className="flex shrink-0 -space-x-1">
                  {product.colors.slice(0, 4).map((c, i) => (
                    <span key={i} className="w-3 h-3 rounded-full ring-1 ring-white" style={{ background: c.hex }} />
                  ))}
                </div>
              )}
            </div>
            <span className={`inline-block mt-2 text-[10px] px-2 py-0.5 rounded-full ${product.in_stock === false ? 'bg-rose/10 text-rose' : 'bg-green-50 text-green-700'}`}>
              ● {product.in_stock === false ? 'Rupture de stock' : 'En stock'}
            </span>
            <div
              className={`tap mt-2 w-full h-9 rounded-full flex items-center justify-center text-xs font-medium ${product.in_stock === false ? 'bg-lavender text-ink/35' : 'bg-black text-white'}`}
            >
              {product.in_stock === false ? 'Indisponible' : 'Commander'}
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
