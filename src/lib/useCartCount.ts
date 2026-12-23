import { useEffect, useState } from 'react';
import { cartCount } from './cart';

// Nombre d'articles du panier, tenu à jour.
export function useCartCount() {
  const [count, setCount] = useState(cartCount());
  useEffect(() => {
    const h = () => setCount(cartCount());
    window.addEventListener('cart-changed', h);
    return () => window.removeEventListener('cart-changed', h);
  }, []);
  return count;
}
