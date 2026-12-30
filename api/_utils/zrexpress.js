import { randomUUID } from 'node:crypto';
import { HttpError } from './http.js';
import { normalizePhone } from './phone.js';

// Documentation : https://docs.zrexpress.app
const BASE = 'https://api.zrexpress.app/api/v1';
// Adresse non donnée à la commande : à demander lors de l'appel. Jamais imprimé sur le colis.
export const TO_CONFIRM = ' (adresse à confirmer)';
const MAX_AMOUNT = 150000; // plafond ZR par colis, livraison comprise
const READY = 'pret_a_expedier'; // sans cet état, le colis reste une simple « commande reçue »
const MIN_PRICE = 100; // ZR met 10 DA là où le service n'existe pas : ce n'est pas un vrai prix
const HOUR = 60 * 60 * 1000;

// Les anciennes versions inventaient un numéro "YLND<id commande><6 chiffres>" quand
// le transporteur échouait. Ces colis n'existent pas.
export function isFakeTracking(orderId, tracking) {
  return new RegExp(`^YLND${Number(orderId)}\\d{6}$`).test(String(tracking || ''));
}

// Le bouton « Copier » de ZR Express donne tout un texte :
// { "secretKey": "…", "tenantId": "…", "createdAt": "…" }. On accepte ce texte ou la clé seule.
function readKey() {
  const raw = process.env.ZR_API_KEY || '';
  const field = name => raw.match(new RegExp(`${name}\\W+([\\w-]+)`, 'i'))?.[1];
  return {
    key: field('secretKey') || raw.replace(/[\s\u200b-\u200f\u2060\ufeff"'“”]/g, ''),
    tenant: process.env.ZR_TENANT_ID?.trim() || field('tenantId'),
  };
}

function apiKey() {
  const { key } = readKey();
  if (!key) throw new HttpError(503, 'ZR Express n’est pas configuré (ZR_API_KEY dans Cloudflare). Aucun colis créé.');
  if (!/^[!-~]+$/.test(key)) throw new HttpError(503, 'La clé ZR_API_KEY contient des caractères impossibles : elle a été mal copiée. Copiez de nouveau le jeton complet dans Cloudflare.');
  return key;
}

// Le profil donne l'identifiant du compte : ZR_TENANT_ID n'est utile qu'avec plusieurs comptes.
const getTenant = () => readKey().tenant || cached('tenant', async () => {
  const { memberships } = await call('GET', '/users/profile', null, false);
  const active = (memberships || []).filter(m => m.tenantId && m.isActive !== false);
  const found = active.length === 1 ? active[0] : active.find(m => m.isDefault);
  if (!found) throw new HttpError(502, 'Compte ZR Express introuvable à partir de la clé : ajoutez ZR_TENANT_ID dans Cloudflare.');
  return found.tenantId;
});

async function call(method, path, body, withTenant = true) {
  const headers = { 'X-Api-Key': apiKey(), ...(withTenant ? { 'X-Tenant': await getTenant() } : {}), Accept: 'application/json', 'Content-Type': 'application/json' };
  let res, text;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
    text = await res.text();
  } catch (err) {
    console.error('[zrexpress]', method, path.split('/').slice(0, 3).join('/'), err.name, err.cause?.code || '');
    throw new HttpError(502, err.name === 'TimeoutError'
      ? `ZR Express met trop de temps à répondre (${path}). Réessayez dans un instant.`
      : `Connexion à ZR Express impossible (${path}${err.cause?.code ? `, ${err.cause.code}` : ''}). Réessayez dans un instant.`);
  }
  // Ces deux refus arrivent sans explication dans la réponse.
  if (res.status === 401) throw new HttpError(502, `ZR Express refuse la clé qui finit par « ${apiKey().slice(-4)} » (${apiKey().length} caractères). Comparez cette fin avec la colonne « Indice » dans API Rest > Jetons API : si elle n’y est pas, créez un jeton et remplacez ZR_API_KEY dans Cloudflare.`);
  let data = null;
  try { data = JSON.parse(text); } catch { /* réponse non JSON */ }
  if (res.status === 403 && !data?.detail) throw new HttpError(502, 'ZR Express refuse l’accès : votre compte n’a pas les droits nécessaires (supplier-admin), ou ZR_TENANT_ID est faux dans Cloudflare.');
  if (!res.ok || !data) {
    const errors = Array.isArray(data?.errors) ? data.errors.map(e => e?.description || e?.code).filter(Boolean).join(' ; ') : '';
    throw new HttpError(502, `ZR Express a refusé la demande (${res.status}) : ${errors || data?.detail || data?.title || 'réponse inattendue'}`);
  }
  return data;
}

async function searchAll(path) {
  const page = n => call('POST', path, { pageNumber: n, pageSize: 1000 });
  const first = await page(1);
  const rest = await Promise.all(Array.from({ length: Math.min(first.totalPages || 1, 10) - 1 }, (_, i) => page(i + 2)));
  return [first, ...rest].flatMap(p => p.items || []);
}

// Listes presque fixes : gardées une heure par instance. Un échec n'est pas gardé.
const cache = new Map();
export const clearCache = () => cache.clear();
function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < HOUR) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}
const getTerritories = () => cached('territories', () => searchAll('/territories/search'));
const getHubs = () => cached('hubs', async () => (await searchAll('/hubs/search')).filter(h => h.isPickupPoint ?? h.type === 'stopdesk'));
const getReadyState = () => cached('state', async () => {
  const flows = await searchAll('/workflows/search');
  const flow = flows.find(f => f.isDefault) || flows[0];
  return flow?.states?.find(s => s.name === READY)?.id || null;
});

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function findWilaya(territories, id, name) {
  const wilayas = territories.filter(t => t.level === 'wilaya');
  return wilayas.find(t => t.code === Number(id)) || wilayas.find(t => norm(t.name) === norm(name)) || null;
}

