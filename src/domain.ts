export const categories = {
  electronics: 'Electronics',
  fashion: 'Fashion & footwear',
  home: 'Home & living',
} as const;

export type Category = keyof typeof categories;
export type Kind = 'headphones' | 'shoes' | 'lamp' | 'bag' | 'laptop' | 'earbuds' | 'chair' | 'bottle' | 'mug' | 'speaker' | 'shirt' | 'basket';
export type Sku = { id: string; name: string; price: number; stock: number; accessory?: boolean; image?: string };
export type Review = { author: string; rating: number; text: string; date: string };
export type Product = {
  id: string; name: string; category: Category; kind: Kind; seller: string;
  image: string; specs: Record<string, string>; tags: string[];
  benefit: string; tradeoff: string; rating: number; reviews: Review[]; skus: Sku[];
};
export type CartLine = { skuId: string; quantity: number };
export type Item = CartLine & { product: Product; sku: Sku };
export const regions = ['Peninsular Malaysia', 'East Malaysia'] as const;
export type Region = typeof regions[number];
export const methods = ['Demo card', 'Cash on delivery'] as const;
export type Payment = typeof methods[number];
export const deliveryMethods = ['Standard delivery', 'Express delivery'] as const;
export type Delivery = typeof deliveryMethods[number];
export type Address = { name: string; street: string; postcode: string; city: string; state: string; region: Region };
export type Profile = { name: string; address: Address };
export type Discount = { id: string; label: string; amount: number };
export type Quote = { subtotal: number; shipping: number; discounts: Discount[]; total: number; estimated: boolean };
export type Status = 'Confirmed' | 'Shipped' | 'Delivered' | 'Cancelled' | 'Return requested';
export type Order = {
  id: string; items: Item[]; quote: Quote; address: Address; payment: Payment; delivery: Delivery;
  status: Status; createdAt: string; events: { status: Status; at: string }[];
};
export type Basket = { items: Item[]; quote: Quote };
export type Filters = {
  query?: string; category?: Category; kind?: Kind; budget?: number;
  purpose?: string; requirements?: string[]; preferences?: string[];
  sort?: 'recommended' | 'price-asc' | 'price-desc' | 'rating';
};
export type Match = { product: Product; sku: Sku; reasons: string[]; missing: string[]; reviewSummary: string };
export const actions = ['SEARCH_PRODUCTS', 'APPLY_FILTERS', 'COMPARE_PRODUCTS', 'VIEW_PRODUCT', 'VIEW_CART', 'VIEW_ORDERS', 'TRACK_ORDER', 'START_RETURN_REQUEST', 'OPEN_HELP', 'CLARIFY'] as const;
export type Intent = { action: typeof actions[number]; filters?: Filters; question?: string; productId?: string; ids?: string[]; orderId?: string };
export const money = (sen: number) => 'RM' + (sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dateLabel = (date: string) => new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(date));
export const principalSku = (product: Product) =>
  product.skus.filter(sku => !sku.accessory && sku.stock > 0).sort((a, b) => a.price - b.price)[0];

export function cartKey(items: CartLine[]) {
  return items.map(item => item.skuId + ':' + item.quantity).sort().join('|');
}
