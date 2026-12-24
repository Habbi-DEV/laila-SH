import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, ExternalLink, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import PhotoCleanup from '../../components/admin/PhotoCleanup';
import PhotoOptimizer from '../../components/admin/PhotoOptimizer';
import { buttonLook, Chips, Empty, IconBtn, Notice, PageHead, SearchBox, useConfirm, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { ProductsAPI } from '../../lib/api';
import { adminError, da } from '../../lib/admin';
import { effectivePrice } from '../../lib/cart';
import { categoryAr, useLang } from '../../lib/i18n';
import type { Product } from '../../lib/types';

type Show = 'all' | 'active' | 'draft' | 'out' | 'promo';
const tests: Record<Show, (p: Product) => boolean> = {
  all: () => true, active: p => p.status === 'active', draft: p => p.status === 'draft', out: p => !p.in_stock, promo: p => Number(p.discount) > 0,
};

export default function AdminProducts() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [dialog, ask] = useConfirm();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);

  const refresh = useCallback(() => ProductsAPI.getProducts().then(setProducts).catch(e => setMsg({ ok: false, text: adminError(e) })), []);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (id: number, action: () => Promise<unknown>, done: string) => {
    setBusy(id); setMsg(null);
    try { await action(); await refresh(); setMsg({ ok: true, text: done }); } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy(0);
  };

  // On relit la fiche complète : la liste peut dater, et rien ne doit être écrasé.
  const setStatus = (p: Product, status: Product['status']) => run(p.id, async () => {
    const { product } = await ProductsAPI.getProductById(p.id);
    await ProductsAPI.updateProduct({ ...product, status });
  }, status === 'active' ? t(`« ${p.name} » est en ligne.`, `«${p.name}» معروض الآن في المتجر.`) : t(`« ${p.name} » n’est plus visible dans la boutique.`, `أُخفي «${p.name}» من المتجر.`));

  const remove = async (p: Product) => {
    const ok = await ask({
      title: t('Supprimer ce produit ?', 'حذف هذا المنتج؟'), action: t('Supprimer', 'حذف نهائي'), danger: true,
      text: <>
        <p><b><bdi>{p.name}</bdi></b></p>
        <p className="mt-2">{t('Le produit, ses couleurs et son stock seront supprimés définitivement. Les anciennes commandes restent.', 'سيُحذف المنتج وألوانه ومخزونه نهائيًا. تبقى الطلبات القديمة كما هي.')}</p>
        {p.status === 'active' && <p className="mt-2">{t('Pour le retirer seulement de la boutique, désactivez plutôt « En ligne ».', 'إن أردت إخفاءه فقط، أوقف زر «معروض» بدل الحذف.')}</p>}
      </>,
    });
    if (ok) await run(p.id, () => ProductsAPI.deleteProduct(p.id), t('Produit supprimé.', 'حُذف المنتج.'));
  };

  const found = (products || []).filter(p => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const list = found.filter(tests[show]);
  const names: Record<Show, string> = { all: t('Tous', 'الكل'), active: t('En ligne', 'معروض'), draft: t('Brouillons', 'مخفي'), out: t('Épuisés', 'نفد'), promo: t('En promotion', 'عليه تخفيض') };

  return (
    <AdminShell title={t('Produits', 'المنتجات')}>
      <PageHead title={t('Produits', 'المنتجات')}>
        <Link to="/admin/products/new" className={buttonLook('main', true)}><Plus size={17} aria-hidden /> {t('Ajouter un produit', 'إضافة منتج')}</Link>
      </PageHead>
      <PhotoOptimizer onDone={refresh} />
      <PhotoCleanup />
      <div className="space-y-3 mb-4">
        <SearchBox value={q} onChange={setQ} label={t('Chercher un produit', 'ابحث عن منتج')} />
        <Chips label={t('Filtrer', 'تصفية')} value={show} onChange={setShow} options={(Object.keys(tests) as Show[]).map(id => ({ id, label: names[id], count: found.filter(tests[id]).length }))} />
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {!products ? !msg && <Spinner className="py-20" /> : !list.length ? <Empty>{t('Aucun produit ici', 'لا يوجد منتج هنا')}</Empty> : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {list.map(p => (
            <li key={p.id} className="bg-white rounded-[20px] border border-bordergray/70 shadow-soft p-3">
              <div className="flex gap-3">
                <Link to={`/admin/products/${p.id}/edit`} className="w-20 h-20 shrink-0 rounded-[16px] overflow-hidden bg-lavender flex items-center justify-center text-burgundy/40">
                  {p.cover_image ? <img src={p.cover_image} alt="" loading="lazy" className="w-full h-full object-cover" /> : <Package size={24} />}
                </Link>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate"><bdi className="cut">{p.name}</bdi></p>
                  <p className="text-sm text-ink/70 truncate">{t(p.category_name || '', categoryAr(p.category_name))}</p>
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[15px]">
                    <b className="text-burgundy"><bdi>{da(effectivePrice(Number(p.price), Number(p.discount || 0)))}</bdi></b>
                    {Number(p.discount) > 0 && <><s className="text-sm text-ink/60"><bdi>{da(Number(p.price))}</bdi></s><bdi className="text-sm font-semibold text-rose">-{p.discount}%</bdi></>}
                    {!p.in_stock && <span className="text-sm font-semibold text-rose">{t('Épuisé', 'نفد')}</span>}
                  </p>
                </div>
              </div>
              <div className="mt-2 pt-2 border-t border-bordergray flex items-center max-[350px]:[&>[title]]:w-9">
                <button type="button" role="switch" aria-checked={p.status === 'active'} disabled={busy === p.id} onClick={() => setStatus(p, p.status === 'active' ? 'draft' : 'active')}
                  className="tap h-11 flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap disabled:opacity-50 me-auto">
                  <span className={`w-11 h-6.5 shrink-0 rounded-full p-[3px] transition-colors ${p.status === 'active' ? 'bg-burgundy' : 'bg-ink/25'}`}><span className={`block w-5 h-5 rounded-full bg-white transition-transform ${p.status === 'active' ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]' : ''}`} /></span>
                  {p.status === 'active' ? t('En ligne', 'معروض') : t('Masqué', 'مخفي')}
                </button>
                {p.status === 'active' && <IconBtn label={t('Voir dans la boutique', 'عرض في المتجر')} icon={ExternalLink} onClick={() => window.open(`/product/${p.id}`, '_blank', 'noopener')} />}
                <IconBtn label={t('Dupliquer', 'نسخ المنتج')} icon={Copy} onClick={() => navigate(`/admin/products/new?from=${p.id}`)} />
                <IconBtn label={t('Modifier', 'تعديل')} icon={Pencil} onClick={() => navigate(`/admin/products/${p.id}/edit`)} />
                <IconBtn label={t('Supprimer', 'حذف')} icon={Trash2} disabled={busy === p.id} onClick={() => remove(p)} className="hover:text-rose hover:bg-rose/5" />
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </AdminShell>
  );
}