// Nom identique, sinon une orthographe voisine (Ouled / Ould). Une commune ZR qui porte
// déjà le nom d'une autre commune de la boutique n'est jamais prise pour une variante.
function findCommune(communes, name, siteNames) {
  const target = norm(name);
  const exact = communes.find(c => norm(c.name) === target);
  if (exact) return { territory: exact, approx: false };
  if (target.length < 5) return null;
  const known = new Set(siteNames.map(norm));
  const near = communes.filter(c => !known.has(norm(c.name)))
    .map(c => ({ c, d: distance(target, norm(c.name)) })).filter(x => x.d <= (target.length < 8 ? 1 : 2)).sort((a, b) => a.d - b.d);
  if (!near.length || near[1]?.d === near[0].d) return null;
  return { territory: near[0].c, approx: true };
}

async function resolveDestination(order, shipping, siteNames, hubId) {
  const [territories, hubs] = await Promise.all([getTerritories(), shipping.delivery_type === 'desk' ? getHubs() : []]);
  const wilaya = findWilaya(territories, shipping.wilaya_id, shipping.wilaya_name);
  if (!wilaya) throw new HttpError(422, `ZR Express ne dessert pas la wilaya ${shipping.wilaya_name}. Aucun colis créé.`);
  const commune = findCommune(territories.filter(t => t.parentId === wilaya.id), order.city, siteNames);

  if (shipping.delivery_type === 'desk') {
    const local = hubs.filter(h => h.address?.cityTerritoryId === wilaya.id && h.address.districtTerritoryId);
    if (!local.length) throw new HttpError(422, `ZR Express n’a aucun bureau dans la wilaya ${wilaya.name}. Aucun colis créé.`);
    const inCommune = commune ? local.filter(h => h.address.districtTerritoryId === commune.territory.id) : [];
    const hub = hubId ? local.find(h => h.id === hubId) : inCommune.length === 1 ? inCommune[0] : null;
    if (!hub) {
      throw new HttpError(422, `Choisissez le bureau ZR Express pour ${order.city}.`, {
        code: 'choose_hub',
        hubs: (inCommune.length ? inCommune : local).map(h => ({ id: h.id, name: h.name || 'Bureau', district: h.address.district || '', street: h.address.street || '' })),
      });
    }
    return { hubId: hub.id, cityTerritoryId: wilaya.id, districtTerritoryId: hub.address.districtTerritoryId, note: null };
  }

  if (!commune) throw new HttpError(422, `Commune « ${order.city} » introuvable chez ZR Express (${wilaya.name}). Créez ce colis depuis votre espace ZR Express.`);
  const { territory, approx } = commune;
  if (territory.delivery?.hasHomeDelivery === false) throw new HttpError(422, `ZR Express ne livre pas à domicile à ${territory.name}. Aucun colis créé.`);
  return {
    cityTerritoryId: wilaya.id, districtTerritoryId: territory.id,
    note: approx ? `Commune « ${order.city} » envoyée sous le nom « ${territory.name} ». Vérifiez-la sur le bordereau.` : null,
  };
}

