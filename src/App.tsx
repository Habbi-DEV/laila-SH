import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AutoUpdate from './components/AutoUpdate';
import ScrollToTop from './components/ScrollToTop';
import PageViews from './components/customer/PageViews';
import Spinner from './components/customer/Spinner';
import Home from './pages/customer/Home';
import Shop from './pages/customer/Shop';
import Product from './pages/customer/Product';
import Cart from './pages/customer/Cart';
import Checkout from './pages/customer/Checkout';
import OrderConfirm from './pages/customer/OrderConfirm';
import Orders from './pages/customer/Orders';
import Favorites from './pages/customer/Favorites';
import About from './pages/customer/About';
import Terms from './pages/customer/Terms';
import NotFound from './pages/customer/NotFound';

// L'administration (et Supabase Auth) n'est pas téléchargée par les clientes.
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AutoUpdate />
      <PageViews />
      <Suspense fallback={<div className="min-h-screen bg-softgray flex items-center justify-center"><Spinner /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/shop/:category" element={<Shop />} />
          <Route path="/product/:id" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order/:id" element={<OrderConfirm />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/about" element={<About />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
