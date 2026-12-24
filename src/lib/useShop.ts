import { useEffect, useState } from 'react';
import { ShopAPI } from './api';
import type { ShopSettings } from './types';

// null : pas encore chargé, ou indisponible. La boutique fonctionne alors sans offre.
export function useShop() {
  const [shop, setShop] = useState<ShopSettings | null>(null);
  useEffect(() => { ShopAPI.getSettings().then(setShop).catch(() => {}); }, []);
  return [shop, setShop] as const;
}
