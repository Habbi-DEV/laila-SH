import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronLeft, PackageX, Phone, Plus, Truck, type LucideIcon } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import SalesChart from '../../components/admin/SalesChart';
import { Btn, buttonLook, Card, Chips, Notice, PageHead, StatusBadge } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { SystemAPI } from '../../lib/api';
import { adminError, ago, da, num, STATUS, statusName } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import type { Stats } from '../../lib/types';
import { WILAYA_AR } from '../../lib/wilayas';

function Kpi({ label, value, now, before, unit = '', hint }: { label: string; value: ReactNode; now: number | null; before: number | null; unit?: string; hint?: ReactNode }) {
  const { t } = useLang();
  // Un taux se compare en points, une quantité en pourcentage.
  const diff = now === null || before === null ? null : unit ? now - before : before > 0 ? Math.round(((now - before) / before) * 100) : null;
  const Icon = (diff ?? 0) < 0 ? ArrowDown : ArrowUp;
  return (
    <Card>
      <p className="text-sm text-ink/70">{label}</p>
      <p className="mt-1 text-[clamp(17px,5.4vw,24px)] font-bold whitespace-nowrap"><bdi>{value}</bdi></p>
      <p className="mt-1.5 text-[13px] text-ink/70 min-h-5">
        {diff === null ? t('Pas de période à comparer', 'لا توجد فترة للمقارنة')
          : diff === 0 ? t('Comme la période précédente', 'مثل الفترة السابقة')
            : <span className={`inline-flex items-center gap-1 font-semibold ${diff > 0 ? 'text-[#17663A]' : 'text-rose'}`}><Icon size={14} aria-hidden /><bdi>{Math.abs(diff)}{unit ? ` ${t('points', 'نقطة')}` : '%'}</bdi></span>}
      </p>
      {hint && <p className="mt-1 text-[13px] text-ink/70">{hint}</p>}
    </Card>
  );
}

function Todo({ to, icon: Icon, count, text }: { to: string; icon: LucideIcon; count: number; text: string }) {
  if (!count) return null;
  return (
    <Link to={to} className="tap flex items-center gap-3 rounded-[16px] bg-[#FFF3D6] text-[#6B4200] px-4 min-h-14 py-2">
      <Icon size={20} aria-hidden className="shrink-0" />
      <span className="flex-1 text-[15px] font-semibold"><bdi>{count}</bdi> {text}</span>
      <ChevronLeft size={18} aria-hidden className="ltr:rotate-180 shrink-0" />
    </Link>
  );
}

