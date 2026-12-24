export interface Category {
  id: number;
  name: string;
  slug: string;
  image: string;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  price: number;
  discount: number;
  status: 'active' | 'draft';
  featured: boolean;
  created_at: string;
  cover_image?: string;
  colors?: { hex: string; name: string; type: string }[];
  in_stock?: boolean;
  sizes?: string[];
}

export interface SizeStock {
  size: string;
  stock: number;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  color_name: string;
  color_hex: string;
  color_type: 'primary' | 'other';
  is_default: boolean;
  images: string[];
  sizes: SizeStock[];
  created_at?: string;
}

export interface CartItem {
  key: string;
  productId: number;
  variantId: number;
  name: string;
  colorName: string;
  colorHex: string;
  size: string;
  qty: number;
  price: number;
  image: string;
  promo?: string; // code appliqué au prix (commandes)
  maxQty?: number; // stock connu au moment de l'ajout
}

export interface Wilaya {
  id: number;
  name: string;
  home_shipping_price: number;
  desk_shipping_price: number;
}

export interface Commune {
  id: number;
  wilaya_id: number;
  name: string;
  name_ar?: string | null;
  daira_name?: string | null;
}

export interface OrderShipping {
  id: number;
  order_id: number;
  wilaya_id: number;
  wilaya_name: string;
  delivery_type: 'home' | 'desk';
  shipping_price: number;
  created_at: string;
}

export interface Customer {
  id: number;
  phone: string;
  name: string | null;
  is_blacklisted: boolean;
  notes: string | null;
  created_at: string;
}

export interface Order {
  id: number;
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  commune_id?: number | null;
  total: number;
  payment_method: string;
  status: string;
  items: CartItem[];
  created_at: string;
  shipping?: OrderShipping | null;
  is_blacklisted?: boolean;
  tracking_number?: string | null;
  tracking_is_fake?: boolean;
  rev?: number;
  calls?: number;
  last_call?: { result: string; at: string } | null;
  note?: string | null;
}

// Réponse du suivi public : aucune donnée personnelle
export interface TrackedOrder {
  id: number;
  status: string;
  created_at: string;
  total: number;
  city: string;
  reviewed?: number[]; // produits déjà notés
  items: Pick<CartItem, 'productId' | 'name' | 'colorName' | 'size' | 'qty' | 'price' | 'image'>[];
  delivery_type: 'home' | 'desk' | null;
  shipping_price: number;
  tracking_number: string | null;
}

export interface Promo { code: string; percent: number }
export interface ShopSettings { free_from: number; meta_pixel: string; tiktok_pixel: string; promo: boolean }
export interface Review { id: number; name: string; rating: number; text: string; created_at: string }

export const SHOE_SIZES = ['36', '37', '38', '39', '40', '41'];
export const BAG_SIZES = ['Unique'];

// --- Administration ---

export interface ManagedSettings { free_from: number; meta_pixel: string; tiktok_pixel: string; promo_on: boolean; promos: (Promo & { until: string })[] }
export interface AdminReview extends Review { product_id: number; order_id: number; approved: boolean; product_name: string }

export interface OrderDraft {
  customer_name: string;
  phone: string;
  address: string;
  wilaya_id: number;
  commune_id: number;
  delivery_type: 'home' | 'desk';
  items: { productId: number; variantId: number; size: string; qty: number; price: number }[];
}

export interface CustomerSummary {
  phone: string;
  name: string | null;
  is_blacklisted: boolean;
  notes: string | null;
  created_at: string | null;
  city: string | null;
  last_order: string | null;
  spent: number;
  orders: { id: number; status: string; total: number; created_at: string }[];
}

export interface InventoryProduct {
  id: number;
  name: string;
  category_name: string | null;
  cover_image: string | null;
  price: number;
  discount: number;
  status: 'active' | 'draft';
  variants: { id: number; color_name: string; color_hex: string; sizes: SizeStock[]; images: string[] }[];
}

export interface StockLog {
  id: number;
  product_name: string;
  color_name: string;
  size: string;
  old_stock: number;
  new_stock: number;
  change_type: string;
  created_at: string;
}

export interface AdminEvent {
  id: number;
  actor: string;
  action: string;
  order_id: number | null;
  target: string;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface PeriodSummary {
  orders: number; sales: number; collected: number; delivered: number; returned: number; cancelled: number;
  basket: number; confirm_rate: number | null; delivery_rate: number | null;
}

export interface Stats {
  days: number;
  products: number;
  period: PeriodSummary;
  previous: PeriodSummary;
  open: { pending: number; confirmed: number; shipped: number };
  todo: { late_pending: number; stuck_shipped: number; out_of_stock: number };
  series: { from: string; to: string; sales: number; orders: number }[];
  top_products: { name: string; image: string | null; qty: number; sales: number }[];
  top_wilayas: { id: number; name: string; orders: number }[];
  low_stock: { id: number; name: string; image: string | null; stock: number }[];
  recent_orders: { id: number; customer_name: string; city: string; total: number; status: string; created_at: string; pieces: number }[];
}
