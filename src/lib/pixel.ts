import { ShopAPI } from './api';

// Mesure publicitaire Facebook et TikTok : rien n'est chargé tant que la boutique n'a pas saisi son numéro.
// Ni nom, ni téléphone, ni adresse ne sont envoyés : seulement le produit et le montant.
/* eslint-disable @typescript-eslint/no-explicit-any */
const w = window as any;
let started: Promise<void> | null = null;

function script(src: string) {
  document.head.append(Object.assign(document.createElement('script'), { async: true, src }));
}

function meta(id: string) {
  const n: any = (...a: unknown[]) => (n.callMethod ? n.callMethod(...a) : n.queue.push(a));
  Object.assign(n, { push: n, loaded: true, version: '2.0', queue: [], disablePushState: true });
  w.fbq = w._fbq = n;
  n('set', 'autoConfig', false, id); // pas de lecture automatique des boutons ni des formulaires
  n('init', id);
  script('https://connect.facebook.net/en_US/fbevents.js');
}

function tiktok(id: string) {
  const url = 'https://analytics.tiktok.com/i18n/pixel/events.js';
  const q: any = [];
  for (const m of ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie']) q[m] = (...a: unknown[]) => q.push([m, ...a]);
  q._i = { [id]: Object.assign([], { _u: url }) };
  q._t = { [id]: Date.now() };
  q._o = { [id]: {} };
  w.TiktokAnalyticsObject = 'ttq';
  w.ttq = q;
  script(`${url}?sdkid=${id}&lib=ttq`);
}

const start = () => (started ??= ShopAPI.getSettings().then(s => {
  if (s.meta_pixel) meta(s.meta_pixel);
  if (s.tiktok_pixel) tiktok(s.tiktok_pixel);
}).catch(() => { started = null; }));

export const pageView = () => start().then(() => { w.fbq?.('track', 'PageView'); w.ttq?.page(); });

interface Line { productId: number; name: string; qty: number; price: number }
export function track(event: 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase', lines: Line[], order?: { id: number }) {
  start().then(() => {
    const value = lines.reduce((s, l) => s + l.qty * l.price, 0);
    const contents = lines.map(l => ({ id: String(l.productId), quantity: l.qty, item_price: l.price }));
    w.fbq?.('track', event, { content_type: 'product', content_ids: contents.map(c => c.id), contents, value, currency: 'DZD' }, order ? { eventID: `order-${order.id}` } : undefined);
    w.ttq?.track(event === 'Purchase' ? 'CompletePayment' : event,
      { contents: lines.map(l => ({ content_id: String(l.productId), content_type: 'product', content_name: l.name, quantity: l.qty, price: l.price })), value, currency: 'DZD' },
      order ? { event_id: `order-${order.id}` } : undefined);
  });
}
