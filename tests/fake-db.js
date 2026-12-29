// Mini Supabase en mémoire : uniquement les opérations utilisées par /api.
export const db = {};
export const state = { user: null, failInsert: null, failRpc: false, hits: {} };
const clone = v => structuredClone(v);

class Query {
  constructor(table) { this.t = table; this.f = []; this.op = 'select'; this.orders = []; }
  select(_c, o = {}) { this.returning = true; this.head = o.head; this.count = o.count; return this; }
  insert(v) { this.op = 'insert'; this.v = v; return this; }
  update(v) { this.op = 'update'; this.v = v; return this; }
  upsert(v, { onConflict, ignoreDuplicates }) { this.op = 'upsert'; this.v = v; this.key = onConflict; this.skip = ignoreDuplicates; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(k, v) { this.f.push(r => (r[k] !== null && typeof r[k] === 'object' ? JSON.stringify(r[k]) === v : r[k] === v)); return this; }
  neq(k, v) { this.f.push(r => r[k] !== v); return this; }
  in(k, v) { this.f.push(r => v.includes(r[k])); return this; }
  gte(k, v) { this.f.push(r => r[k] >= v); return this; }
  like(k, v) { this.f.push(r => String(r[k]).startsWith(v.slice(0, -1))); return this; } // seulement « début% »
  lt(k, v) { this.f.push(r => r[k] < v); return this; }
  order(k, { ascending = true } = {}) { this.orders.push([k, ascending]); return this; }
  range(a, b) { this.r = [a, b + 1]; return this; }
  limit(n) { this.r = [0, n]; return this; }
  single() { this.one = 'strict'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }
  async then(ok, ko) { await null; try { return ok(this.run()); } catch (e) { return ko(e); } }
  run() {
    const rows = (db[this.t] ||= []);
    if (this.op === 'insert' && state.failInsert === this.t) return { data: null, error: { message: 'boom' } };
    const add = v => {
      const row = { id: Math.max(0, ...rows.map(r => r.id || 0)) + 1, created_at: new Date().toISOString(), ...(this.t === 'orders' ? { rev: 0 } : {}), ...clone(v) };
      rows.push(row); return row;
    };
    let hit;
    if (this.op === 'insert') hit = [this.v].flat().map(add);
    else if (this.op === 'upsert') {
      const cur = rows.find(r => r[this.key] === this.v[this.key]);
      hit = cur && this.skip ? [] : [cur ? Object.assign(cur, clone(this.v)) : add(this.v)];
    } else {
      hit = rows.filter(r => this.f.every(f => f(r)));
      if (this.op === 'update') hit.forEach(r => Object.assign(r, clone(this.v)));
      if (this.op === 'delete') db[this.t] = rows.filter(r => !hit.includes(r));
    }
    const count = hit.length;
    for (const [k, asc] of [...this.orders].reverse()) hit = [...hit].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1));
    if (this.r) hit = hit.slice(...this.r);
    if (this.head) return { data: null, count, error: null };
    if (this.one) {
      if (!hit.length && this.one === 'strict') return { data: null, error: { message: 'no rows' } };
      return { data: hit[0] ? clone(hit[0]) : null, error: null };
    }
    return { data: clone(hit), count, error: null };
  }
}

export default {
  from: t => new Query(t),
  // Comme public.take_hit : un compteur commun à tous les serveurs.
  rpc: async (name, { p_key, p_max }) => {
    if (state.failRpc) return { data: null, error: { message: 'boom' } };
    const n = (state.hits[p_key] ||= []);
    if (n.length >= p_max) return { data: false, error: null };
    n.push(1); return { data: true, error: null };
  },
  auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
};

export function seed() {
  for (const k of Object.keys(db)) delete db[k];
  state.user = null; state.failInsert = null; state.failRpc = false; state.hits = {};
  Object.assign(db, {
    wilayas: [{ id: 16, code: '16', name: 'Alger', home_shipping_price: 600, desk_shipping_price: 500 }],
    communes: [{ id: 1, wilaya_id: 16, name: 'Bab Ezzouar' }, { id: 2, wilaya_id: 31, name: 'Oran' }],
    categories: [{ id: 1, name: 'Sacs', slug: 'sacs', image: '/images/cat-bags.jpg' }, { id: 2, name: 'Souliers & Sandales', slug: 'souliers-sandales', image: '/images/cat-shoes.jpg' }],
    products: [
      { id: 1, name: 'Escarpin', description: 'Cuir', category_id: 2, price: 5000, discount: 10, status: 'active', featured: true, created_at: '2026-01-02' },
      { id: 2, name: 'Brouillon', description: '', category_id: 1, price: 100, discount: 0, status: 'draft', featured: false, created_at: '2026-01-03' },
      { id: 3, name: 'Sac', description: '', category_id: 1, price: 3000, discount: 0, status: 'active', featured: false, created_at: '2026-01-01' },
    ],
    product_variants: [
      { id: 11, product_id: 1, color_name: 'Noir', color_hex: '#000', color_type: 'primary', is_default: true, images: ['/images/shoe-black.jpg', '/images/shoe-red.jpg'], sizes: [{ size: '38', stock: 5 }, { size: '39', stock: 0 }] },
      { id: 12, product_id: 2, color_name: 'Noir', color_hex: '#000', color_type: 'primary', is_default: true, images: [], sizes: [{ size: 'Unique', stock: 5 }] },
      { id: 13, product_id: 3, color_name: 'Rose', color_hex: '#d88', color_type: 'primary', is_default: true, images: ['/images/bag-rose.jpg'], sizes: [{ size: 'Unique', stock: 2 }] },
    ],
    customers: [], orders: [], order_shipping: [], order_tracking: [], order_merges: [], stock_logs: [], admin_events: [], shop_settings: [], reviews: [], chats: [], chat_messages: [],
  });
}
