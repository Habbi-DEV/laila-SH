// Commandes passées depuis cet appareil. On ne garde que de quoi les retrouver.
export interface OrderRef { id: number; phone: string }

const KEY = 'laila_orders';

export function getOrderRefs(): OrderRef[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

export function saveOrderRef(ref: OrderRef) {
  try {
    localStorage.setItem(KEY, JSON.stringify([ref, ...getOrderRefs().filter(r => r.id !== ref.id)].slice(0, 20)));
  } catch { /* stockage indisponible : le suivi reste possible avec le numéro et le téléphone */ }
}
