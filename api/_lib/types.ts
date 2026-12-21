// Shared domain types (used by the API and, as type-only imports, by the web app).

export type Lang = 'uz' | 'ru';
export type L10n = { uz: string; ru?: string };

export type OrderType = 'delivery' | 'pickup' | 'dinein';
export type PaymentMethod = 'cash' | 'click' | 'payme';
export type OrderStatus =
  | 'pending_payment'
  | 'new'
  | 'accepted'
  | 'cooking'
  | 'delivering'
  | 'ready'
  | 'done'
  | 'cancelled';
export type Badge = 'hit' | 'new' | 'spicy' | 'veg';

export interface OptionItem {
  id: string;
  name: L10n;
  price: number;
}

export interface OptionGroup {
  id: string;
  name: L10n;
  type: 'single' | 'multi';
  required: boolean;
  max?: number;
  options: OptionItem[];
}

export interface Category {
  id: number;
  name: L10n;
  emoji: string;
  sort: number;
  visible: boolean;
}

export interface Dish {
  id: number;
  categoryId: number | null;
  name: L10n;
  description: L10n;
  price: number;
  oldPrice: number | null;
  image: string | null;
  emoji: string;
  hue: number;
  weight: string;
  badges: Badge[];
  options: OptionGroup[];
  available: boolean;
  visible: boolean;
  sort: number;
  rating: number;
  ratingCount: number;
  sold: number;
}

export interface Banner {
  id: number;
  title: L10n;
  subtitle: L10n;
  emoji: string;
  hue: number;
  image: string | null;
  linkType: 'none' | 'category' | 'dish' | 'promo';
  linkValue: string;
  sort: number;
  active: boolean;
}

export interface Promo {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  firstOrderOnly: boolean;
  expiresAt: string | null;
  active: boolean;
  usedCount: number;
  description: L10n;
}

export interface TypeSettings {
  enabled: boolean;
  minOrder: number;
  eta: string;
}

export interface Settings {
  name: string;
  slogan: L10n;
  logo: string | null;
  accent: string;
  phone: string;
  address: L10n;
  mapUrl: string;
  hours: { open: string; close: string; daysOff: number[] };
  ordersPaused: boolean;
  delivery: TypeSettings & { fee: number; freeFrom: number };
  pickup: TypeSettings;
  dinein: TypeSettings;
  payments: { cash: boolean; click: boolean; payme: boolean };
  bonus: { enabled: boolean; percent: number; maxSpendPercent: number; welcome: number };
  socials: { instagram: string; telegram: string };
  notifyChatId: number | null;
  notifyChatTitle: string;
  adminLang: Lang;
}

/** Settings as sent to customers (no internal fields). */
export interface PublicSettings extends Omit<Settings, 'notifyChatId' | 'notifyChatTitle' | 'adminLang'> {
  online: { click: boolean; payme: boolean };
}

export interface Bootstrap {
  configured: boolean;
  bot: string | null;
  settings: PublicSettings;
  categories: Category[];
  dishes: Dish[];
  banners: Banner[];
  version: number;
}

export interface Address {
  text: string;
  entrance?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  lat?: number | null;
  lon?: number | null;
}

export interface Me {
  id: number;
  firstName: string;
  lastName: string;
  username: string;
  photoUrl: string;
  lang: Lang;
  phone: string;
  bonus: number;
  favorites: number[];
  addresses: Address[];
  isAdmin: boolean;
  isOwner: boolean;
  ordersCount: number;
  activeOrders: OrderSummary[];
  hasOrders: boolean;
}

export interface CartLine {
  dishId: number;
  qty: number;
  options: Record<string, string[]>;
}

export interface OrderItem {
  dishId: number;
  name: L10n;
  emoji: string;
  hue: number;
  image: string | null;
  price: number; // unit price incl. options
  qty: number;
  options: { group: L10n; name: L10n; price: number }[];
  total: number;
}

export interface Quote {
  items: OrderItem[];
  subtotal: number;
  discount: number;
  bonusUsed: number;
  bonusAvailable: number;
  deliveryFee: number;
  total: number;
  promo: { code: string; ok: boolean; message: string; discount: number } | null;
  minOrder: number;
  freeFrom: number;
  bonusEarn: number;
  problems: string[];
}

export interface OrderSummary {
  id: number;
  status: OrderStatus;
  type: OrderType;
  total: number;
  itemsCount: number;
  createdAt: string;
  title: string;
}

export interface Order {
  id: number;
  userId: number;
  status: OrderStatus;
  type: OrderType;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  bonusUsed: number;
  deliveryFee: number;
  total: number;
  promoCode: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: 'unpaid' | 'paid' | 'refund';
  customer: { name: string; phone: string; username?: string };
  address: Address | null;
  tableNo: string | null;
  comment: string;
  cutlery: number;
  scheduleAt: string | null;
  bonusEarned: number;
  rated: boolean;
  history: { status: OrderStatus; at: string; by?: string; note?: string }[];
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: number;
  dishId: number;
  orderId: number;
  userId: number;
  userName: string;
  rating: number;
  text: string;
  visible: boolean;
  createdAt: string;
  dishName?: L10n;
}

export interface StatsResponse {
  range: string;
  kpi: {
    revenue: number;
    orders: number;
    avg: number;
    customers: number;
    newCustomers: number;
    cancelled: number;
    prevRevenue: number;
    prevOrders: number;
  };
  series: { label: string; revenue: number; orders: number }[];
  top: { dishId: number; name: L10n; qty: number; revenue: number }[];
  payments: { method: string; count: number; revenue: number }[];
  types: { type: string; count: number }[];
  totals: { users: number; dishes: number; activeOrders: number; newOrders: number };
}