const reference = order => `laila-${order.id}`;

// La recherche par téléphone est documentée par ZR, pas celle par référence :
// on compare donc la référence ici.
async function findByReference(ref, phone) {
  const { items = [] } = await call('POST', '/parcels/search', {
    pageNumber: 1, pageSize: 100, orderBy: ['createdAt desc'],
    advancedSearch: { fields: ['customer.phone.number1'], keyword: phone.slice(1) },
  });
  return items.find(p => p.externalId === ref) || null;
}

async function readTracking(id) {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 600));
    const parcel = await call('GET', `/parcels/${id}`).catch(() => null);
    if (parcel?.trackingNumber) return parcel.trackingNumber;
  }
  return null;
}

// Renvoie toujours un numéro donné par ZR Express, jamais un numéro inventé.
export async function createZrParcel(order, shipping, { siteNames = [], hubId = null } = {}) {
  apiKey();
  const ref = reference(order);
  const amount = Math.round(Number(order.total)); // comprend déjà la livraison
  const phone = normalizePhone(order.phone);
  if (!phone) throw new HttpError(422, 'Numéro de téléphone du client invalide. Aucun colis créé.');
  if (amount > MAX_AMOUNT) throw new HttpError(422, `ZR Express limite un colis à ${MAX_AMOUNT} DA. Aucun colis créé.`);

  // Un essai précédent a pu créer le colis sans que sa réponse nous parvienne.
  let parcel = await findByReference(ref, phone);
  let note = null;
  if (!parcel) {
    const [{ note: placeNote, hubId: hub, ...address }, stateId] = await Promise.all([
      resolveDestination(order, shipping, siteNames, hubId), getReadyState(),
    ]);
    note = placeNote;
    const items = order.items || [];
    const label = it => `${it.name} ${it.colorName || ''} T.${it.size}`.replace(/\s+/g, ' ');
    try {
      parcel = await call('POST', '/parcels', {
        customer: { customerId: randomUUID(), name: String(order.customer_name).slice(0, 100), phone: { number1: `+213${phone.slice(1)}` } },
        deliveryAddress: { ...address, street: order.address?.replace(TO_CONFIRM, '') || order.city },
        orderedProducts: items.map(it => ({ productName: label(it), unitPrice: Number(it.price), quantity: Number(it.qty), stockType: 'none' })),
        deliveryType: hub ? 'pickup-point' : 'home',
        description: (items.map(it => `${it.qty}x ${label(it)}`).join(', ') || `Commande ${order.id}`).slice(0, 250),
        amount,
        externalId: ref,
        ...(hub ? { hubId: hub } : {}),
        ...(stateId ? { stateId } : {}),
      });
    } catch (err) {
      // Coupure ou double clic : le colis existe peut-être malgré l'erreur.
      parcel = await findByReference(ref, phone).catch(() => null);
      if (!parcel) throw err;
    }
  }
  if (parcel.amount != null && Number(parcel.amount) !== amount) {
    throw new HttpError(409, `Un colis de ${parcel.amount} DA existe déjà chez ZR Express pour cette commande (${amount} DA ici). Corrigez-le ou supprimez-le dans votre espace ZR Express.`);
  }
  const tracking = parcel.trackingNumber || (parcel.id && await readTracking(parcel.id));
  if (!tracking) throw new HttpError(502, 'Colis créé chez ZR Express, mais son numéro n’est pas encore disponible. Cliquez de nouveau dans un instant : il ne sera pas créé deux fois.');
  return { tracking_number: tracking, note };
}

