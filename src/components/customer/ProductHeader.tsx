import { Link, useNavigate } from 'react-router-dom';
import { useCartCount } from '../../lib/useCartCount';
import { BackIcon, CartIcon, HeartIcon } from './ProductIcons';

interface Props { name: string; solid: boolean; favorite: boolean; onFavorite: () => void }

// Téléphone : boutons ronds posés sur la photo, puis barre blanche avec le nom une fois la photo passée.
export default function ProductHeader({ name, solid, favorite, onFavorite }: Props) {
  const navigate = useNavigate();
  const count = useCartCount();
  const round = 'tap pointer-events-auto relative w-[46px] h-[46px] rounded-full bg-[#F8F5FF] text-[#16103A] shadow-[0_3px_12px_-4px_rgba(0,0,0,0.25)] flex items-center justify-center shrink-0';
  return (
    <header className={`md:hidden fixed top-0 inset-x-0 z-40 pointer-events-none transition-colors ${solid ? 'bg-white/95 backdrop-blur-xl shadow-[0_4px_16px_-8px_rgba(0,0,0,0.2)]' : ''}`}>
      <div className={`max-w-md mx-auto px-[23px] flex items-center gap-2 transition-all ${solid ? 'py-1.5' : 'py-[23px]'}`}>
        <button aria-label="رجوع" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/shop'))} className={round}><BackIcon /></button>
        <span aria-hidden className={`flex-1 min-w-0 truncate text-center text-[16px] font-bold transition-opacity ${solid ? '' : 'opacity-0'}`}>{name}</span>
        <button aria-label="المفضلة" aria-pressed={favorite} onClick={onFavorite} className={`${round} text-burgundy!`}><HeartIcon on={favorite} /></button>
        <Link to="/cart" aria-label={`السلة، ${count}`} className={round}>
          <CartIcon />
          {count > 0 && <span className="absolute top-[11px] right-[11px] w-2 h-2 rounded-full bg-burgundy ring-2 ring-[#F8F5FF]" />}
        </Link>
      </div>
    </header>
  );
}
