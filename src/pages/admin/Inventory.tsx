import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Minus, Package, Plus } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import { Btn, Card, Chips, Empty, Notice, PageHead, SearchBox, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { ApiError, ProductsAPI } from '../../lib/api';
import { adminError, dateTime, num } from '../../lib/admin';
import { categoryAr, useLang } from '../../lib/i18n';
import { sizeLabel } from '../../lib/sizes';
import supabase from '../../lib/supabase';
import type { InventoryProduct, SizeStock, StockLog } from '../../lib/types';

type Show = 'all' | 'low' | 'out';
type Variant = InventoryProduct['variants'][number];
interface Edit { size: string; value: number; was: number }
const LOW = 2;
const sum = (sizes: SizeStock[]) => sizes.reduce((s, x) => s + Number(x.stock || 0), 0);
const total = (p: InventoryProduct) => p.variants.reduce((s, v) => s + sum(v.sizes), 0);
const some = (p: InventoryProduct, test: (n: number) => boolean) => p.variants.some(v => v.sizes.some(s => test(Number(s.stock))));

const REASONS: Record<string, [string, string]> = {
  manual: ['Correction', 'تعديل يدوي'], sale: ['Vente', 'بيع'], edit: ['Commande modifiée', 'تعديل طلب'], cancel: ['Commande annulée', 'إلغاء طلب'], return: ['Retour', 'مُرجع'],
};

export default function AdminInventory() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const [products, setProducts] = useState<InventoryProduct[] | null>(null);
  const [logs, setLogs] = useState<StockLog[]>([]);
  const [q, setQ] = useState(params.get('q') || '');
  const [show, setShow] = useState<Show>(['low', 'out'].includes(params.get('show') || '') ? params.get('show') as Show : 'all');
  const [edits, setEdits] = useState<Record<number, Edit[]>>({});
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);

  const refresh = useCallback(() => ProductsAPI.getInventory().then(d => { setProducts(d.products); setLogs(d.logs); }).catch(e => setMsg({ ok: false, text: adminError(e) })), []);
  useEffect(() => { refresh(); }, [refresh]);

  // Temps réel : une vente met les chiffres à jour ; les cases en cours de saisie ne bougent pas.
  useEffect(() => {
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = window.setTimeout(refresh, 400); };
    const channel = supabase.channel('admin-inventory-realtime')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'product_variants' }, later)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stock_logs' }, later)
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(channel); };
  }, [refresh]);

  const change = (v: Variant, s: SizeStock, value: number) => {
    const stock = Number(s.stock);
    const next = Math.min(99999, Math.max(0, Math.floor(value) || 0));
    setEdits(all => {
      const old = (all[v.id] || []).find(e => e.size === s.size);
      const rest = (all[v.id] || []).filter(e => e.size !== s.size);
      const was = old?.was ?? stock;
      return { ...all, [v.id]: next === was ? rest : [...rest, { size: s.size, value: next, was }] };
    });
  };
  const reset = (v: Variant) => setEdits(all => ({ ...all, [v.id]: [] }));

  const save = async (p: InventoryProduct, v: Variant) => {
    setBusy(v.id); setMsg(null);
    const left = [...edits[v.id]];
    try {
      while (left.length) {
        await ProductsAPI.updateStock(v.id, left[0].size, left[0].value, left[0].was);
        left.shift();
      }
      setMsg({ ok: true, text: t(`Stock de « ${p.name} » enregistré.`, `حُفظ مخزون «${p.name}».`) });
    } catch (e) {
      setMsg({ ok: false, text: `${p.name}، ${sizeLabel(left[0].size, t)} : ${adminError(e)}` });
      if (e instanceof ApiError && e.data.code === 'STOCK_CHANGED') left.shift(); // la case reprend la vraie valeur
    }
    setEdits(all => ({ ...all, [v.id]: left }));
    await refresh();
    setBusy(0);
  };

  const tests: Record<Show, (p: InventoryProduct) => boolean> = { all: () => true, low: p => some(p, n => n > 0 && n <= LOW), out: p => some(p, n => n <= 0) };
  const found = (products || []).filter(p => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const list = found.filter(tests[show]);

  return (
    <AdminShell title={t('Stock', 'المخزون')}>
      <PageHead title={t('Stock', 'المخزون')} text={products && t(`${num(products.reduce((s, p) => s + total(p), 0))} pièces en tout`, `المجموع: ${num(products.reduce((s, p) => s + total(p), 0))} قطعة`)} />
      <div className="space-y-3 mb-4">
        <SearchBox value={q} onChange={setQ} label={t('Chercher un produit', 'ابحث عن منتج')} />
        <Chips label={t('Filtrer', 'تصفية')} value={show} onChange={setShow} options={[
          { id: 'all', label: t('Tous', 'الكل'), count: found.length },
          { id: 'low', label: t('Taille presque finie', 'مقاس يوشك أن ينفد'), count: found.filter(tests.low).length },
          { id: 'out', label: t('Taille épuisée', 'مقاس نفد'), count: found.filter(tests.out).length },
        ]} />
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} className="mb-4 sticky top-18 lg:top-4 z-20 shadow-lift" />
      {!products ? !msg && <Spinner className="py-20" /> : !list.length ? <Empty>{t('Aucun produit ici', 'لا يوجد منتج هنا')}</Empty> : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 items-start">
          {list.map(p => (
            <Card key={p.id}>
              <div className="flex items-center gap-3">
                <span className="w-14 h-14 shrink-0 rounded-[14px] overflow-hidden bg-lavender flex items-center justify-center text-burgundy/40">{p.cover_image ? <img src={p.cover_image} alt="" loading="lazy" className="w-full h-full object-cover" /> : <Package size={20} />}</span>
                <div className="flex-1 min-w-0"><h2 className="text-base truncate"><bdi className="cut">{p.name}</bdi></h2><p className="text-sm text-ink/70">{t(p.category_name || '', categoryAr(p.category_name || ''))}{p.status === 'draft' && ` · ${t('Masqué', 'مخفي')}`}</p></div>
                <b className={total(p) ? '' : 'text-rose'}>{total(p) ? t(`${total(p)} pièces`, `${total(p)} قطعة`) : t('Épuisé', 'نفد')}</b>
              </div>
              {p.variants.map(v => {
                const mine = edits[v.id] || [];
                return (
                  <div key={v.id} className="mt-4 pt-4 border-t border-bordergray">
                    <p className="flex items-center gap-2 mb-2.5 text-sm font-semibold"><span className="w-5 h-5 rounded-full ring-1 ring-ink/15" style={{ background: v.color_hex }} /><bdi className="flex-1">{v.color_name}</bdi><span className="font-normal text-ink/70">{sum(v.sizes)}</span></p>
                    <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {v.sizes.map(s => {
                        const edit = mine.find(e => e.size === s.size);
                        const value = edit?.value ?? Number(s.stock);
                        const label = sizeLabel(s.size, t);
                        return (
                          <li key={s.size} className={`rounded-[14px] border p-1.5 ${edit ? 'border-burgundy bg-burgundy/5' : value <= 0 ? 'border-rose/40 bg-rose/5' : value <= LOW ? 'border-[#E5B94E] bg-[#FFF9EA]' : 'border-bordergray'}`}>
                            <p className="text-center text-[13px] font-medium text-ink/75">{label}{edit && <span className="text-burgundy"> · {t('avant', 'كان')} {edit.was}</span>}</p>
                            <div dir="ltr" className="flex items-center">
                              <button type="button" aria-label={t(`Moins, ${label}`, `إنقاص ${label}`)} disabled={value <= 0} onClick={() => change(v, s, value - 1)} className="tap w-10 h-10 shrink-0 flex items-center justify-center rounded-full disabled:opacity-30"><Minus size={16} /></button>
                              <input aria-label={t(`Stock, ${label}`, `المخزون، ${label}`)} inputMode="numeric" value={value} onChange={e => change(v, s, Number(e.target.value.replace(/\D/g, '')))} onFocus={e => e.target.select()} className="w-full min-w-0 h-10 text-center text-lg font-bold bg-transparent rounded-lg" />
                              <button type="button" aria-label={t(`Plus, ${label}`, `زيادة ${label}`)} onClick={() => change(v, s, value + 1)} className="tap w-10 h-10 shrink-0 flex items-center justify-center rounded-full"><Plus size={16} /></button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {mine.length > 0 && <div className="flex gap-2 mt-3"><Btn small tone="main" busy={busy === v.id} disabled={!!busy} onClick={() => save(p, v)} className="flex-1">{t('Enregistrer', 'حفظ')}</Btn><Btn small disabled={!!busy} onClick={() => reset(v)}>{t('Annuler', 'إلغاء')}</Btn></div>}
                  </div>
                );
              })}
            </Card>
          ))}
        </div>
      )}
      {logs.length > 0 && (
        <Card className="mt-6">
          <h2 className="text-lg mb-2">{t('Derniers mouvements', 'آخر حركات المخزون')}</h2>
          <ul className="divide-y divide-bordergray">
            {logs.map(l => (
              <li key={l.id} className="py-3 flex items-center gap-3 text-[15px]">
                <span className="flex-1 min-w-0"><span className="block truncate font-medium"><bdi>{l.product_name}</bdi> · <bdi>{l.color_name}</bdi> · <bdi>{sizeLabel(l.size, t)}</bdi></span><span className="text-sm text-ink/70">{REASONS[l.change_type] ? t(...REASONS[l.change_type]) : l.change_type} · {dateTime(l.created_at)}</span></span>
                <span dir="ltr" className="whitespace-nowrap">{l.old_stock} → <b className={l.new_stock > l.old_stock ? 'text-[#17663A]' : 'text-rose'}>{l.new_stock}</b></span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </AdminShell>
  );
}
