import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import OrderForm from '../../components/customer/OrderForm';
import Page, { Empty } from '../../components/customer/Page';
import { CartIcon } from '../../components/customer/ProductIcons';
import { getCart, clearCart, updatePrices } from '../../lib/cart';
import { useLang } from '../../lib/i18n';
import { track } from '../../lib/pixel';
import { sizeLabel } from '../../lib/sizes';
import { usePageMeta } from '../../lib/usePageMeta';

export default function Checkout() {
  const { t } = useLang();
  usePageMeta(t('Commander', 'إتمام الطلب'));
  const [items, setItems] = useState(getCart);
  useEffect(() => { const list = getCart(); if (list.length) track('InitiateCheckout', list); }, []);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <Page showBack nav={false}>
      {items.length === 0 ? (
        <Empty icon={<CartIcon />} text={t('Votre panier est vide.', 'السلة فارغة.')}
          action={<Link to="/shop" className="tap store-main h-12 px-7 rounded-full text-[16px] font-semibold flex items-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>} />
      ) : (
        <>
          <h1 className="text-[24px] font-bold mb-4">{t('Commander', 'إتمام الطلب')}</h1>
          <ul className="mb-5 space-y-2">
            {items.map(i => (
              <li key={i.key} className="flex justify-between gap-3 text-[15px]">
                <span><bdi className="font-bold">{i.name}</bdi> · <bdi>{sizeLabel(i.size, t)}</bdi> · <bdi dir="ltr">× {i.qty}</bdi></span>
                <bdi dir="ltr" className="whitespace-nowrap font-semibold">{(i.qty * i.price).toFixed(0)} DA</bdi>
              </li>
            ))}
          </ul>
          <OrderForm items={items} productsTotal={total} onDone={clearCart}
            onRefused={prices => { if (prices) { updatePrices(prices); setItems(getCart()); } }} />
        </>
      )}
    </Page>
  );
}
