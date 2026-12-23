import { HttpError } from './http.js';

const BASE = (process.env.YALIDINE_API_URL || 'https://api.yalidine.app/v1').replace(/\/$/, '');

// Les anciennes versions inventaient un numéro "YLND<id commande><6 chiffres>" quand
// Yalidine échouait. Ces colis n'existent pas chez le transporteur.
export function isFakeTracking(orderId, tracking) {
  return new RegExp(`^YLND${Number(orderId)}\\d{6}$`).test(String(tracking || ''));
}

async function call(path, options = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        'X-API-ID': process.env.SHIPPING_API_KEY,
        'X-API-TOKEN': process.env.SHIPPING_API_TOKEN,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new HttpError(502, 'Yalidine est injoignable. Vérifiez votre espace Yalidine avant de réessayer.');
  }
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* réponse non JSON */ }
  if (!res.ok || !body) {
    const detail = body?.error?.message || body?.message || text.slice(0, 200) || 'réponse vide';
    throw new HttpError(502, `Yalidine a refusé la demande (${res.status}) : ${detail}`);
  }
  return body;
}

const same = (a, b) => {
  const n = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return n(a) === n(b);
};

// Bureau de la commune choisie, sinon l'unique bureau de la wilaya.
async function findStopdesk(wilayaId, commune) {
  const { data: centers = [] } = await call(`/centers/?wilaya_id=${Number(wilayaId)}`);
  const match = centers.find(c => same(c.commune_name, commune)) || (centers.length === 1 ? centers[0] : null);
  if (match) return match;
  const names = [...new Set(centers.map(c => c.commune_name))].join(', ');
  throw new HttpError(422, names
    ? `Aucun bureau Yalidine à ${commune}. Bureaux disponibles : ${names}. Créez ce colis depuis votre espace Yalidine après accord du client.`
    : 'Aucun bureau Yalidine dans cette wilaya.');
}

export async function createYalidineParcel(order, shipping) {
  const from = process.env.YALIDINE_FROM_WILAYA;
  if (!process.env.SHIPPING_API_KEY || !process.env.SHIPPING_API_TOKEN || !from) {
    throw new HttpError(503, 'Yalidine n’est pas configuré (SHIPPING_API_KEY, SHIPPING_API_TOKEN, YALIDINE_FROM_WILAYA). Aucun colis créé.');
  }
  const desk = shipping.delivery_type === 'desk';
  const center = desk ? await findStopdesk(shipping.wilaya_id, order.city) : null;
  const [firstname, ...rest] = String(order.customer_name || '').trim().split(/\s+/);

  const body = await call('/parcels/', {
    method: 'POST',
    body: JSON.stringify([{
      order_id: String(order.id),
      from_wilaya_name: from,
      firstname: firstname || 'Client',
      familyname: rest.join(' ') || firstname || 'Client',
      contact_phone: order.phone,
      address: order.address || order.city,
      to_commune_name: center?.commune_name || order.city,
      to_wilaya_name: shipping.wilaya_name,
      product_list: (order.items || []).map(it => `${it.qty}x ${it.name} ${it.colorName || ''} T.${it.size}`).join(', ').slice(0, 150),
      price: Math.round(Number(order.total)),
      declared_value: Math.round(Number(order.total)),
      do_insurance: false,
      height: 10, width: 20, length: 30, weight: 1,
      // `total` comprend déjà la livraison : le client ne doit pas la payer deux fois.
      freeshipping: true,
      is_stopdesk: desk,
      ...(center ? { stopdesk_id: center.center_id } : {}),
      has_exchange: false,
    }]),
  });

  const parcel = body[String(order.id)];
  if (!parcel?.tracking || parcel.success === false) {
    throw new HttpError(502, `Yalidine n’a pas créé le colis : ${parcel?.message || 'réponse inattendue'}`);
  }
  return { tracking_number: parcel.tracking, voucher_url: parcel.label || null };
}