// Lien de bordereau temporaire : à demander à chaque impression, jamais à enregistrer.
export async function getZrLabel(tracking) {
  const { parcelLabelFiles = [] } = await call('POST', '/parcels/labels/individual', { trackingNumbers: [tracking] });
  const url = parcelLabelFiles[0]?.fileUrl;
  if (!/^https:\/\//.test(url || '')) throw new HttpError(502, 'ZR Express n’a pas fourni le bordereau. Imprimez-le depuis votre espace ZR Express.');
  return { url };
}

// Ce qu'il faut changer pour avoir la même liste de communes que ZR Express.
function compareCommunes(zrCommunes, site) {
  const names = site.map(c => c.name), used = new Set(), plan = { rename: [], remove: [], add: [] };
  for (const c of site) {
    const found = findCommune(zrCommunes, c.name, names);
    // Deux communes de la boutique pour une seule chez ZR : la seconde est en trop.
    if (!found || used.has(found.territory.id)) { plan.remove.push(c); continue; }
    used.add(found.territory.id);
    if (found.approx) plan.rename.push({ ...c, to: found.territory.name.trim() });
  }
  const taken = new Set(zrCommunes.filter(z => used.has(z.id)).map(z => norm(z.name)));
  for (const z of zrCommunes) {
    if (used.has(z.id) || !norm(z.name) || taken.has(norm(z.name))) continue;
    taken.add(norm(z.name));
    plan.add.push({ name: z.name.trim() });
  }
  return plan;
}

export async function planCommunes(wilayas, communes) {
  apiKey();
  const territories = await getTerritories();
  const plan = { rename: [], remove: [], add: [] };
  for (const w of wilayas) {
    const wilaya = findWilaya(territories, w.id, w.name);
    const zrCommunes = wilaya ? territories.filter(t => t.parentId === wilaya.id) : [];
    if (!zrCommunes.length) continue; // liste absente ou incomplète : on ne touche à rien
    const part = compareCommunes(zrCommunes, communes.filter(c => c.wilaya_id === w.id));
    for (const k of Object.keys(plan)) plan[k].push(...part[k].map(c => ({ ...c, wilaya_id: w.id, wilaya: w.name })));
  }
  return plan;
}

// Contrôle sans rien créer : accès, communes reconnues, écarts de prix.
export async function checkZr(wilayas, communes) {
  apiKey();
  const [territories, hubs, stateId, { rates = [] }] = await Promise.all([
    getTerritories(), getHubs(), getReadyState(), call('GET', '/delivery-pricing/rates'),
    findByReference('laila-0', '0550000000'), // même recherche qu'avant chaque envoi
  ]);
  const priceOf = (rate, type) => {
    const p = rate?.deliveryPrices?.find(d => d.deliveryType === type);
    const value = p?.discountedPrice ?? p?.price;
    return value >= MIN_PRICE ? Number(value) : null;
  };
  const rateById = new Map(rates.map(r => [r.toTerritoryId, r]));
  const missing_wilayas = [], unknown_communes = [], similar_communes = [], no_home = [], varied_prices = [], prices = [], seen = new Set();
  for (const w of wilayas) {
    const wilaya = findWilaya(territories, w.id, w.name);
    if (!wilaya) { missing_wilayas.push(w.name); continue; }
    seen.add(wilaya.id);
    const zrCommunes = territories.filter(t => t.parentId === wilaya.id);
    const site = communes.filter(c => c.wilaya_id === w.id).map(c => c.name);
    for (const name of site) {
      const found = findCommune(zrCommunes, name, site);
      if (!found) unknown_communes.push(`${name} (${w.name})`);
      else if (found.approx) similar_communes.push(`${name} → ${found.territory.name} (${w.name})`);
    }

    for (const c of zrCommunes) if (c.delivery?.hasHomeDelivery === false) no_home.push(`${c.name} (${w.name})`);

    // Le prix le plus cher de la wilaya : c'est lui qui peut faire perdre de l'argent.
    const max = type => {
      const values = [wilaya, ...zrCommunes].map(t => priceOf(rateById.get(t.id), type)).filter(v => v !== null);
      if (new Set(values).size > 1 && !varied_prices.includes(w.name)) varied_prices.push(w.name);
      return values.length ? Math.max(...values) : null;
    };
    const row = { id: w.id, name: w.name, home: Number(w.home_shipping_price), zr_home: max('home'), desk: Number(w.desk_shipping_price), zr_desk: max('pickup-point') };
    if ((row.zr_home !== null && row.zr_home !== row.home) || (row.zr_desk !== null && row.zr_desk !== row.desk)) prices.push(row);
  }
  const extra_wilayas = territories.filter(t => t.level === 'wilaya' && !seen.has(t.id) && rateById.has(t.id)).map(t => t.name);
  const plan = await planCommunes(wilayas, communes);
  return {
    hubs: hubs.length, ready_state: !!stateId, has_rates: rates.length > 0, missing_wilayas, extra_wilayas, unknown_communes, similar_communes, no_home, varied_prices, prices,
    communes: { rename: plan.rename.map(c => `${c.name} → ${c.to} (${c.wilaya})`), remove: plan.remove.map(c => `${c.name} (${c.wilaya})`), add: plan.add.map(c => `${c.name} (${c.wilaya})`) },
  };
}
