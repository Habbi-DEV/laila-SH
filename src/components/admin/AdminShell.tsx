import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgePercent, Bell, Boxes, LayoutDashboard, LogOut, Menu, MessagesSquare, Package, ShieldCheck, ShoppingBag, Store, Truck, Users, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SystemAPI } from '../../lib/api';
import { da } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import supabase from '../../lib/supabase';
import { usePageMeta } from '../../lib/usePageMeta';
import { LangSwitch } from '../customer/HeaderButtons';
import Logo from '../customer/Logo';
import { Sheet } from './ui';

interface NavItem { to: string; fr: string; ar: string; icon: LucideIcon; badge?: boolean }
const NAV: NavItem[] = [
  { to: '/admin/dashboard', fr: 'Accueil', ar: 'الرئيسية', icon: LayoutDashboard },
  { to: '/admin/orders', fr: 'Commandes', ar: 'الطلبات', icon: ShoppingBag, badge: true },
  { to: '/admin/products', fr: 'Produits', ar: 'المنتجات', icon: Package },
  { to: '/admin/inventory', fr: 'Stock', ar: 'المخزون', icon: Boxes },
  { to: '/admin/customers', fr: 'Clients', ar: 'الزبائن', icon: Users },
  { to: '/admin/delivery', fr: 'Livraison', ar: 'التوصيل', icon: Truck },
  { to: '/admin/offers', fr: 'Offres et avis', ar: 'العروض والآراء', icon: BadgePercent },
  { to: '/admin/assistant', fr: 'Réponses intelligentes', ar: 'الرد الذكي', icon: MessagesSquare },
  { to: '/admin/account', fr: 'Sécurité', ar: 'الحماية', icon: ShieldCheck },
];
const TABS = NAV.slice(0, 4);

interface OrderToast { id: number; name: string; total: number }

