import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import AdminRoute from '../../components/admin/AdminRoute';
import NotFound from '../customer/NotFound';
import AdminLogin from './Login';
import AdminDashboard from './Dashboard';
import AdminProducts from './Products';
import AdminAddProduct from './AddProduct';
import AdminOrders from './Orders';
import AdminInventory from './Inventory';
import AdminAccount from './Account';
import AdminCustomers from './Customers';
import AdminDelivery from './Delivery';
import AdminOffers from './Offers';
import AdminAssistant from './Assistant';
import ResetPassword from './ResetPassword';

// Seule l'administration s'installe comme application : la boutique garde son comportement normal.
function useInstallable() {
  useEffect(() => {
    const manifest = Object.assign(document.createElement('link'), { rel: 'manifest', href: '/admin.webmanifest' });
    const title = Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-title', content: 'Laila Admin' });
    document.head.append(manifest, title);
    return () => { manifest.remove(); title.remove(); };
  }, []);
}

export default function AdminApp() {
  useInstallable();
  return (
    <MotionConfig reducedMotion="user"><AuthProvider>
      <Routes>
        <Route index element={<AdminLogin />} />
        <Route path="login" element={<AdminLogin />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="account" element={<AdminRoute><AdminAccount /></AdminRoute>} />
        <Route path="dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
        <Route path="products" element={<AdminRoute><AdminProducts /></AdminRoute>} />
        <Route path="products/new" element={<AdminRoute><AdminAddProduct /></AdminRoute>} />
        <Route path="products/:id/edit" element={<AdminRoute><AdminAddProduct /></AdminRoute>} />
        <Route path="orders" element={<AdminRoute><AdminOrders /></AdminRoute>} />
        <Route path="inventory" element={<AdminRoute><AdminInventory /></AdminRoute>} />
        <Route path="customers" element={<AdminRoute><AdminCustomers /></AdminRoute>} />
        <Route path="delivery" element={<AdminRoute><AdminDelivery /></AdminRoute>} />
        <Route path="offers" element={<AdminRoute><AdminOffers /></AdminRoute>} />
        <Route path="assistant" element={<AdminRoute><AdminAssistant /></AdminRoute>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AuthProvider></MotionConfig>
  );
}
