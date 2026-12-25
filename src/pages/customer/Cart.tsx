import { OrdersAPI } from '../../lib/api';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import Img from '../../components/customer/Img';
import Page, { Empty } from '../../components/customer/Page';
import { CartIcon } from '../../components/customer/ProductIcons';
import QtyPill from '../../components/customer/QtyPill';
import { usePageMeta } from '../../lib/usePageMeta';
import { useLang } from '../../lib/i18n';
import { getCart, updateQty, removeItem, roomFor, MAX_PIECES, MAX_QTY } from '../../lib/cart';
import { sizeLabel } from '../../lib/sizes';
import type { CartItem } from '../../lib/types';

export default function Cart() {
  const { t, lang, dir } = useLang();
  const [items, setItems] = useState<CartItem[]>(getCart);
  usePageMeta(t('Panier', 'سلة المشتريات'));
  const navigate = useNavigate();

  useEffect(() => {
    OrdersAPI.getWilayas().catch(() => {}); // prêtes pour l'étape suivante
    const h = () => setItems(getCart());
    window.addEventListener('cart-changed', h);
    return () => window.removeEventListener('cart-changed', h);
  }, []);

  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <>
      <Page footer={!items.length}>
        <h1 className="text-[24px] font-bold mb-5">{t('Panier', 'سلة المشتريات')}</h1>
        {items.length === 0 ? (
          <Empty icon={<CartIcon />} text={t('Votre panier est vide.', 'السلة فارغة.')}
            action={<Link to="/shop" className="tap store-main h-12 px-7 rounded-full text-[16px] font-semibold flex items-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>} />
        ) : (
          <div className="pb-24">
            <ul className="space-y-3">
              {items.map(item => (
                <li key={item.key} className="bg-lavender rounded-[22px] p-3 flex gap-3">
                  <Link to={`/product/${item.productId}`} className="w-[84px] h-[104px] rounded-[14px] overflow-hidden bg-white shrink-0">
                    {item.image && <Img width={480} src={item.image} alt={item.name} className="w-full h-full object-cover" />}
                  </Link>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start gap-1">
                      <div className="flex-1 min-w-0">
                        <h2 className="text-[16px] leading-5 font-bold truncate"><bdi lang="fr">{item.name}</bdi></h2>
                        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#555]">
                          <span className="w-3.5 h-3.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: item.colorHex }} />
                          <bdi className="truncate">{item.colorName}</bdi><span>·</span><bdi className="whitespace-nowrap">{sizeLabel(item.size, t)}</bdi>
                        </p>
                      </div>
                      <button aria-label={t(`Supprimer ${item.name}`, `حذف ${item.name}`)} onClick={() => removeItem(item.key)} className="tap w-11 h-11 -mt-2.5 -me-2 text-[#666] flex items-center justify-center"><Trash2 size={18} /></button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <QtyPill qty={item.qty} maxed={item.qty >= roomFor(item, items)} onLess={() => updateQty(item.key, item.qty - 1)} onMore={() => updateQty(item.key, item.qty + 1)} />
                      <span dir="ltr" className="text-[17px] font-bold text-burgundy whitespace-nowrap">{(item.qty * item.price).toFixed(0)} DA</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {items.some(i => i.qty >= roomFor(i, items)) && <p className="mt-3 text-[13px] text-[#555]">{t(`Maximum ${MAX_PIECES} pièces par commande, ${MAX_QTY} par taille. Pour plus, contactez-nous sur WhatsApp.`, `الحد الأقصى ${MAX_PIECES} قطع في الطلب، و${MAX_QTY} من كل مقاس. لكمية أكبر، راسلنا على واتساب.`)}</p>}
            <div className="mt-5 space-y-2 text-[15px] text-[#555]">
              <div className="flex justify-between gap-3"><span>{t('Livraison', 'التوصيل')}</span><span className="text-[13px]">{t('Affichée après le choix de la wilaya', 'يظهر بعد اختيار الولاية')}</span></div>
              <div className="flex justify-between items-baseline gap-3 text-black font-bold"><span>{t('Total hors livraison', 'المجموع دون التوصيل')}</span><span dir="ltr" className="text-[22px] text-burgundy">{total.toFixed(0)} DA</span></div>
            </div>
          </div>
        )}
      </Page>
      {items.length > 0 && (
        <div lang={lang} dir={dir} className="store fixed bottom-[calc(var(--nav)+env(safe-area-inset-bottom))] md:bottom-0 inset-x-0 z-30 bg-[#F6F2FC]">
          <div className="max-w-md mx-auto px-[23px] pt-4 pb-2 short:pt-2 md:pb-4">
            <button onClick={() => navigate('/checkout')} className="tap store-main w-full h-12 short:h-11 rounded-full text-[17px] font-semibold">{t('Commander', 'إتمام الطلب')} · <bdi dir="ltr">{total.toFixed(0)} DA</bdi></button>
          </div>
        </div>
      )}
    </>
  );
}
