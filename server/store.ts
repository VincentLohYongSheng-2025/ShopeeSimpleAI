import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID } from 'node:crypto';
import { cartKey, categories, deliveryMethods, methods, regions } from '../src/domain.ts';
import type { Address, Basket, CartLine, Delivery, Item, Order, Payment, Product, Profile, Status } from '../src/domain.ts';
import { catalogue } from './catalogue.ts';
import { price, vouchers } from './pricing.ts';
import type { PricingContext, Voucher } from './pricing.ts';

export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
export const demoAddress: Address = {
  name: 'Alex Tan', street: '12 Jalan Damai, Taman Sentosa', postcode: '50450', city: 'Kuala Lumpur',
  state: 'Kuala Lumpur', region: 'Peninsular Malaysia',
};
export const states = ['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan',
  'Pahang', 'Penang', 'Perak', 'Perlis', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'];
export const events = [
  'search_initiated', 'search_completed', 'intent_recognised', 'clarification_requested', 'product_viewed',
  'comparison_opened', 'cart_added', 'checkout_started', 'checkout_completed', 'navigation_backtracked',
  'tracking_accessed', 'orders_viewed', 'order_confirmation_viewed', 'task_started', 'task_completed',
] as const;

const schema = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sellers(id TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY, category TEXT REFERENCES categories(id), seller TEXT REFERENCES sellers(id), payload TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS skus(id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), price INTEGER NOT NULL CHECK(price >= 0), stock INTEGER NOT NULL CHECK(stock >= 0));
  CREATE TABLE IF NOT EXISTS vouchers(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS addresses(user_id TEXT PRIMARY KEY REFERENCES users(id), payload TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS cart_items(user_id TEXT REFERENCES users(id), sku_id TEXT REFERENCES skus(id), quantity INTEGER CHECK(quantity > 0), PRIMARY KEY(user_id, sku_id));
  CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), nonce TEXT, status TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(user_id, nonce));
  CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS order_items(order_id TEXT REFERENCES orders(id), sku_id TEXT REFERENCES skus(id), quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL, PRIMARY KEY(order_id, sku_id));
  CREATE TABLE IF NOT EXISTS order_events(id INTEGER PRIMARY KEY, order_id TEXT REFERENCES orders(id), status TEXT NOT NULL, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS payments(order_id TEXT PRIMARY KEY REFERENCES orders(id), method TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS analytics(id INTEGER PRIMARY KEY, user_id TEXT REFERENCES users(id), name TEXT NOT NULL, duration_ms INTEGER, interactions INTEGER, at TEXT NOT NULL);
`;
const parsePayload = <T,>(row: unknown) => JSON.parse((row as { payload: string }).payload) as T;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isoNow = () => new Date().toISOString();
const textField = (value: unknown, max: number) => typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : '';

export function validateAddress(input: unknown): Address {
  if (!isRecord(input)) throw new UserError('Enter a delivery address.');
  const name = textField(input.name, 80), street = textField(input.street, 180);
  const postcode = textField(input.postcode, 5), city = textField(input.city, 80), state = textField(input.state, 40);
  if (!name || !street || !city || !/^\d{5}$/.test(postcode) || !states.includes(state)) {
    throw new UserError('Enter a valid Malaysian address and five-digit postcode.');
  }
  return { name, street, postcode, city, state, region: ['Sabah', 'Sarawak', 'Labuan'].includes(state) ? 'East Malaysia' : 'Peninsular Malaysia' };
}

export function validateContext(input: unknown): PricingContext {
  if (!isRecord(input)) return {};
  const context: PricingContext = {};
  if (input.region !== undefined) {
    if (!regions.some(value => value === input.region)) throw new UserError('Select a valid delivery region.');
    context.region = input.region as PricingContext['region'];
  }
  if (input.payment !== undefined) {
    if (!methods.some(value => value === input.payment)) throw new UserError('Select a valid demo payment method.');
    context.payment = input.payment as Payment;
  }
  if (input.delivery !== undefined) {
    if (!deliveryMethods.some(value => value === input.delivery)) throw new UserError('Select a valid delivery method.');
    context.delivery = input.delivery as Delivery;
  }
  return context;
}

export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(schema);
  db.exec('PRAGMA busy_timeout = 5000');
  const transaction = <T,>(callback: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = callback();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  transaction(() => {
    const addCategory = db.prepare('INSERT OR IGNORE INTO categories VALUES(?,?)');
    const addSeller = db.prepare('INSERT OR IGNORE INTO sellers VALUES(?)');
    const addProduct = db.prepare('INSERT OR REPLACE INTO products VALUES(?,?,?,?)');
    const addSku = db.prepare('INSERT OR REPLACE INTO skus VALUES(?,?,?,?)');
    const addVoucher = db.prepare('INSERT OR REPLACE INTO vouchers VALUES(?,?)');
    for (const rule of vouchers) addVoucher.run(rule.id, JSON.stringify(rule));
    for (const product of catalogue) {
      addCategory.run(product.category, categories[product.category]);
      addSeller.run(product.seller);
      addProduct.run(product.id, product.category, product.seller, JSON.stringify(product));
      for (const sku of product.skus) addSku.run(sku.id, product.id, sku.price, sku.stock);
    }
  });

  function purchased(user?: string) {
    if (!user) return new Map<string, number>();
    const rows = db.prepare(`SELECT sku_id, sum(quantity) AS bought FROM order_items
      JOIN orders ON orders.id = order_items.order_id WHERE orders.user_id = ? AND orders.nonce IS NOT NULL
      AND orders.status != 'Cancelled' GROUP BY sku_id`).all(user);
    return new Map(rows.map(row => [String(row.sku_id), Number(row.bought)]));
  }

  function withStock(product: Product, sold: Map<string, number>): Product {
    return { ...product, skus: product.skus.map(sku => ({ ...sku, stock: Math.max(0, sku.stock - (sold.get(sku.id) ?? 0)) })) };
  }

  function products(user?: string): Product[] {
    const sold = purchased(user);
    return db.prepare('SELECT payload FROM products ORDER BY rowid').all().map(row => withStock(parsePayload<Product>(row), sold));
  }
  function quote(items: Item[], context?: PricingContext) {
    const rules = db.prepare('SELECT payload FROM vouchers ORDER BY rowid').all().map(parsePayload<Voucher>);
    return price(items, context, rules);
  }
  function resolve(lines: CartLine[], user?: string): Item[] {
    const sold = purchased(user);
    return lines.map(line => {
      const row = db.prepare('SELECT products.payload FROM products JOIN skus ON products.id = skus.product_id WHERE skus.id = ?').get(line.skuId);
      if (!row) throw new UserError('This variation is unavailable.', 404);
      const product = withStock(parsePayload<Product>(row), sold);
      const sku = product.skus.find(value => value.id === line.skuId)!;
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 20 || line.quantity > sku.stock) {
        throw new UserError(sku.stock === 0 ? 'This variation is out of stock.' : 'Only ' + Math.min(sku.stock, 20) + ' units are available for this variation.', 409);
      }
      return { ...line, product, sku };
    });
  }

  function insertOrder(user: string, order: Order, nonce: string | null) {
    db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?)').run(order.id, user, nonce, order.status, JSON.stringify(order), order.createdAt);
    const addLine = db.prepare('INSERT INTO order_items VALUES(?,?,?,?)');
    order.items.forEach(item => addLine.run(order.id, item.skuId, item.quantity, item.sku.price));
    const addEvent = db.prepare('INSERT INTO order_events(order_id,status,at) VALUES(?,?,?)');
    order.events.forEach(event => addEvent.run(order.id, event.status, event.at));
    db.prepare('INSERT INTO payments VALUES(?,?,?,?)').run(order.id, order.payment, order.quote.total, 'Simulated');
  }

  function session(cookie?: string): { id: string; fresh: boolean } {
    if (cookie && /^[a-f0-9]{64}$/.test(cookie) && db.prepare('SELECT id FROM users WHERE id = ?').get(cookie)) {
      return { id: cookie, fresh: false };
    }
    const id = randomBytes(32).toString('hex');
    const now = Date.now();
    transaction(() => {
      db.prepare('INSERT INTO users VALUES(?,?,?)').run(id, demoAddress.name, isoNow());
      db.prepare('INSERT INTO addresses VALUES(?,?)').run(id, JSON.stringify(demoAddress));
      const seeded: { skuId: string; status: Status; days: number }[] = [
        { skuId: 'daypack-canvas-1', status: 'Shipped', days: 2 },
        { skuId: 'morning-mug-1', status: 'Delivered', days: 5 },
        { skuId: 'sip-bottle-1', status: 'Confirmed', days: 3 },
      ];
      for (const item of seeded) {
        const createdAt = new Date(now - item.days * 86_400_000).toISOString();
        const history: Order['events'] = [{ status: 'Confirmed', at: createdAt }];
        if (item.status !== 'Confirmed') history.push({ status: 'Shipped', at: new Date(Date.parse(createdAt) + 86_400_000).toISOString() });
        if (item.status === 'Delivered') history.push({ status: 'Delivered', at: new Date(Date.parse(createdAt) + 3 * 86_400_000).toISOString() });
        const items = resolve([{ skuId: item.skuId, quantity: 1 }]);
        const payment = 'Demo card', delivery = 'Standard delivery';
        insertOrder(id, { id: newOrderId(), items, quote: price(items, { region: demoAddress.region, payment, delivery }),
          address: demoAddress, payment, delivery, status: item.status, createdAt, events: history }, null);
      }
    });
    return { id, fresh: true };
  }

  function profile(user: string): Profile {
    const row = db.prepare('SELECT name,payload FROM users JOIN addresses ON users.id = addresses.user_id WHERE users.id = ?').get(user);
    return { name: String(row?.name ?? ''), address: row ? parsePayload<Address>(row) : demoAddress };
  }

  function updateProfile(user: string, input: unknown): Profile {
    if (!isRecord(input)) throw new UserError('Enter your profile details.');
    const name = textField(input.name, 80);
    if (!name) throw new UserError('Enter a name for the demo profile.');
    const address = validateAddress(input.address);
    transaction(() => {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user);
      db.prepare('UPDATE addresses SET payload = ? WHERE user_id = ?').run(JSON.stringify(address), user);
    });
    return { name, address };
  }

  function basket(user: string, context?: PricingContext): Basket {
    const lines = db.prepare('SELECT sku_id AS skuId, quantity FROM cart_items WHERE user_id = ? ORDER BY rowid').all(user) as CartLine[];
    const items = resolve(lines, user);
    return { items, quote: quote(items, context) };
  }

  function changeCart(user: string, input: unknown): Basket {
    if (!isRecord(input) || typeof input.skuId !== 'string' || typeof input.quantity !== 'number'
      || !Number.isSafeInteger(input.quantity) || input.quantity < 0 || input.quantity > 20
      || (input.operation !== 'add' && input.operation !== 'set')) throw new UserError('Enter a valid variation and quantity.');
    const { skuId, quantity, operation } = input;
    return transaction(() => {
      const existing = Number(db.prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND sku_id = ?').get(user, skuId)?.quantity ?? 0);
      const next = operation === 'add' ? existing + quantity : quantity;
      if (next === 0) db.prepare('DELETE FROM cart_items WHERE user_id = ? AND sku_id = ?').run(user, skuId);
      else {
        resolve([{ skuId, quantity: next }], user);
        db.prepare('INSERT INTO cart_items VALUES(?,?,?) ON CONFLICT(user_id,sku_id) DO UPDATE SET quantity = excluded.quantity').run(user, skuId, next);
      }
      return basket(user);
    });
  }

  function createOrder(user: string, input: unknown): Order {
    if (!isRecord(input) || typeof input.nonce !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.nonce)) {
      throw new UserError('Checkout has expired. Reopen checkout and try again.');
    }
    const nonce = input.nonce;
    return transaction(() => {
      const prior = db.prepare('SELECT payload FROM orders WHERE user_id = ? AND nonce = ?').get(user, nonce);
      if (prior) return parsePayload<Order>(prior);
      const address = validateAddress(input.address);
      const { payment, delivery } = validateContext(input);
      if (!payment || !delivery) throw new UserError('Select a delivery and demo payment method.');
      const { items, quote } = basket(user, { region: address.region, payment, delivery });
      if (!items.length) throw new UserError('Add an item before checking out.');
      if (input.total !== quote.total || input.cartKey !== cartKey(items)) {
        throw new UserError('Your cart or total changed. Review the updated checkout before placing the order.', 409);
      }
      const createdAt = isoNow();
      const order: Order = { id: newOrderId(), items, quote, address, delivery, payment, createdAt, status: 'Confirmed', events: [{ status: 'Confirmed', at: createdAt }] };
      insertOrder(user, order, nonce);
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user);
      return order;
    });
  }

  const orders = (user: string): Order[] =>
    db.prepare('SELECT payload FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(user).map(parsePayload<Order>);
  function order(user: string, id: string): Order {
    const row = db.prepare('SELECT payload FROM orders WHERE user_id = ? AND id = ?').get(user, id.toUpperCase());
    if (!row) throw new UserError('We could not find this order in your account.', 404);
    return parsePayload<Order>(row);
  }

  function requestSupport(user: string, id: string, action: unknown): Order {
    return transaction(() => {
      const existing = order(user, id);
      const next: Status | undefined = action === 'cancel' && existing.status === 'Confirmed' ? 'Cancelled'
        : action === 'return' && existing.status === 'Delivered' ? 'Return requested' : undefined;
      if (!next) throw new UserError('This action is unavailable for the current order status.', 409);
      const at = isoNow();
      const updated: Order = { ...existing, status: next, events: [...existing.events, { status: next, at }] };
      db.prepare('UPDATE orders SET status = ?, payload = ? WHERE id = ? AND user_id = ?').run(next, JSON.stringify(updated), existing.id, user);
      db.prepare('INSERT INTO order_events(order_id,status,at) VALUES(?,?,?)').run(existing.id, next, at);
      return updated;
    });
  }

  function log(user: string, input: unknown) {
    if (!isRecord(input) || !events.some(name => name === input.name)) return;
    const count = (value: unknown, max: number) =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
    db.prepare('INSERT INTO analytics(user_id,name,duration_ms,interactions,at) VALUES(?,?,?,?,?)')
      .run(user, String(input.name), count(input.duration, 86_400_000), count(input.interactions, 10000), isoNow());
  }
  const analytics = (user: string) => db.prepare('SELECT name, duration_ms, interactions, at FROM analytics WHERE user_id = ? ORDER BY id').all(user);
  return { products, resolve, quote, session, profile, updateProfile, basket, changeCart, createOrder, orders, order, requestSupport,
    log, analytics, close: () => db.close() };
}

function newOrderId() { return 'SS-' + randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(); }
