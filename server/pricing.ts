import type { Delivery, Discount, Item, Payment, Quote, Region } from '../src/domain.ts';

export type PricingContext = { region?: Region; payment?: Payment; delivery?: Delivery };
export type Voucher = {
  id: string; label: string; group: string; minimum: number; fixed?: number; rate?: number; cap?: number;
  seller?: string; payment?: Payment; incompatible?: string[];
};

export const vouchers: Voucher[] = [
  { id: 'sound5', label: 'Soundcraft seller savings', group: 'seller', seller: 'Soundcraft MY', minimum: 8000, fixed: 500 },
  { id: 'forma8', label: 'Forma seller savings', group: 'seller', seller: 'Forma Home', minimum: 12000, rate: 8, cap: 1600 },
  { id: 'save5', label: 'ShopSimple savings', group: 'platform', minimum: 7500, fixed: 500 },
  { id: 'save10', label: 'ShopSimple 10% savings', group: 'platform', minimum: 10000, rate: 10, cap: 2000, incompatible: ['ship5'] },
  { id: 'card15', label: 'Demo card savings', group: 'platform', minimum: 20000, fixed: 1500, payment: 'Demo card' },
  { id: 'ship5', label: 'Delivery savings', group: 'shipping', minimum: 10000, fixed: 500 },
];

export function price(items: Item[], context: PricingContext = {}, rules = vouchers): Quote {
  const subtotal = items.reduce((sum, item) => sum + item.sku.price * item.quantity, 0);
  const shipping = items.length ? (context.region === 'East Malaysia' ? 1200 : 500) + (context.delivery === 'Express delivery' ? 600 : 0) : 0;
  const eligible = rules.flatMap(rule => {
    if (rule.payment && rule.payment !== context.payment) return [];
    const spend = rule.seller
      ? items.filter(item => item.product.seller === rule.seller).reduce((sum, item) => sum + item.sku.price * item.quantity, 0)
      : subtotal;
    if (spend < rule.minimum) return [];
    const available = rule.group === 'shipping' ? shipping : spend;
    const discount = Math.min(available, rule.cap ?? available, rule.fixed ?? Math.floor(spend * (rule.rate ?? 0) / 100));
    return discount > 0 ? [{ rule, discount }] : [];
  });
  let best: Discount[] = [];
  let bestSavings = 0;
  function findBest(index: number, current: typeof eligible, savings: number) {
    if (index === eligible.length) {
      if (savings > bestSavings) {
        best = current.map(({ rule, discount }) => ({ id: rule.id, label: rule.label, amount: discount }));
        bestSavings = savings;
      }
      return;
    }
    const candidate = eligible[index];
    findBest(index + 1, current, savings);
    const fits = current.every(({ rule }) =>
      !(rule.group === candidate.rule.group && (rule.group !== 'seller' || rule.seller === candidate.rule.seller))
      && !rule.incompatible?.includes(candidate.rule.id) && !candidate.rule.incompatible?.includes(rule.id));
    const productSavings = current.filter(x => x.rule.group !== 'shipping').reduce((sum, x) => sum + x.discount, 0);
    if (fits && (candidate.rule.group === 'shipping' || productSavings + candidate.discount <= subtotal)) {
      findBest(index + 1, [...current, candidate], savings + candidate.discount);
    }
  }
  findBest(0, [], 0);
  return { subtotal, shipping, discounts: best, total: subtotal + shipping - bestSavings, estimated: !context.region || !context.payment };
}