const Thumb = ({ src }: { src: string | null }) => <span className="w-12 h-12 shrink-0 rounded-[12px] overflow-hidden bg-lavender">{src && <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>;

export default function AdminDashboard() {
  const { t, lang } = useLang();
  const [days, setDays] = useState<'7' | '30' | '90'>('7');
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let stale = false;
    SystemAPI.getStats(Number(days)).then(s => { if (!stale) { setStats(s); setErr(null); } }).catch(e => { if (!stale) setErr(e); });
    return () => { stale = true; };
  }, [days, tries]);

  const p = stats?.period, b = stats?.previous;
  const rate = (v: number | null) => (v === null ? '—' : `${v}%`);
  const maxWilaya = stats?.top_wilayas[0]?.orders || 1;
  const none = <p className="py-6 text-center text-[15px] text-ink/70">{t('Rien sur cette période', 'لا شيء في هذه الفترة')}</p>;

  return (
    <AdminShell title={t('Accueil', 'الرئيسية')}>
      <PageHead title={t('Vue d’ensemble', 'نظرة عامة')}>
        <Link to="/admin/orders?new=1" className={buttonLook('soft', true)}><Plus size={17} aria-hidden /> {t('Commande', 'طلب جديد')}</Link>
        <Link to="/admin/products/new" className={buttonLook('main', true)}><Plus size={17} aria-hidden /> {t('Produit', 'منتج جديد')}</Link>
      </PageHead>
      {!!err && <Notice msg={{ ok: false, text: adminError(err) }} />}
      {!stats ? (err ? <Btn onClick={() => setTries(n => n + 1)}>{t('Réessayer', 'إعادة المحاولة')}</Btn> : <Spinner className="py-24" />) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 empty:hidden">
            <Todo to="/admin/orders?status=pending" icon={Phone} count={stats.todo.late_pending} text={t('commande(s) en attente depuis plus de 24 h', 'طلب ينتظر الاتصال منذ أكثر من 24 ساعة')} />
            <Todo to="/admin/orders?status=shipped" icon={Truck} count={stats.todo.stuck_shipped} text={t('colis en route depuis plus de 10 jours', 'طرد في الطريق منذ أكثر من 10 أيام')} />
            <Todo to="/admin/inventory?show=out" icon={PackageX} count={stats.todo.out_of_stock} text={t('produit(s) en ligne sans stock', 'منتج معروض ونفد مخزونه')} />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {(['pending', 'confirmed', 'shipped'] as const).map(s => (
              <Link key={s} to={`/admin/orders?status=${s}`} className="tap bg-white rounded-[20px] border border-bordergray/70 shadow-soft p-3 max-[350px]:p-2 sm:p-4 flex flex-col items-center gap-1.5 text-center">
                <span className="text-3xl font-bold">{stats.open[s]}</span><span className={`w-full rounded-[10px] px-1 py-1 text-[13px] max-[350px]:text-xs leading-snug font-semibold ${STATUS[s].look}`}>{statusName(s)}</span>
              </Link>
            ))}
          </div>

          <div className="pt-2"><Chips label={t('Période', 'الفترة')} value={days} onChange={setDays} options={[{ id: '7', label: t('7 jours', '7 أيام') }, { id: '30', label: t('30 jours', '30 يومًا') }, { id: '90', label: t('90 jours', '90 يومًا') }]} /></div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <Kpi label={t('Ventes, hors livraison', 'المبيعات دون التوصيل')} value={da(p!.sales)} now={p!.sales} before={b!.sales} hint={<>{t('Déjà livré :', 'سُلِّم منها:')} <bdi>{da(p!.collected)}</bdi></>} />
            <Kpi label={t('Commandes', 'عدد الطلبات')} value={num(p!.orders)} now={p!.orders} before={b!.orders} hint={<>{t('Panier moyen :', 'متوسط الطلب:')} <bdi>{da(p!.basket)}</bdi></>} />
            <Kpi label={t('Taux de confirmation', 'نسبة التأكيد')} value={rate(p!.confirm_rate)} now={p!.confirm_rate} before={b!.confirm_rate} unit="pt" hint={t(`${p!.cancelled} annulée(s)`, `ملغى: ${p!.cancelled}`)} />
            <Kpi label={t('Taux de livraison', 'نسبة التسليم')} value={rate(p!.delivery_rate)} now={p!.delivery_rate} before={b!.delivery_rate} unit="pt" hint={t(`${p!.returned} retour(s)`, `مُرجع: ${p!.returned}`)} />
          </div>

          <Card>
            <h2 className="text-lg">{stats.days === 90 ? t('Ventes par semaine', 'المبيعات كل أسبوع') : t('Ventes par jour', 'المبيعات كل يوم')}</h2>
            <p className="text-sm text-ink/70 mb-6">{t('Sans la livraison ni les commandes annulées ou retournées', 'دون التوصيل ودون الطلبات الملغاة أو المُرجعة')}</p>
            <SalesChart series={stats.series} />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h2 className="text-lg mb-3">{t('Meilleures ventes', 'الأكثر مبيعًا')}</h2>
              {!stats.top_products.length ? none : <ul className="space-y-3">{stats.top_products.map(x => (
                <li key={x.name} className="flex items-center gap-3"><Thumb src={x.image} /><span className="flex-1 min-w-0 truncate font-medium"><bdi className="cut">{x.name}</bdi></span><span className="text-end text-sm"><b className="block"><bdi>{da(x.sales)}</bdi></b>{t(`${x.qty} vendu(s)`, `العدد: ${x.qty}`)}</span></li>
              ))}</ul>}
            </Card>
            <Card>
              <h2 className="text-lg mb-3">{t('Wilayas', 'الولايات الأكثر طلبًا')}</h2>
              {!stats.top_wilayas.length ? none : <ul className="space-y-3.5">{stats.top_wilayas.map(w => (
                <li key={w.id}>
                  <div className="flex justify-between text-[15px] mb-1.5"><span className="font-medium">{lang === 'ar' ? WILAYA_AR[w.id] || w.name : w.name}</span><b>{w.orders}</b></div>
                  <div className="h-2 rounded-full bg-lavender"><div className="h-full rounded-full bg-burgundy" style={{ width: `${(w.orders / maxWilaya) * 100}%` }} /></div>
                </li>
              ))}</ul>}
            </Card>
            <Card>
              <div className="flex justify-between items-center mb-2"><h2 className="text-lg">{t('Dernières commandes', 'آخر الطلبات')}</h2><Link to="/admin/orders" className="tap h-11 flex items-center text-sm font-semibold text-burgundy">{t('Tout voir', 'عرض الكل')}</Link></div>
              {!stats.recent_orders.length ? none : <ul className="divide-y divide-bordergray">{stats.recent_orders.map(o => (
                <li key={o.id}><Link to={`/admin/orders?open=${o.id}`} className="flex items-center gap-3 py-3">
                  <span className="flex-1 min-w-0"><span className="block font-medium truncate"><bdi className="cut">{o.customer_name}</bdi></span><span className="block text-sm text-ink/70 truncate"><bdi>{o.city}</bdi> · {ago(o.created_at)}</span></span>
                  <span className="flex flex-col items-end gap-1"><b className="text-[15px]"><bdi>{da(Number(o.total))}</bdi></b><StatusBadge status={o.status} /></span>
                </Link></li>
              ))}</ul>}
            </Card>
            <Card>
              <div className="flex justify-between items-center mb-2"><h2 className="text-lg">{t('Stock faible', 'مخزون قليل')}</h2><Link to="/admin/inventory?show=low" className="tap h-11 flex items-center text-sm font-semibold text-burgundy">{t('Tout voir', 'عرض الكل')}</Link></div>
              {!stats.low_stock.length ? <p className="py-6 text-center text-[15px] text-ink/70">{t('Tous les produits en ligne ont du stock', 'كل المنتجات المعروضة متوفرة')}</p> : <ul className="space-y-3">{stats.low_stock.map(x => (
                <li key={x.id}><Link to={`/admin/inventory?q=${encodeURIComponent(x.name)}`} className="flex items-center gap-3"><Thumb src={x.image} /><span className="flex-1 min-w-0 truncate font-medium"><bdi className="cut">{x.name}</bdi></span><b className={x.stock ? 'text-[#7A4B00]' : 'text-rose'}>{x.stock ? t(`${x.stock} restant(s)`, `بقي ${x.stock}`) : t('Épuisé', 'نفد')}</b></Link></li>
              ))}</ul>}
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
