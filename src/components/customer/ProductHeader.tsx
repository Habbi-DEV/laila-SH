import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, Share2, ShoppingBag } from 'lucide-react';
import { useCartCount } from '../../lib/useCartCount';

interface Props { name: string; solid: boolean; shared: boolean; onShare: () => void }

// Téléphone : boutons ronds posés sur la photo, puis barre blanche avec le nom une fois la photo passée.
export default function ProductHeader({ name, solid, shared, onShare }: Props) {
  const navigate = useNavigate();
  const count = useCartCount();
  const round = `tap pointer-events-auto relative w-11 h-11 rounded-full flex items-center justify-center text-ink shrink-0 ${solid ? '' : 'bg-white/95 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.25)]'}`;
  return (
    <header className={`md:hidden fixed top-0 inset-x-0 z-40 pointer-events-none border-b transition-colors ${solid ? 'bg-white/95 backdrop-blur-xl border-bordergray/70' : 'border-transparent'}`}>
      <div className={`max-w-md mx-auto flex items-center gap-2 transition-all ${solid ? 'px-2 py-1.5' : 'px-4 py-3'}`}>
        <button aria-label="رجوع" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/shop'))} className={round}><ChevronLeft size={22} /></button>
        <span aria-hidden className={`flex-1 min-w-0 truncate text-center font-serif text-base transition-opacity ${solid ? '' : 'opacity-0'}`}>{name}</span>
        <button aria-label={shared ? 'تم نسخ الرابط' : 'مشاركة'} onClick={onShare} className={round}>{shared ? <Check size={18} className="text-green-600" /> : <Share2 size={18} />}</button>
        <Link to="/cart" aria-label={`السلة، ${count}`} className={round}>
          <ShoppingBag size={19} />
          {count > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-burgundy text-white text-[11px] font-semibold flex items-center justify-center">{count}</span>}
        </Link>
      </div>
    </header>
  );
}
