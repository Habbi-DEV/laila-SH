import { useEffect, useState } from 'react';
import { Truck } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import ZrCheck from '../../components/admin/ZrCheck';
import { Btn, Card, Empty, Notice, PageHead, SearchBox, useConfirm, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { OrdersAPI, type CarrierCheck } from '../../lib/api';
import { adminError, da } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import type { Wilaya } from '../../lib/types';
import { WILAYA_AR } from '../../lib/wilayas';

interface Edit { home: string; desk: string }
const now = (w: Wilaya): Edit => ({ home: String(Number(w.home_shipping_price)), desk: String(Number(w.desk_shipping_price)) });

export default function AdminDelivery() {
  const { t } = useLang();
  const [wilayas, setWilayas] = useState<Wilaya[] | null>(null);
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [q, setQ] = useState('');
  const [zr, setZr] = useState<CarrierCheck | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [dialog, ask] = useConfirm();

  useEffect(() => { OrdersAPI.getWilayas(true).then(setWilayas).catch(e => setMsg({ ok: false, text: adminError(e) })); }, []);

  const changed = (wilayas || []).filter(w => edits[w.id] && (edits[w.id].home !== now(w).home || edits[w.id].desk !== now(w).desk));
  const set = (w: Wilaya, patch: Partial<Edit>) => setEdits(all => ({ ...all, [w.id]: { ...now(w), ...all[w.id], ...patch } }));

  const save = async (rows: Wilaya[], values: Record<number, Edit>) => {
    const bad = rows.find(w => ![values[w.id].home, values[w.id].desk].every(v => /^\d{1,5}$/.test(v) && Number(v) <= 10_000));
    if (bad) { setMsg({ ok: false, text: t(`Prix incorrect pour ${bad.name}.`, `سعر غير صحيح في ولاية ${WILAYA_AR[bad.id] || bad.name}.`) }); return; }
    setBusy('save'); setMsg(null);
    let done = 0;
    try {
      for (let i = 0; i < rows.length; i += 6) {
        await Promise.all(rows.slice(i, i + 6).map(async w => {
          const saved = await OrdersAPI.updateWilaya(w.id, Number(values[w.id].home), Number(values[w.id].desk));
          setWilayas(l => l!.map(x => (x.id === saved.id ? saved : x)));
          done++;
        }));
      }
      setMsg({ ok: true, text: t(`Prix enregistrés pour ${done} wilaya(s). Visibles dans la boutique d’ici une minute.`, `حُفظت أسعار ${done} ولاية. تظهر في المتجر خلال دقيقة.`) });
    } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };

  const check = async () => {
    setBusy('zr'); setMsg(null);
    try { setZr(await OrdersAPI.checkCarrier()); } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };

  // Comparaison avec le prix enregistré : là où ZR coûte plus cher, la boutique paie la différence.
  const zrOf = (w: Wilaya) => zr?.prices.find(p => p.id === w.id);
  const losing = (wilayas || []).filter(w => { const z = zrOf(w); return z && ((z.zr_home ?? 0) > Number(w.home_shipping_price) || (z.zr_desk ?? 0) > Number(w.desk_shipping_price)); });
  const different = (wilayas || []).filter(w => { const z = zrOf(w); return z && ((z.zr_home ?? Number(w.home_shipping_price)) !== Number(w.home_shipping_price) || (z.zr_desk ?? Number(w.desk_shipping_price)) !== Number(w.desk_shipping_price)); });
  const applyZr = async () => {
    if (!await ask({
      title: t('Utiliser tous les prix de ZR ?', 'استعمال كل أسعار ZR؟'), action: t('Enregistrer', 'حفظ'),
      text: t(`${different.length} wilaya(s) prennent le prix ZR, tout de suite pour les clientes. Laissez la page ouverte jusqu’au message vert.`, `تأخذ ${different.length} ولاية سعر ZR، ويظهر للزبونات مباشرة. اترك الصفحة مفتوحة حتى تظهر الرسالة الخضراء.`),
    })) return;
    const next = Object.fromEntries(different.map(w => {
      const z = zrOf(w)!;
      return [w.id, { home: z.zr_home !== null ? String(z.zr_home) : now(w).home, desk: z.zr_desk !== null ? String(z.zr_desk) : now(w).desk }];
    }));
    setEdits(all => ({ ...all, ...next }));
    await save(different, next);
  };
  const sync = async () => {
    const { add, rename, remove } = zr!.communes;
    if (!await ask({
      title: t('Utiliser les communes de ZR ?', 'استعمال بلديات ZR؟'), action: t('Appliquer', 'تطبيق'),
      text: t(`${add.length} ajoutée(s), ${rename.length} renommée(s), ${remove.length} retirée(s). La boutique change tout de suite pour les clientes.`, `إضافة: ${add.length}، تغيير الاسم: ${rename.length}، حذف: ${remove.length}. يتغير المتجر للزبونات مباشرة.`),
    })) return;
    setBusy('sync'); setMsg(null);
    try {
      const done = await OrdersAPI.syncCommunes({ add: add.length, rename: rename.length, remove: remove.length });
      setMsg({ ok: true, text: t('Communes enregistrées. Visibles dans la boutique d’ici une heure.', 'حُفظت البلديات. تظهر في المتجر خلال ساعة.') + (done.kept.length ? t(` Gardées car liées à une commande : ${done.kept.join(', ')}.`, ` بقيت لأنها مرتبطة بطلب: ${done.kept.join('، ')}.`) : '') });
      setZr(await OrdersAPI.checkCarrier());
    } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };

  const s = q.trim().toLowerCase();
  const list = (wilayas || []).filter(w => !s || w.name.toLowerCase().includes(s) || (WILAYA_AR[w.id] || '').includes(s) || String(w.id) === s);

  const cell = (w: Wilaya, k: 'home' | 'desk', label: string) => {
    const value = edits[w.id]?.[k] ?? now(w)[k];
    const z = zrOf(w)?.[k === 'home' ? 'zr_home' : 'zr_desk'];
    const more = z != null && z > Number(now(w)[k]);
    return (
      <label className="flex-1 min-w-0">
        <span className="block text-[13px] text-ink/70 mb-1">{label}</span>
        <span dir="ltr" className={`flex items-center rounded-[12px] border bg-white focus-within:border-burgundy ${value !== now(w)[k] ? 'border-burgundy bg-burgundy/5' : 'border-bordergray'}`}>
          <input inputMode="numeric" value={value} onChange={e => set(w, { [k]: e.target.value.replace(/\D/g, '').slice(0, 5) })} className="w-full min-w-0 h-11 ps-3 bg-transparent font-semibold rounded-[12px]" /><span className="pe-3 text-sm text-ink/60">DA</span>
        </span>
        {z != null && <span className={`block mt-1 text-[13px] ${more ? 'font-semibold text-rose' : 'text-ink/70'}`}>ZR: <bdi>{da(z)}</bdi></span>}
      </label>
    );
  };

  return (
    <AdminShell title={t('Livraison', 'التوصيل')}>
      <PageHead title={t('Prix de livraison', 'أسعار التوصيل')} text={t('Ce que paie le client, par wilaya. Les commandes déjà passées ne changent pas.', 'ما يدفعه الزبون حسب الولاية. لا تتغيّر الطلبات السابقة.')}>
        <Btn small icon={Truck} busy={busy === 'zr'} disabled={!!busy} onClick={check}>{t('Comparer avec ZR Express', 'مقارنة مع ZR Express')}</Btn>
      </PageHead>
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {zr && <ZrCheck data={zr} busy={busy === 'sync'} disabled={!!busy} onSync={sync} />}
      {different.length > 0 && (
        <Card className="mb-4 flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-56 text-[15px]">{t(`Dans ${different.length} wilaya(s), votre prix est différent de celui de ZR.`, `عدد الولايات التي يختلف سعرها عن سعر ZR: ${different.length}.`)}
            {losing.length > 0 && <span className="block mt-1">{t(`Dont ${losing.length} où ZR peut coûter plus cher : la différence est pour vous.`, `منها ${losing.length} قد يكلّفك فيها ZR أكثر مما يدفعه الزبون، والفرق عليك.`)}</span>}</p>
          <Btn small tone="soft" disabled={!!busy} busy={busy === 'save'} onClick={applyZr}>{t('Utiliser tous les prix de ZR', 'استعمال كل أسعار ZR')}</Btn>
        </Card>
      )}
      <div className="mb-4"><SearchBox value={q} onChange={setQ} label={t('Chercher une wilaya', 'ابحث عن ولاية')} /></div>
      {!wilayas ? !msg && <Spinner className="py-20" /> : !list.length ? <Empty>{t('Aucune wilaya', 'لا توجد ولاية')}</Empty> : (
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {list.map(w => (
            <li key={w.id} className="bg-white rounded-[18px] border border-bordergray/70 shadow-soft p-3.5">
              <p className="mb-2 font-bold">{w.id} · {t(w.name, WILAYA_AR[w.id] || w.name)}</p>
              <div className="flex gap-2.5">{cell(w, 'home', t('À domicile', 'إلى المنزل'))}{cell(w, 'desk', t('Au bureau', 'من المكتب'))}</div>
            </li>
          ))}
        </ul>
      )}
      {changed.length > 0 && (
        <div className="sticky bottom-[calc(var(--nav)+12px+env(safe-area-inset-bottom))] lg:bottom-4 z-30 mt-4 bg-white rounded-[20px] border border-burgundy/30 shadow-lift p-3 flex flex-wrap items-center justify-end gap-2">
          <span className="flex-1 min-w-32 px-1 text-[15px] font-semibold">{t(`${changed.length} wilaya(s) modifiée(s)`, `ولايات معدّلة: ${changed.length}`)}</span>
          <Btn small disabled={!!busy} onClick={() => setEdits({})}>{t('Annuler', 'إلغاء')}</Btn>
          <Btn small tone="main" busy={busy === 'save'} disabled={!!busy} onClick={() => save(changed, edits)}>{t('Enregistrer', 'حفظ')}</Btn>
        </div>
      )}
      {dialog}
    </AdminShell>
  );
}
