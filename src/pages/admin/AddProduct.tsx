import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ImagePlus, Plus, Star, Trash2, X } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import { Btn, Card, Field, IconBtn, inputLook, Notice, PageHead, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { ProductsAPI, UploadAPI } from '../../lib/api';
import { adminError, da } from '../../lib/admin';
import { effectivePrice } from '../../lib/cart';
import { compressImage } from '../../lib/compressImage';
import { categoryAr, useLang } from '../../lib/i18n';
import { sizeLabel } from '../../lib/sizes';
import { BAG_SIZES, SHOE_SIZES, type Category, type ProductVariant } from '../../lib/types';

// `was` : stock affiché à l'ouverture. Le serveur n'applique que la différence, pour ne pas
// recréer les paires vendues pendant que la page était ouverte.
interface SizeState { size: string; stock: number; was?: number }
interface VState { key: number; loaded?: SizeState[]; id?: number; color_name: string; color_hex: string; is_default: boolean; images: string[]; sizes: SizeState[] }

let nextKey = 1;
const blank = (sizes: string[], first: boolean): VState => ({ key: nextKey++, color_name: '', color_hex: '#8B1E3F', is_default: first, images: [], sizes: sizes.map(size => ({ size, stock: 0 })) });
const sizesOf = (c?: Pick<Category, 'slug' | 'name'>) => (c && (c.slug === 'sacs' || /sac/i.test(c.name || c.slug || '')) ? BAG_SIZES : SHOE_SIZES);
const total = (v: VState) => v.sizes.reduce((s, x) => s + x.stock, 0);

export default function AdminAddProduct() {
  const { id } = useParams();
  const [params] = useSearchParams();
  return <Editor key={id || `new-${params.get('from') || ''}`} id={Number(id) || 0} from={Number(params.get('from')) || 0} />;
}

function Editor({ id, from }: { id: number; from: number }) {
  const { t } = useLang();
  const navigate = useNavigate();
  const createdId = useRef(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [variants, setVariants] = useState<VState[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    let stale = false;
    Promise.all([ProductsAPI.getCategories(), id || from ? ProductsAPI.getProductById(id || from) : null]).then(([cats, d]) => {
      if (stale) return;
      setCategories(cats);
      if (d) {
        const p = d.product;
        // Copie : mêmes infos et photos, sans stock ni couleur liée à l'original, et masquée.
        setName(id ? p.name : t(`${p.name} (copie)`, `${p.name} (نسخة)`));
        setDescription(p.description || '');
        setCategoryId(p.category_id);
        setPrice(String(Number(p.price)));
        setDiscount(Number(p.discount) ? String(Number(p.discount)) : '');
        setActive(id ? p.status === 'active' : false);
        setFeatured(id ? !!p.featured : false);
        const list: VState[] = d.variants.map((v: ProductVariant) => ({
          key: nextKey++, id: id ? v.id : undefined, color_name: v.color_name, color_hex: v.color_hex, is_default: v.is_default, images: v.images || [],
          sizes: (v.sizes || []).map(s => (id ? { size: s.size, stock: Number(s.stock), was: Number(s.stock) } : { size: s.size, stock: 0 })),
        }));
        setVariants(list.length ? list : [blank(sizesOf(cats.find(c => c.id === p.category_id)), true)]);
      } else {
        setCategoryId(cats[0]?.id || 0);
        setVariants([blank(sizesOf(cats[0]), true)]);
      }
      setState('ready');
    }).catch(e => { if (!stale) { setMsg({ ok: false, text: adminError(e) }); setState('failed'); } });
    return () => { stale = true; };
    // `t` ne sert qu'au nom proposé pour la copie : changer de langue ne doit pas recharger la fiche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, from]);

  const patch = (key: number, p: Partial<VState>) => setVariants(l => l.map(v => (v.key === key ? { ...v, ...p } : v)));
  const setStock = (key: number, size: string, stock: number) => setVariants(l => l.map(v => (v.key === key ? { ...v, sizes: v.sizes.map(s => (s.size === size ? { ...s, stock } : s)) } : v)));

  const changeCategory = (cid: number) => {
    setCategoryId(cid);
    const wanted = sizesOf(categories.find(c => c.id === cid));
    if (wanted === sizesOf(categories.find(c => c.id === categoryId))) return;
    // Revenir à la catégorie de départ rend les tailles et le stock d'origine.
    setVariants(l => l.map(v => ({ ...v, loaded: undefined, sizes: v.loaded || wanted.map(size => ({ size, stock: 0 })), ...(!v.loaded && { loaded: v.sizes }) })));
  };

  const removeVariant = (key: number) => setVariants(l => {
    const rest = l.filter(v => v.key !== key);
    return rest.some(v => v.is_default) ? rest : rest.map((v, i) => ({ ...v, is_default: i === 0 }));
  });

  const upload = async (key: number, files: File[]) => {
    setMsg(null); setUploading(files.length);
    for (const file of files) { // l'une après l'autre, dans l'ordre choisi
      try {
        const { base64, type } = await compressImage(file);
        const { url } = await UploadAPI.uploadImage(file.name, base64, type);
        setVariants(l => l.map(v => (v.key === key ? { ...v, images: [...v.images, url] } : v)));
      } catch (e) { setMsg({ ok: false, text: `${file.name} : ${adminError(e)}` }); }
      setUploading(n => n - 1);
    }
  };

  const problem = () => {
    if (!name.trim()) return t('Écrivez le nom du produit.', 'اكتب اسم المنتج.');
    if (!(Number(price) > 0)) return t('Écrivez le prix.', 'اكتب السعر.');
    if (Number(discount) < 0 || Number(discount) >= 100) return t('La remise doit être comprise entre 0 et 99 %.', 'يجب أن يكون التخفيض بين 0 و99%.');
    if (!variants.length) return t('Ajoutez au moins une couleur.', 'أضف لونًا واحدًا على الأقل.');
    if (variants.some(v => !v.color_name.trim())) return t('Chaque couleur doit avoir un nom.', 'اكتب اسم كل لون.');
    const bare = variants.find(v => !v.images.length);
    return bare ? t(`Ajoutez une photo pour la couleur « ${bare.color_name} ».`, `أضف صورة للون «${bare.color_name}».`) : '';
  };

  // Après une coupure, une partie des couleurs a pu être enregistrée : sans cette remise à
  // niveau, réessayer appliquerait deux fois la différence de stock ou créerait un doublon.
  const resync = async (pid: number) => {
    const saved = await ProductsAPI.getVariants(pid);
    setVariants(l => l.map(v => {
      const s = saved.find(x => x.id === v.id) || (!v.id && saved.find(x => x.color_name === v.color_name.trim() && !l.some(o => o.id === x.id))) || null;
      return s ? { ...v, id: s.id, sizes: v.sizes.map(z => (Number(s.sizes.find(x => x.size === z.size)?.stock) === z.stock ? { ...z, was: z.stock } : z)) } : v;
    }));
  };

  const save = async () => {
    const bad = problem();
    if (bad) { setMsg({ ok: false, text: bad }); return; }
    setMsg(null); setSaving(true);
    let pid = id || createdId.current;
    let colors = false;
    try {
      const payload = { name, description, category_id: categoryId, price: Number(price), discount: Number(discount) || 0, status: active ? 'active' as const : 'draft' as const, featured };
      // Si l'étape des couleurs échoue, réessayer ne doit pas créer un second produit.
      if (pid) await ProductsAPI.updateProduct({ id: pid, ...payload });
      else pid = createdId.current = (await ProductsAPI.createProduct(payload)).id;
      colors = true;
      await ProductsAPI.updateVariants(pid, variants.map(v => ({
        id: v.id, product_id: pid, color_name: v.color_name, color_hex: v.color_hex, is_default: v.is_default,
        color_type: v.is_default ? 'primary' as const : 'other' as const, images: v.images, sizes: v.sizes,
      })));
      navigate('/admin/products');
    } catch (e) {
      if (colors) await resync(pid).catch(() => {});
      setMsg({ ok: false, text: adminError(e) });
      setSaving(false);
    }
  };

  const title = id ? t('Modifier le produit', 'تعديل المنتج') : t('Nouveau produit', 'منتج جديد');
  const toggle = (on: boolean, set: (v: boolean) => void, label: string, hint: string) => (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="w-full flex items-center gap-3 text-start min-h-12">
      <span className="flex-1"><span className="block font-semibold">{label}</span><span className="block text-sm text-ink/70">{hint}</span></span>
      <span className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors ${on ? 'bg-burgundy' : 'bg-ink/25'}`}><span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on ? 'ltr:translate-x-5 rtl:-translate-x-5' : ''}`} /></span>
    </button>
  );

  return (
    <AdminShell title={title}>
      <PageHead title={title}>
        <Btn small onClick={() => navigate('/admin/products')}>{t('Fermer', 'إغلاق')}</Btn>
      </PageHead>
      {state !== 'ready' ? (state === 'loading' ? <Spinner className="py-24" /> : <Notice msg={msg} />) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
            <div className="space-y-4 min-w-0">
              <Card className="space-y-4">
                <Field label={t('Nom', 'الاسم')}><input value={name} maxLength={150} onChange={e => setName(e.target.value)} className={inputLook} /></Field>
                <Field label={t('Description', 'الوصف')} hint={t('Matière, hauteur du talon, conseil de taille : ce que la cliente demande avant d’acheter. Pour les deux langues : le texte arabe, une ligne vide, puis le texte français.', 'الخامة وارتفاع الكعب ونصيحة المقاس: ما تسأل عنه الزبونة قبل الشراء. للغتين: النص العربي، ثم سطر فارغ، ثم النص الفرنسي.')}>
                  <textarea rows={4} maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} className={`${inputLook} h-auto! py-3`} />
                </Field>
              </Card>
              {variants.map((v, n) => (
                <Card key={v.key}>
                  <div className="flex items-center justify-between mb-3"><h2 className="text-lg">{t(`Couleur ${n + 1}`, `اللون ${n + 1}`)}</h2>{variants.length > 1 && <IconBtn label={t('Retirer cette couleur', 'حذف هذا اللون')} icon={Trash2} onClick={() => removeVariant(v.key)} />}</div>
                  <div className="flex gap-3 items-center">
                    <label className="relative w-12 h-12 shrink-0 rounded-full ring-1 ring-ink/20 cursor-pointer focus-within:ring-2 focus-within:ring-burgundy" style={{ background: v.color_hex }}><input type="color" aria-label={t('Choisir la couleur', 'اختيار اللون')} value={v.color_hex} onChange={e => patch(v.key, { color_hex: e.target.value })} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" /></label>
                    <input aria-label={t('Nom de la couleur', 'اسم اللون')} placeholder={t('Nom : Noir, Beige…', 'الاسم: أسود، بيج…')} maxLength={60} value={v.color_name} onChange={e => patch(v.key, { color_name: e.target.value })} className={inputLook} />
                  </div>
                  {variants.length > 1 && <label className="mt-3 flex items-center gap-2.5 min-h-11 text-[15px]"><input type="radio" name="default" checked={v.is_default} onChange={() => setVariants(l => l.map(x => ({ ...x, is_default: x.key === v.key })))} className="w-5 h-5 accent-burgundy" /> {t('Afficher cette couleur en premier', 'عرض هذا اللون أولًا')}</label>}

                  <h3 className="text-[15px] mt-4 mb-2">{t('Photos', 'الصور')}</h3>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {v.images.map((src, i) => (
                      <div key={src + i} className="relative aspect-square rounded-[14px] overflow-hidden bg-lavender">
                        <img src={src} alt="" className="w-full h-full object-cover" />
                        <button type="button" aria-label={t('Retirer la photo', 'حذف الصورة')} onClick={() => patch(v.key, { images: v.images.filter((_, k) => k !== i) })} className="tap absolute top-1 end-1 w-9 h-9 rounded-full bg-ink/65 text-white flex items-center justify-center"><X size={16} /></button>
                        {i === 0 ? <span className="absolute bottom-0 inset-x-0 bg-burgundy text-white text-xs font-semibold text-center py-1">{t('Principale', 'الرئيسية')}</span>
                          : <button type="button" aria-label={t('Mettre en premier', 'جعلها الرئيسية')} onClick={() => patch(v.key, { images: [src, ...v.images.filter((_, k) => k !== i)] })} className="tap absolute bottom-1 start-1 w-9 h-9 rounded-full bg-white text-burgundy flex items-center justify-center"><Star size={16} /></button>}
                      </div>
                    ))}
                    <label className="tap aspect-square rounded-[14px] border-2 border-dashed border-burgundy/35 text-burgundy flex flex-col items-center justify-center gap-1 text-sm font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-burgundy">
                      <ImagePlus size={22} aria-hidden />{t('Ajouter', 'إضافة')}
                      <input type="file" accept="image/*" multiple disabled={uploading > 0} className="sr-only" onChange={e => { const files = [...(e.target.files || [])]; e.target.value = ''; upload(v.key, files); }} />
                    </label>
                  </div>

                  <div className="flex justify-between mt-5 mb-2 text-[15px]"><h3>{t('Stock par taille', 'المخزون حسب المقاس')}</h3><span className="text-ink/70">{t(`${total(v)} pièces`, `${total(v)} قطعة`)}</span></div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {v.sizes.map(s => <label key={s.size} className="block text-center"><span className="block text-[13px] text-ink/70 mb-1">{sizeLabel(s.size, t)}</span><input inputMode="numeric" value={s.stock} onFocus={e => e.target.select()} onChange={e => setStock(v.key, s.size, Number(e.target.value.replace(/\D/g, '').slice(0, 5)))} className={`${inputLook} px-1! text-center font-bold`} /></label>)}
                  </div>
                </Card>
              ))}
              <Btn tone="soft" icon={Plus} onClick={() => setVariants(l => [...l, blank(sizesOf(categories.find(c => c.id === categoryId)), !l.length)])} className="w-full">{t('Ajouter une couleur', 'إضافة لون')}</Btn>
            </div>

            <div className="space-y-4 lg:sticky lg:top-8">
              <Card className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Prix (DA)', 'السعر (دج)')}><input dir="ltr" inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.]/g, ''))} className={inputLook} /></Field>
                  <Field label={t('Remise (%)', 'التخفيض (%)')}><input dir="ltr" inputMode="numeric" value={discount} onChange={e => setDiscount(e.target.value.replace(/\D/g, '').slice(0, 2))} className={inputLook} /></Field>
                </div>
                {Number(price) > 0 && <p className="text-[15px]">{t('La cliente paie', 'تدفع الزبونة')} <b className="text-burgundy"><bdi>{da(effectivePrice(Number(price), Number(discount) || 0))}</bdi></b></p>}
                <Field label={t('Catégorie', 'الصنف')}><select value={categoryId} onChange={e => changeCategory(Number(e.target.value))} className={inputLook}>{categories.map(c => <option key={c.id} value={c.id}>{t(c.name, categoryAr(c.name))}</option>)}</select></Field>
              </Card>
              <Card className="space-y-3">
                {toggle(active, setActive, t('En ligne', 'معروض في المتجر'), t('Visible par les clientes', 'تراه الزبونات'))}
                {toggle(featured, setFeatured, t('Produit vedette', 'منتج مميز'), t('Mis en avant dans la boutique', 'يظهر في مكان بارز'))}
              </Card>
            </div>
          </div>
          <div className="sticky bottom-[calc(var(--nav)+12px+env(safe-area-inset-bottom))] lg:bottom-4 z-30 mt-4 bg-white rounded-[22px] border border-burgundy/25 shadow-lift p-3 space-y-2.5">
            <Notice msg={msg} onClose={() => setMsg(null)} className="" />
            <Btn tone="main" busy={saving} disabled={uploading > 0} onClick={save} className="w-full">{uploading ? t(`Envoi des photos (${uploading})…`, `جارٍ رفع الصور (${uploading})…`) : t('Enregistrer le produit', 'حفظ المنتج')}</Btn>
          </div>
        </>
      )}
    </AdminShell>
  );
}
