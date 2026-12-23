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
  shipping_voucher_url?: string | null;
}

// Réponse du suivi public : aucune donnée personnelle
export interface TrackedOrder {
  id: number;
  status: string;
  created_at: string;
  total: number;
  city: string;
  items: Pick<CartItem, 'name' | 'colorName' | 'size' | 'qty' | 'price' | 'image'>[];
  delivery_type: 'home' | 'desk' | null;
  shipping_price: number;
  tracking_number: string | null;
}

export const SHOE_SIZES = ['36', '37', '38', '39', '40', '41'];
export const BAG_SIZES = ['Unique'];
