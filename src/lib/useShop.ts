import { useEffect, useState } from 'react';
import { ShopAPI } from './api';
import type { ShopSettings } from './types';

// null : pas encore chargé, ou indisponible. La boutique fonctionne alors sans offre.
export function useShop() {
  const [shop, setShop] = useState<ShopSettings | null>(null);
  useEffect(() => {
    ShopAPI.getSettings().then(setShop).catch(() => {});
    // Retour sur un onglet resté ouvert : les offres ont pu changer.
    const back = () => { if (document.visibilityState === 'visible') ShopAPI.getSettings(true).then(setShop).catch(() => {}); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  return [shop, setShop] as const;
}
