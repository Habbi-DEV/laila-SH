// استيراد الواجهات من ملف types[cite: 7]
import type { 
  Category, 
  Product, 
  ProductVariant, 
  Customer, 
  Order, 
  Wilaya,
  Commune,
  CartItem,
  TrackedOrder,
  Promo, ShopSettings, Review, AdminReview, ManagedSettings, CustomerSummary, InventoryProduct, StockLog, AdminEvent, OrderDraft, Stats
} from './types'; 

// ==========================================
// 1. الأساسيات (Core Fetch Wrappers)
// ==========================================

export interface TelegramStatus { ready: boolean; linked: boolean; name?: string | null; bot?: string; url?: string }
export interface CarrierHub { id: string; name: string; district: string; street: string }
export interface CarrierCheck {
  hubs: number;
  ready_state: boolean;
  has_rates: boolean;
  missing_wilayas: string[];
  unknown_communes: string[];
  similar_communes: string[];
  extra_wilayas: string[];
  no_home: string[];
  varied_prices: string[];
  communes: { rename: string[]; remove: string[]; add: string[] };
  prices: { id: number; name: string; home: number; zr_home: number | null; desk: number; zr_desk: number | null }[];
}

export class ApiError extends Error {
  status: number;
  data: { code?: string; prices?: Record<string, number>; hubs?: CarrierHub[] };
  constructor(status: number, message: string, data: ApiError['data'] = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api<T = any>(path: string, opts?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts?.headers) Object.assign(headers, opts.headers as Record<string, string>);

  // Seule l'administration a besoin d'une session (et de charger Supabase).
  if (window.location.pathname.startsWith('/admin')) {
    try {
      const { default: supabase } = await import('./supabase');
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    } catch { /* sans session, l'API répondra 403 */ }
  }

  if (opts?.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(path, { ...opts, headers });
  } catch {
    throw new ApiError(0, 'Connexion impossible. Vérifiez votre réseau puis réessayez.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (data?.code === 'MFA_REQUIRED') window.dispatchEvent(new Event('mfa-required')); // voir AdminRoute
    throw new ApiError(res.status, data?.error || `Une erreur est survenue (${res.status}). Veuillez réessayer.`, data);
  }
  return res.json();
}

// Lectures publiques de la boutique : gardées une minute en mémoire (retour en arrière et
// changement de page instantanés). L'administration lit toujours des données fraîches.
const memory = new Map<string, { at: number; data: Promise<unknown> }>();

declare global { interface Window { __early?: Record<string, Promise<Response>> } }

function catalog<T>(path: string): Promise<T> {
  if (window.location.pathname.startsWith('/admin')) return api<T>(`${path}&fresh=1`);
  const hit = memory.get(path);
  if (hit && Date.now() - hit.at < 60_000) return hit.data as Promise<T>;
  // index.html a déjà lancé la première requête, avant même le chargement de ce code.
  const early = window.__early?.[path];
  delete window.__early?.[path];
  const data = early
    ? early.then(r => (r.ok ? r.json() as Promise<T> : api<T>(path)), () => api<T>(path))
    : api<T>(path);
  memory.set(path, { at: Date.now(), data });
  data.catch(() => memory.delete(path));
  return data;
}

// Stock et prix ont pu changer après une commande.
export const forgetCatalog = () => memory.clear();

export function jbody(data: unknown) {
  return { body: JSON.stringify(data) };
}

// ==========================================
// 2. إدارة المستخدمين والعملاء (Users & Customers API)
// ==========================================

export const UsersAPI = {
  verifySession: () => api('/api/users?type=verify'),
  getCustomers: () => api<CustomerSummary[]>('/api/users?type=customer'),
  updateCustomer: (data: { phone: string; name?: string; is_blacklisted?: boolean; notes?: string }) =>
    api<Customer>('/api/users?type=customer', { method: 'PUT', ...jbody(data) }),
};

// ==========================================
// 3. رفع الملفات (Upload API)
// ==========================================

export const UploadAPI = {
  uploadImage: (fileName: string, fileBase64: string, contentType: string = 'image/jpeg') => 
    api<{ url: string; path: string }>('/api/upload', { method: 'POST', ...jbody({ fileName, fileBase64, contentType }) }),
  pendingImages: () => api<{ urls: string[] }>('/api/upload?type=convert'),
  convertImage: (url: string) =>
    api<{ url: string; before: number; after: number }>('/api/upload?type=convert', { method: 'POST', ...jbody({ url }) }),
  unusedImages: () => api<{ files: { name: string; size: number }[] }>('/api/upload?type=unused'),
  deleteUnused: (names: string[]) =>
    api<{ deleted: number }>('/api/upload?type=unused', { method: 'POST', ...jbody({ names }) })
};

// ==========================================
// 4. إدارة الكتالوج والمنتجات (Products API)
// ==========================================

export const ProductsAPI = {
  // المنتجات (Products)[cite: 7]
  getProducts: (filters?: { category?: string; featured?: boolean }) => {
    const params = new URLSearchParams({ type: 'product' });
    if (filters?.category) params.append('cat', filters.category);
    if (filters?.featured) params.append('featured', 'true');
    return catalog<Product[]>(`/api/products?${params.toString()}`);
  },
  getProductById: (id: string | number) => 
    catalog<{ product: Product; variants: ProductVariant[] }>(`/api/products?type=product&id=${id}`), //[cite: 7]
  
  createProduct: (data: Partial<Product>) => 
    api<Product>('/api/products?type=product', { method: 'POST', ...jbody(data) }), //[cite: 7]
  
  updateProduct: (data: Partial<Product> & { id: number }) => 
    api<Product>('/api/products?type=product', { method: 'PUT', ...jbody(data) }), //[cite: 7]
  
  deleteProduct: (id: string | number) => 
    api<{ ok: boolean }>(`/api/products?type=product&id=${id}`, { method: 'DELETE' }),

  // التصنيفات (Categories)[cite: 7]
  getCategories: () => catalog<Category[]>('/api/products?type=category'),

  // المتغيرات (Variants)[cite: 7]
  getVariants: (productId: string | number) => 
    api<ProductVariant[]>(`/api/products?type=variant&product_id=${productId}`),
  
  updateVariants: (productId: string | number, variants: (Omit<ProductVariant, 'id' | 'sizes'> & { id?: number; sizes: { size: string; stock: number; was?: number }[] })[]) => 
    api<ProductVariant[]>('/api/products?type=variant', { method: 'PUT', ...jbody({ product_id: productId, variants }) }),
  
  // المخزون (Inventory)
  getInventory: () => api<{ products: InventoryProduct[]; logs: StockLog[] }>('/api/products?type=inventory'),
  // `expected` : stock affiché ; refusé si une vente l'a changé entre-temps.
  updateStock: (variant_id: number, size: string, stock: number, expected: number) =>
    api<{ ok: boolean; stock: number }>('/api/products?type=inventory', { method: 'PUT', ...jbody({ variant_id, size, stock, expected }) }),
};

// ==========================================
// 5. الطلبات والشحن (Orders API)
// ==========================================

export const OrdersAPI = {
  // الولايات (Wilayas)[cite: 7]
  getWilayas: (fresh = false) => (fresh ? api<Wilaya[]>('/api/orders?type=wilayas&fresh=1') : catalog<Wilaya[]>('/api/orders?type=wilayas')),

  // البلديات (Communes) — مرتبطة بالولاية المختارة
  getCommunes: (wilayaId: string | number) =>
    api<Commune[]>(`/api/orders?type=communes&wilaya_id=${wilayaId}`),

  // الطلبات (Orders)[cite: 7]
  getOrders: () => api<Order[]>('/api/orders?type=order'),
  getEvents: (id: number) => api<AdminEvent[]>(`/api/orders?type=events&order_id=${id}`),
  addCall: (order_id: number, result: string) => api<Order>('/api/orders?type=event', { method: 'POST', ...jbody({ order_id, action: 'call', result }) }),
  addNote: (order_id: number, text: string) => api<Order>('/api/orders?type=event', { method: 'POST', ...jbody({ order_id, action: 'note', text }) }),
  createManual: (data: OrderDraft) => api<{ id: number }>('/api/orders?type=manual', { method: 'POST', ...jbody(data) }),
  editOrder: (data: OrderDraft & { id: number; rev?: number }) => api<Order>('/api/orders?type=edit', { method: 'PUT', ...jbody(data) }),
  updateWilaya: (id: number, home: number, desk: number) => api<Wilaya>('/api/orders?type=wilaya', { method: 'PUT', ...jbody({ id, home, desk }) }),
  
  createOrder: (data: {
    customer_name: string;
    phone: string;
    address: string;
    city: string;
    commune_id?: number | null;
    items: CartItem[];
    wilaya_id: number;
    wilaya_name: string;
    delivery_type: 'home' | 'desk';
    payment_method?: string;
    shipping_price?: number; // prix vu par le client
    promo?: Promo;
  }) => api<{ id: number; phone: string; total: number }>('/api/orders?type=order', { method: 'POST', ...jbody(data) }),

  // Suivi client : numéro de commande + téléphone
  trackOrder: (id: number, phone: string) =>
    api<TrackedOrder>('/api/orders?type=track', { method: 'POST', ...jbody({ id, phone }) }),

  updateOrderStatus: (id: string | number, status: string) => 
    api<Order>('/api/orders?type=order', { method: 'PUT', ...jbody({ id, status }) }), //[cite: 7]

  // عمليات متقدمة (Advanced Order Actions)
  mergeOrders: (primary_id: string | number, secondary_ids: (string | number)[]) => 
    api<{ primary: Order; merged_count: number }>('/api/orders?type=merge', { method: 'POST', ...jbody({ primary_id, secondary_ids }) }), //[cite: 7]
  
  // الشحن عبر ZR Express
  createShippingParcel: (order_id: string | number, hub_id?: string) =>
    api<{ tracking_number: string; note: string | null }>('/api/orders?type=shipping', { method: 'POST', ...jbody({ order_id, hub_id }) }),
  getLabel: (order_id: number) => api<{ url: string }>('/api/orders?type=label', { method: 'POST', ...jbody({ order_id }) }),
  syncCommunes: (counts: { rename: number; remove: number; add: number }) => api<{ rename: number; remove: number; add: number; kept: string[] }>('/api/orders?type=communes-sync', { method: 'POST', ...jbody(counts) }),
  checkCarrier: () => api<CarrierCheck>('/api/orders?type=carrier-check', { method: 'POST', ...jbody({}) })
};

// ==========================================
// 6. إحصائيات النظام (System API)
// ==========================================

export const ShopAPI = {
  getSettings: (fresh = false) => (fresh ? api<ShopSettings>('/api/shop?type=settings&fresh=1') : catalog<ShopSettings>('/api/shop?type=settings')),
  getReviews: (productId: number) => catalog<Review[]>(`/api/shop?type=reviews&product_id=${productId}`),
  checkPromo: (code: string) => api<Promo>('/api/shop?type=promo', { method: 'POST', ...jbody({ code }) }),
  addReview: (data: { order_id: number; phone: string; product_id: number; rating: number; name: string; text: string }) =>
    api('/api/shop?type=review', { method: 'POST', ...jbody(data) }),
  manage: () => api<{ settings: ManagedSettings; reviews: AdminReview[] }>('/api/shop?type=manage'),
  saveSettings: (data: ManagedSettings) => api<ManagedSettings>('/api/shop?type=settings', { method: 'PUT', ...jbody(data) }),
  showReview: (id: number, approved: boolean) => api('/api/shop?type=review', { method: 'PUT', ...jbody({ id, approved }) }),
  deleteReview: (id: number) => api(`/api/shop?type=review&id=${id}`, { method: 'DELETE' }),
};

export interface AssistantForm { path: string; name: string; color: string; size: string; price: number; image: string }
export interface AssistantPhoto { path: string; name: string; color: string; price: number; old_price: number | null; image: string }
export interface AssistantReply { reply: string; form: AssistantForm | null; photos: AssistantPhoto[]; note: string; human: boolean; cost: number }
export const AssistantAPI = {
  status: () => api<{ gemini: boolean; claude: boolean }>('/api/assistant'),
  ask: (model: string, messages: { role: 'user' | 'assistant'; content: string }[]) =>
    api<AssistantReply>('/api/assistant', { method: 'POST', ...jbody({ model, messages }) }),
  photo: (model: string, photo: string) => api<{ note: string; cost: number }>('/api/assistant', { method: 'POST', ...jbody({ model, photo }) }),
};

export interface MessengerStatus {
  ready: boolean; on: boolean; page?: string | null; manual?: boolean; model?: string | null; webhook?: string; word?: string;
  chats?: { id: string; needs_human: boolean; paused: boolean; updated_at: string; last: string }[];
}
export type BotChannel = 'messenger' | 'instagram';
export const MessengerAPI = {
  status: (channel: BotChannel) => api<MessengerStatus>(`/api/assistant?type=${channel}`),
  act: (channel: BotChannel, body: { action: 'on' | 'off' | 'resume' | 'delete'; model?: string; chat?: string }) =>
    api<MessengerStatus>(`/api/assistant?type=${channel}`, { method: 'POST', ...jbody(body) }),
};

export const SystemAPI = {
  getStats: (days: number) => api<Stats>(`/api/system?type=stats&days=${days}`),
  getPending: () => api<{ pending: number }>('/api/system?type=pending'),
  getEvents: () => api<AdminEvent[]>('/api/system?type=events'),
  getTelegram: () => api<TelegramStatus>('/api/system?type=telegram'),
  telegram: (action: 'link' | 'test' | 'off', lang?: string) => api('/api/system?type=telegram', { method: 'POST', ...jbody({ action, lang }) }),
  logSecurity: (action: 'login' | 'password' | 'mfa_on' | 'mfa_off') => api('/api/system?type=security', { method: 'POST', ...jbody({ action }) }),
};
