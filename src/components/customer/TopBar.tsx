import { Link } from 'react-router-dom';
import { useLang } from '../../lib/i18n';
import { BackButton, CartButton, FavoritesButton, LangButton } from './HeaderButtons';
import Logo from './Logo';

// `overlay` : boutons posés sur la grande photo de l'accueil.
export default function TopBar({ showBack = false, overlay = false }: { showBack?: boolean; overlay?: boolean }) {
  const { t, lang } = useLang();
  const shade = overlay ? 'shadow-[0_3px_12px_-4px_rgba(0,0,0,0.25)]' : '';
  return (
    <header dir="ltr" className={overlay ? 'absolute top-0 inset-x-0 z-40' : 'sticky top-0 z-40 bg-white/95 backdrop-blur-xl shadow-[0_4px_16px_-10px_rgba(60,50,90,0.35)]'}>
      <div className={`max-w-md md:max-w-6xl mx-auto px-[23px] flex items-center gap-2 ${overlay ? 'pt-[23px]' : 'py-2'}`}>
        {showBack && <BackButton />}
        {overlay ? <LangButton className={shade} /> : <Link to="/" aria-label="Laila Shoes" className="tap"><Logo className={showBack ? 'text-[19px] ps-1' : 'text-[21px]'} /></Link>}
        <span className="flex-1" />
        <nav aria-label="Navigation" lang={lang} className={`hidden md:flex items-center gap-7 me-4 text-[15px] font-semibold ${overlay ? 'rounded-full bg-[#F8F5FF] px-6 h-[46px]' : ''}`}>
          <Link to="/" className="hover:text-burgundy">{t('Accueil', 'الرئيسية')}</Link>
          <Link to="/shop" className="hover:text-burgundy">{t('Boutique', 'المتجر')}</Link>
          <Link to="/orders" className="hover:text-burgundy">{t('Mes commandes', 'طلباتي')}</Link>
        </nav>
        {!overlay && <LangButton />}
        <FavoritesButton className={`${shade} ${overlay ? '' : 'hidden md:flex'}`} />
        <CartButton className={shade} />
      </div>
    </header>
  );
}
