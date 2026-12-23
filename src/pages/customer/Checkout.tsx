import { useState } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../../components/customer/TopBar';
import OrderForm from '../../components/customer/OrderForm';
import { getCart, clearCart, updatePrices } from '../../lib/cart';
import { usePageMeta } from '../../lib/usePageMeta';

export default function Checkout() {
  usePageMeta('إتمام الطلب');
  const [items, setItems] = useState(getCart);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar showBack />
      <main dir="rtl" lang="ar" className="max-w-md mx-auto px-5 pb-16 pt-4">
        {items.length === 0 ? (
          <div className="py-28 text-center">
            <p className="text-ink/70">السلة فارغة.</p>
            <Link to="/shop" className="tap inline-block mt-5 bg-burgundy text-white px-6 py-3 rounded-xl">تصفّح المنتجات</Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-semibold mb-4">إتمام الطلب</h1>
            <section className="bg-lavender rounded-2xl p-4 shadow-soft mb-4 space-y-1.5">
              {items.map(i => (
                <div key={i.key} className="flex justify-between gap-3 text-sm">
                  <span><bdi>{i.name}</bdi> · المقاس <bdi>{i.size}</bdi> · العدد {i.qty}</span>
                  <bdi dir="ltr" className="whitespace-nowrap">{(i.qty * i.price).toFixed(0)} DA</bdi>
                </div>
              ))}
            </section>
            <OrderForm items={items} productsTotal={total} onDone={clearCart}
              onRefused={prices => { if (prices) { updatePrices(prices); setItems(getCart()); } }} />
          </>
        )}
      </main>
    </div>
  );
}
