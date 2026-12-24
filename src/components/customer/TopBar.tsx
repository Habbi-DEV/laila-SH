import { Link } from 'react-router-dom';
import { useLang } from '../../lib/i18n';
import { BackButton, CartButton, LangSwitch } from './HeaderButtons';
import Logo from './Logo';

// `overlay` : boutons posés sur la grande photo de l'accueil.
// `langSwitch` : accueil et boutique seulement.
export default function TopBar({ showBack = false, overlay = false, langSwitch = false, wide = false }: { showBack?: boolean; overlay?: boolean; langSwitch?: boolean; wide?: boolean }) {
  const { t, lang } = useLang();
  const shade = overlay ? 'shadow-[0_3px_12px_-4px_rgba(0,0,0,0.25)]' : '';
  return (
    <header dir="ltr" className={overlay ? 'absolute top-0 inset-x-0 z-40' : 'sticky top-0 z-40 bg-white/95 backdrop-blur-xl shadow-[0_4px_16px_-10px_rgba(60,50,90,0.35)]'}>
      <div className={`max-w-md ${wide ? 'sm:max-w-2xl' : ''} md:max-w-6xl mx-auto px-[23px] flex items-center gap-2 ${overlay ? 'pt-[23px] short:pt-3' : 'py-2 short:py-1'}`}>
        {showBack && <BackButton />}
        <Link to="/" className="tap flex items-center min-h-11"><Logo className={showBack ? 'text-[17px] md:text-[21px]' : overlay ? 'text-[23px] md:text-[27px]' : 'text-[21px]'} /></Link>
        <span className="flex-1" />
        <nav aria-label="Navigation" lang={lang} className={`hidden md:flex items-center gap-7 me-4 text-[15px] font-semibold ${overlay ? 'rounded-full bg-[#F8F5FF] px-6 h-[46px]' : ''}`}>
          <Link to="/" className="h-11 flex items-center hover:text-burgundy">{t('Accueil', 'الرئيسية')}</Link>
          <Link to="/shop" className="h-11 flex items-center hover:text-burgundy">{t('Boutique', 'المتجر')}</Link>
          <Link to="/favorites" className="h-11 flex items-center hover:text-burgundy">{t('Favoris', 'المفضلة')}</Link>
          <Link to="/orders" className="h-11 flex items-center hover:text-burgundy">{t('Mes commandes', 'طلباتي')}</Link>
        </nav>
        {langSwitch && <LangSwitch className={`me-1 ${shade}`} />}
        <CartButton className={shade} />
      </div>
    </header>
  );
}
