import { Link, useNavigate } from 'react-router-dom';
import { setLang, useLang } from '../../lib/i18n';
import { useCartCount } from '../../lib/useCartCount';
import { BackIcon, CartIcon, HeartIcon } from './ProductIcons';

export const roundButton = 'tap pointer-events-auto relative w-[46px] h-[46px] rounded-full bg-[#F8F5FF] text-[#16103A] flex items-center justify-center shrink-0';

export function BackButton({ className = '' }: { className?: string }) {
  const navigate = useNavigate();
  const { t } = useLang();
  return <button aria-label={t('Retour', 'رجوع')} onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/shop'))} className={`${roundButton} ${className}`}><BackIcon /></button>;
}

export function LangButton({ className = '' }: { className?: string }) {
  const { lang } = useLang();
  const next = lang === 'ar' ? 'fr' : 'ar';
  return (
    <button lang={next} aria-label={next === 'fr' ? 'Français' : 'العربية'} onClick={() => setLang(next)} className={`${roundButton} font-bold ${next === 'fr' ? 'text-[15px]' : 'text-[19px]'} ${className}`}>
      {next === 'fr' ? 'FR' : 'ع'}
    </button>
  );
}

export function FavoritesButton({ className = '' }: { className?: string }) {
  const { t } = useLang();
  return <Link to="/favorites" aria-label={t('Mes favoris', 'المفضلة')} className={`${roundButton} text-burgundy! ${className}`}><HeartIcon on /></Link>;
}

export function CartButton({ className = '' }: { className?: string }) {
  const { t } = useLang();
  const count = useCartCount();
  return (
    <Link to="/cart" aria-label={t(`Panier, ${count} article(s)`, `السلة، ${count}`)} className={`${roundButton} ${className}`}>
      <CartIcon />
      {count > 0 && <span className="absolute top-[11px] right-[11px] w-2 h-2 rounded-full bg-burgundy ring-2 ring-[#F8F5FF]" />}
    </Link>
  );
}
