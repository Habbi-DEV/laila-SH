import { Link, useNavigate } from 'react-router-dom';
import { setLang, useLang } from '../../lib/i18n';
import { useCartCount } from '../../lib/useCartCount';
import { BackIcon, CartIcon } from './ProductIcons';

export const roundButton = 'tap pointer-events-auto relative w-[46px] h-[46px] rounded-full bg-[#F8F5FF] text-[#16103A] flex items-center justify-center shrink-0';

export function BackButton({ className = '' }: { className?: string }) {
  const navigate = useNavigate();
  const { t } = useLang();
  return <button aria-label={t('Retour', 'رجوع')} onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/shop'))} className={`${roundButton} ${className}`}><BackIcon /></button>;
}

// Deux langues dans un rectangle : activer l'une désactive l'autre.
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, t } = useLang();
  return (
    <div role="group" dir="ltr" aria-label={t('Langue', 'اللغة')} className={`pointer-events-auto relative shrink-0 w-[62px] h-[30px] p-[3px] rounded-[10px] bg-[#F8F5FF] ring-1 ring-inset ring-burgundy/12 flex ${className}`}>
      <span aria-hidden className={`store-main absolute top-[3px] left-[3px] w-[28px] h-[24px] rounded-[7px] shadow-[0_2px_5px_-1px_rgba(80,41,188,0.45)] transition-transform duration-300 ease-out ${lang === 'fr' ? 'translate-x-[28px]' : ''}`} />
      {(['ar', 'fr'] as const).map(l => (
        <button key={l} lang={l} aria-label={l === 'ar' ? 'العربية' : 'Français'} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={`relative flex-1 text-[11px] font-bold tracking-[0.04em] transition-colors after:absolute after:-inset-y-2.5 after:inset-x-0 ${lang === l ? 'text-white' : 'text-[#6A6580]'}`}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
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
