import { Link, useLocation } from 'react-router-dom';
import { useLang } from '../../lib/i18n';
import { useCartCount } from '../../lib/useCartCount';
import { CartIcon, HeartIcon, HomeIcon, ReceiptIcon, StoreIcon } from './ProductIcons';

export default function BottomNav() {
  const loc = useLocation();
  const count = useCartCount();
  const { t, lang, dir } = useLang();
  const tabs = [
    { to: '/', label: t('Accueil', 'الرئيسية'), icon: <HomeIcon /> },
    { to: '/shop', label: t('Boutique', 'المتجر'), icon: <StoreIcon /> },
    { to: '/favorites', label: t('Favoris', 'المفضلة'), icon: <HeartIcon on /> },
    { to: '/cart', label: t('Panier', 'السلة'), icon: <CartIcon />, badge: true },
    { to: '/orders', label: t('Commandes', 'طلباتي'), icon: <ReceiptIcon /> },
  ];
  return (
    <nav aria-label={t('Navigation principale', 'القائمة الرئيسية')} lang={lang} dir={dir} className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#F6F2FC] pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-md short:max-w-2xl mx-auto h-(--nav) px-2 max-[350px]:px-0 grid grid-cols-5">
        {tabs.map(({ to, label, icon, badge }) => {
          const active = to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to);
          return (
            <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={`tap flex flex-col items-center justify-center gap-1 short:flex-row short:gap-2 ${active ? 'text-burgundy' : 'text-[#6A6580]'}`}>
              <span className="relative">
                {icon}
                {badge && count > 0 && <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-burgundy text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#F6F2FC]">{count}</span>}
              </span>
              <span className={`text-[12px] max-[350px]:text-[11px] max-[350px]:tracking-tight leading-4 ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
