import { OrdersAPI } from '../../lib/api';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Minus, Trash2, ShoppingBag } from 'lucide-react';
import TopBar from '../../components/customer/TopBar';
import BottomNav from '../../components/customer/BottomNav';
import Img from '../../components/customer/Img';
import { usePageMeta } from '../../lib/usePageMeta';
import { getCart, updateQty, removeItem, maxQtyOf } from '../../lib/cart';
import type { CartItem } from '../../lib/types';

export default function Cart() {
  const [items, setItems] = useState<CartItem[]>(getCart);
  usePageMeta('سلة المشتريات');
  const navigate = useNavigate();
  
  const refresh = () => setItems(getCart());
  
  useEffect(() => {
    OrdersAPI.getWilayas().catch(() => {}); // prêtes pour l'étape suivante
    const h = () => refresh();
    window.addEventListener('cart-changed', h);
    return () => window.removeEventListener('cart-changed', h);
  }, []);
  
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <div className="min-h-screen bg-ivory">
      <TopBar />
      <main dir="rtl" lang="ar" className="max-w-md mx-auto px-5 pb-32 pt-4">
        <h1 className="text-2xl font-semibold mb-5">سلة المشتريات</h1>
        {items.length === 0 ? (
          <div className="text-center py-24">
            <ShoppingBag size={40} className="mx-auto text-ink/20" />
            <p className="mt-4 text-ink/50 text-sm">السلة فارغة</p>
            <Link to="/" className="tap inline-block mt-5 bg-burgundy text-white text-sm px-6 py-3 rounded-xl">تصفّح المنتجات</Link>
          </div>
        ) : (
          <>
            <div className="space-y-3">
                {items.map(item => (
                  <div key={item.key}
                    className="bg-lavender rounded-2xl p-3 flex gap-3 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)]">
                    <div className="w-20 h-24 rounded-xl overflow-hidden bg-white shrink-0">
                      {item.image && <Img width={480} src={item.image} alt={item.name} className="w-full h-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 lang="fr" className="font-serif text-sm truncate">{item.name}</h3>
                      <div className="flex items-center gap-2 mt-1 text-xs text-ink/60">
                        <span className="w-3 h-3 rounded-full ring-1 ring-bordergray" style={{ background: item.colorHex }} />
                        <bdi>{item.colorName}</bdi>
                        <span>·</span>
                        <span>المقاس <bdi>{item.size}</bdi></span>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center border border-bordergray rounded-lg">
                          <button aria-label="تقليل العدد" disabled={item.qty <= 1} onClick={() => updateQty(item.key, item.qty - 1)} className="tap w-9 h-9 disabled:opacity-30 flex items-center justify-center text-ink/70"><Minus size={13} /></button>
                          <span className="w-7 text-center text-sm">{item.qty}</span>
                          <button aria-label="زيادة العدد" disabled={item.qty >= maxQtyOf(item)} onClick={() => updateQty(item.key, item.qty + 1)} className="tap w-9 h-9 disabled:opacity-30 flex items-center justify-center text-ink/70"><Plus size={13} /></button>
                        </div>
                        <span dir="ltr" className="font-semibold text-burgundy text-sm">{(item.qty * item.price).toFixed(0)} DA</span>
                      </div>
                    </div>
                    <button aria-label={`حذف ${item.name}`} onClick={() => removeItem(item.key)} className="tap p-2 -m-1 text-ink/50 hover:text-rose self-start"><Trash2 size={16} /></button>
                  </div>
                ))}
            </div>
            <div className="mt-5 bg-lavender rounded-2xl p-4 shadow-[0_4px_24px_-8px_rgba(0,0,0,0.08)] space-y-2">
              <div className="flex justify-between text-sm text-ink/70"><span>المنتجات</span><span dir="ltr">{total.toFixed(0)} DA</span></div>
              <div className="flex justify-between text-sm text-ink/70"><span>التوصيل</span><span className="text-xs">يظهر بعد اختيار الولاية</span></div>
              <div className="gold-line my-1" />
              <div className="flex justify-between font-semibold"><span>المجموع دون التوصيل</span><span dir="ltr" className="text-burgundy">{total.toFixed(0)} DA</span></div>
            </div>
          </>
        )}
      </main>
      {items.length > 0 && (
        <div dir="rtl" lang="ar" className="fixed bottom-16 md:bottom-4 inset-x-0 z-30 px-5 pb-2">
          <div className="max-w-md mx-auto">
            <button onClick={() => navigate('/checkout')} className="tap w-full h-12 rounded-xl bg-burgundy text-white text-lg font-semibold">إتمام الطلب</button>
          </div>
        </div>
      )}
      <BottomNav />
    </div>
  );
}
