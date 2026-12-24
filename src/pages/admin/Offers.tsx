import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import { Btn, Card, Field, IconBtn, inputLook, Notice, PageHead, useConfirm, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import Stars from '../../components/customer/Stars';
import { ShopAPI } from '../../lib/api';
import { adminError, day } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import type { AdminReview, ManagedSettings } from '../../lib/types';

export default function AdminOffers() {
  const { t } = useLang();
  const [dialog, ask] = useConfirm();
  const [saved, setSaved] = useState<ManagedSettings | null>(null);
  const [form, setForm] = useState<ManagedSettings | null>(null);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(() => ShopAPI.manage().then(d => { setSaved(d.settings); setForm(d.settings); setReviews(d.reviews); }), []);
  useEffect(() => { load().catch(e => setMsg({ ok: false, text: adminError(e) })); }, [load]);

  const set = (patch: Partial<ManagedSettings>) => setForm(f => f && { ...f, ...patch });
  const setPromo = (i: number, patch: Partial<ManagedSettings['promos'][number]>) => set({ promos: form!.promos.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const changed = !!form && JSON.stringify(form) !== JSON.stringify(saved);

  const save = async () => {
    setBusy('save'); setMsg(null);
    try {
      const data = await ShopAPI.saveSettings(form!);
      setSaved(data); setForm(data);
      setMsg({ ok: true, text: t('Enregistré. Visible dans la boutique au prochain chargement.', 'تم الحفظ. يظهر في المتجر بعد ثوانٍ، عند فتح الصفحة من جديد.') });
    } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy(''); window.scrollTo(0, 0);
  };

  const show = async (r: AdminReview) => {
    setBusy(`r${r.id}`); setMsg(null);
    try { await ShopAPI.showReview(r.id, !r.approved); setReviews(l => l.map(x => (x.id === r.id ? { ...x, approved: !r.approved } : x))); }
    catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };
  const remove = async (r: AdminReview) => {
    if (!await ask({ title: t('Supprimer cet avis ?', 'حذف هذا الرأي؟'), text: t('Il sera supprimé pour toujours.', 'سيُحذف نهائيًا.'), action: t('Supprimer', 'حذف'), danger: true })) return;
    setBusy(`r${r.id}`); setMsg(null);
    try { await ShopAPI.deleteReview(r.id); setReviews(l => l.filter(x => x.id !== r.id)); } catch (e) { setMsg({ ok: false, text: adminError(e) }); }
    setBusy('');
  };

  const waiting = reviews.filter(r => !r.approved).length;
  return (
    <AdminShell title={t('Offres et avis', 'العروض والآراء')}>
      <PageHead title={t('Offres et avis', 'العروض والآراء')} />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {!form ? !msg && <Spinner className="py-20" /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
          <div className="space-y-4 min-w-0">
            <Card>
              <h2 className="text-lg mb-3">{t('Livraison offerte', 'التوصيل المجاني')}</h2>
              <Field label={t('À partir de (DA)', 'ابتداءً من (DA)')} hint={t('Vide : pas de livraison offerte. Sinon, c’est vous qui payez ZR Express.', 'اتركه فارغًا لإيقافه. عند تفعيله، أنت من يدفع لشركة ZR Express.')}>
                <input dir="ltr" inputMode="numeric" value={form.free_from || ''} onChange={e => set({ free_from: Number(e.target.value.replace(/\D/g, '').slice(0, 6)) })} className={inputLook} />
              </Field>
            </Card>
            <Card>
              <h2 className="text-lg">{t('Codes promo', 'أكواد التخفيض')}</h2>
              <p className="text-[15px] text-ink/75 mt-1 mb-3">{t('Le rabais s’ajoute à la remise déjà affichée sur le produit. Un code peut servir plusieurs fois.', 'يُضاف التخفيض إلى التخفيض المعروض على المنتج. يمكن استعمال الكود أكثر من مرة.')}</p>
              <button type="button" role="switch" aria-checked={form.promo_on} onClick={() => set({ promo_on: !form.promo_on })} className="mb-3 w-full flex items-center gap-3 text-start min-h-12">
                <span className="flex-1 min-w-0"><b className="block text-[15px]">{t('Case « code promo » dans la commande', 'خانة كود التخفيض في صفحة الطلب')}</b>
                  <span className="block text-[13px] text-ink/70">{!form.promo_on ? t('Masquée. Vos codes sont gardés mais ne marchent plus.', 'مخفية. أكوادك محفوظة لكنها لا تعمل.') : t('Visible dès qu’un code est valable.', 'تظهر عند وجود كود صالح.')}</span></span>
                <span aria-hidden className={`shrink-0 w-12 h-7 rounded-full p-1 flex transition-colors ${form.promo_on ? 'bg-burgundy justify-end' : 'bg-ink/30'}`}><span className="w-5 h-5 rounded-full bg-white" /></span>
              </button>
              <ul className="space-y-3">
                {form.promos.map((p, i) => (
                  <li key={i} className="rounded-[16px] bg-softgray p-3">
                    <div className="flex items-end gap-2">
                      <Field label={t('Code', 'الكود')} className="flex-1 min-w-0"><input dir="ltr" value={p.code} maxLength={20} placeholder="LAILA10" autoCapitalize="characters" onChange={e => setPromo(i, { code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} className={inputLook} /></Field>
                      <Field label="%" className="w-20"><input dir="ltr" inputMode="numeric" value={p.percent || ''} onChange={e => setPromo(i, { percent: Number(e.target.value.replace(/\D/g, '').slice(0, 2)) })} className={inputLook} /></Field>
                    </div>
                    <div className="mt-2 flex items-end gap-2">
                      <Field label={t('Dernier jour (facultatif)', 'آخر يوم (اختياري)')} className="flex-1 min-w-0"><input type="date" value={p.until} onChange={e => setPromo(i, { until: e.target.value })} className={`${inputLook} min-w-0 appearance-none`} /></Field>
                      <IconBtn label={t('Retirer ce code', 'حذف هذا الكود')} icon={Trash2} onClick={() => set({ promos: form.promos.filter((_, k) => k !== i) })} />
                    </div>
                  </li>
                ))}
              </ul>
              {form.promos.length < 20 && <Btn icon={Plus} onClick={() => set({ promos: [...form.promos, { code: '', percent: 10, until: '' }] })} className="mt-3 w-full">{t('Ajouter un code', 'إضافة كود')}</Btn>}
            </Card>
            <Card className="space-y-4">
              <div><h2 className="text-lg">{t('Suivi des publicités', 'تتبّع الإعلانات')}</h2>
                <p className="text-[15px] text-ink/75 mt-1">{t('Pour savoir quelle publicité apporte des commandes. La boutique n’envoie ni nom, ni téléphone, ni adresse. Laissez « Correspondance avancée automatique » désactivée dans vos comptes Facebook et TikTok.', 'لتعرف أي إعلان يجلب الطلبات. لا يرسل المتجر الاسم ولا الهاتف ولا العنوان. أبقِ خيار «المطابقة المتقدمة التلقائية» مغلقًا في حسابك على فيسبوك وتيك توك.')}</p></div>
              <Field label={t('Numéro du Pixel Facebook', 'رقم Pixel فيسبوك')}><input dir="ltr" inputMode="numeric" value={form.meta_pixel} maxLength={20} onChange={e => set({ meta_pixel: e.target.value.replace(/\D/g, '') })} className={inputLook} /></Field>
              <Field label={t('Numéro du Pixel TikTok', 'رقم Pixel تيك توك')}><input dir="ltr" value={form.tiktok_pixel} maxLength={30} onChange={e => set({ tiktok_pixel: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} className={inputLook} /></Field>
            </Card>
          </div>
          <Card>
            <h2 className="text-lg">{t('Avis des clientes', 'آراء الزبونات')}{waiting > 0 && <span className="ms-2 text-[15px] text-rose">{t(`${waiting} à vérifier`, `${waiting} للمراجعة`)}</span>}</h2>
            <p className="text-[15px] text-ink/75 mt-1 mb-2">{t('Une cliente peut écrire après la livraison, dans « Mes commandes ». Rien ne paraît sans votre accord.', 'تكتب الزبونة رأيها بعد التسليم من صفحة «طلباتي». لا يظهر شيء قبل موافقتك.')}</p>
            {!reviews.length ? <p className="py-6 text-center text-ink/70">{t('Aucun avis pour le moment', 'لا توجد آراء بعد')}</p> : (
              <ul className="divide-y divide-bordergray">{reviews.map(r => (
                <li key={r.id} className="py-3.5">
                  <div className="flex items-center justify-between gap-3"><bdi className="min-w-0 font-bold break-words">{r.name || t('Cliente', 'زبونة')}</bdi><Stars value={r.rating} /></div>
                  <p className="text-[13px] text-ink/70 break-words"><bdi>{r.product_name}</bdi> · {t(`commande ${r.order_id}`, `طلب ${r.order_id}`)} · {day(r.created_at)}</p>
                  {r.text && <p dir="auto" className="mt-1.5 text-[15px] whitespace-pre-line break-words">{r.text}</p>}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Btn small tone={r.approved ? 'line' : 'main'} icon={r.approved ? EyeOff : Eye} busy={busy === `r${r.id}`} disabled={!!busy} onClick={() => show(r)}>{r.approved ? t('Masquer', 'إخفاء') : t('Publier', 'نشر')}</Btn>
                    <Btn small tone="danger" icon={Trash2} disabled={!!busy} onClick={() => remove(r)}>{t('Supprimer', 'حذف')}</Btn>
                  </div>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      )}
      {changed && (
        <div className="sticky bottom-[calc(var(--nav)+12px+env(safe-area-inset-bottom))] lg:bottom-4 z-30 mt-4 bg-white rounded-[20px] border border-burgundy/30 shadow-lift p-3 flex flex-wrap items-center justify-end gap-2">
          <Btn small disabled={!!busy} onClick={() => setForm(saved)}>{t('Annuler', 'إلغاء')}</Btn>
          <Btn small tone="main" busy={busy === 'save'} disabled={!!busy} onClick={save}>{t('Enregistrer', 'حفظ')}</Btn>
        </div>
      )}
      {dialog}
    </AdminShell>
  );
}