export default function AdminShell({ children, title }: { children: React.ReactNode; title: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { t, dir, lang } = useLang();
  const [toasts, setToasts] = useState<OrderToast[]>([]);
  const [menu, setMenu] = useState(false);
  const [pending, setPending] = useState(0);
  usePageMeta(title);

  // Temps réel : prévient à chaque nouvelle commande et garde le compteur à jour.
  useEffect(() => {
    const count = () => { SystemAPI.getPending().then(r => setPending(r.pending)).catch(() => {}); };
    count();
    const channel = supabase
      .channel('admin-new-orders-toast')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, payload => {
        const o = payload.new as { id: number; customer_name: string; total: number };
        setToasts(l => [...l.filter(x => x.id !== o.id), { id: o.id, name: o.customer_name, total: Number(o.total || 0) }]);
        setTimeout(() => setToasts(l => l.filter(x => x.id !== o.id)), 8000);
        count();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, count)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const active = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const logout = async () => { await signOut(); navigate('/admin'); };
  const badge = pending > 0 && <span aria-label={t(`${pending} à appeler`, `${pending} في انتظار الاتصال`)} className="min-w-5 h-5 px-1.5 rounded-full bg-rose text-white text-xs font-bold flex items-center justify-center">{pending}</span>;

  const links = (close?: () => void) => (
    <nav aria-label={t('Administration', 'لوحة التحكم')} className="space-y-1">
      {NAV.map(n => (
        <Link key={n.to} to={n.to} onClick={close} aria-current={active(n.to) ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-[14px] px-3.5 h-12 text-[15px] font-semibold transition ${active(n.to) ? 'bg-burgundy text-white' : 'text-ink/75 hover:bg-lavender hover:text-burgundy'}`}>
          <n.icon size={19} aria-hidden /> <span className="flex-1">{t(n.fr, n.ar)}</span> {n.badge && badge}
        </Link>
      ))}
    </nav>
  );
  const extra = (
    <div className="space-y-1">
      <Link to="/" className="flex items-center gap-3 rounded-[14px] px-3.5 h-12 text-[15px] font-semibold text-ink/75 hover:bg-lavender"><Store size={19} aria-hidden /> {t('Voir la boutique', 'زيارة المتجر')}</Link>
      <button type="button" onClick={logout} className="w-full flex items-center gap-3 rounded-[14px] px-3.5 h-12 text-[15px] font-semibold text-rose hover:bg-rose/5"><LogOut size={19} aria-hidden /> {t('Se déconnecter', 'تسجيل الخروج')}</button>
    </div>
  );

  return (
    <div dir={dir} lang={lang} className="store admin min-h-dvh bg-softgray lg:flex">
      <div aria-live="polite" className="fixed top-3 inset-x-0 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none">
        {toasts.map(o => (
          <div key={o.id} className="fade-in pointer-events-auto w-full max-w-md store-main rounded-[18px] shadow-lift ps-4 pe-1.5 py-1.5 flex items-center gap-3">
            <Bell size={19} aria-hidden className="shrink-0" />
            <button type="button" onClick={() => { setToasts(l => l.filter(x => x.id !== o.id)); navigate(`/admin/orders?open=${o.id}`); }} className="flex-1 min-w-0 py-1.5 text-start">
              <span className="block text-[15px] font-semibold">{t('Nouvelle commande', 'طلب جديد')} <bdi>{o.id}</bdi></span>
              <span className="block text-sm opacity-90 truncate"><bdi>{o.name}</bdi> · <bdi>{da(o.total)}</bdi></span>
            </button>
            <button type="button" aria-label={t('Fermer', 'إغلاق')} onClick={() => setToasts(l => l.filter(x => x.id !== o.id))} className="tap w-11 h-11 flex items-center justify-center"><X size={18} /></button>
          </div>
        ))}
      </div>

      <aside className="hidden lg:flex sticky top-0 h-dvh w-64 shrink-0 flex-col bg-white border-e border-bordergray px-4 py-5 overflow-y-auto">
        <div className="flex items-center justify-between px-1.5 mb-7"><Logo className="text-[15px]" /><LangSwitch /></div>
        <div className="flex-1">{links()}</div>
        <div className="border-t border-bordergray pt-3 mt-3">{extra}</div>
      </aside>

      <header className="lg:hidden sticky top-0 z-40 h-15 short:h-12 bg-white/95 backdrop-blur border-b border-bordergray flex items-center justify-between px-4">
        <Link to="/admin/dashboard" className="tap flex items-center h-11"><Logo className="text-[15px]" /></Link>
        <LangSwitch />
      </header>

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 pb-[calc(var(--nav)+2.25rem+env(safe-area-inset-bottom))] lg:pb-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      <nav aria-label={t('Navigation principale', 'القائمة الرئيسية')} className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#F6F2FC] border-t border-bordergray pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-lg short:max-w-2xl mx-auto h-(--nav) px-1 max-[350px]:px-0 grid grid-cols-5">
          {TABS.map(n => (
            <Link key={n.to} to={n.to} aria-current={active(n.to) ? 'page' : undefined} className={`tap flex flex-col items-center justify-center gap-1 short:flex-row short:gap-2 ${active(n.to) ? 'text-burgundy' : 'text-[#5F5A75]'}`}>
              <span className="relative"><n.icon size={22} strokeWidth={active(n.to) ? 2.4 : 2} aria-hidden />{n.badge && <span className="absolute -top-2 start-3.5">{badge}</span>}</span>
              <span className={`text-xs max-[350px]:text-[11px] max-[350px]:tracking-tight ${active(n.to) ? 'font-bold' : 'font-medium'}`}>{t(n.fr, n.ar)}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMenu(true)} className={`tap flex flex-col items-center justify-center gap-1 short:flex-row short:gap-2 ${TABS.some(n => active(n.to)) ? 'text-[#5F5A75]' : 'text-burgundy'}`}>
            <Menu size={22} aria-hidden /><span className="text-xs font-medium">{t('Plus', 'المزيد')}</span>
          </button>
        </div>
      </nav>
      {menu && <Sheet title={t('Menu', 'القائمة')} onClose={() => setMenu(false)}>{links(() => setMenu(false))}<div className="border-t border-bordergray pt-2 mt-2">{extra}</div></Sheet>}
    </div>
  );
}
