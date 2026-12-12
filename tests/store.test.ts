import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cartKey } from '../src/domain.ts';
import { catalogue } from '../server/catalogue.ts';
import { classify, fallbackIntent, rankProducts, validateIntent } from '../server/intent.ts';
import { price } from '../server/pricing.ts';
import { demoAddress, openStore, validateAddress } from '../server/store.ts';

test('TruePrice excludes the RM2.90 accessory from headline prices and explains the RM84 estimate', () => {
  const store = openStore();
  try {
    const product = rankProducts(store.products(), { query: 'studysound h20' })[0];
    assert.equal(product.sku.price, 8900);
    const item = store.resolve([{ skuId: product.sku.id, quantity: 1 }]);
    assert.deepEqual(price(item, { region: 'Peninsular Malaysia' }), {
      subtotal: 8900, shipping: 500, total: 8400, estimated: true,
      discounts: [{ id: 'sound5', label: 'Soundcraft seller savings', amount: 500 },
        { id: 'save5', label: 'ShopSimple savings', amount: 500 }],
    });
    assert.equal(price(item, { region: 'East Malaysia', delivery: 'Express delivery' }).total, 9700);
    assert.equal(price(store.resolve([{ skuId: 'h20-cable', quantity: 1 }])).total, 790);
  } finally { store.close(); }
});

test('TruePrice finds the lowest-cost voucher combination within limits, stack and payment rules', () => {
  const store = openStore();
  try {
    const items = store.resolve([{ skuId: 'studysound-h20-1', quantity: 3 }, { skuId: 'align-mesh-1', quantity: 1 }]);
    const west = price(items, { region: 'Peninsular Malaysia', payment: 'Demo card' });
    assert.equal(west.estimated, false);
    assert.equal(west.subtotal, 49600);
    assert.equal(west.total, 46000);
    assert.deepEqual(new Set(west.discounts.map(discount => discount.id)), new Set(['sound5', 'forma8', 'card15', 'ship5']));
    const east = price(items, { region: 'East Malaysia', payment: 'Cash on delivery' });
    assert.equal(east.total, 46700);
    assert.deepEqual(new Set(east.discounts.map(d => d.id)), new Set(['sound5', 'forma8', 'save10']));
    const belowMinimum = price(store.resolve([{ skuId: 'studysound-lite-1', quantity: 1 }]));
    assert.deepEqual(belowMinimum.discounts, []);
  } finally { store.close(); }
});

test('intent extracts English and Malay requirements, asks only for missing product context', () => {
  const result = fallbackIntent('I need wireless headphones for studying below RM100.', catalogue);
  assert.equal(result.action, 'SEARCH_PRODUCTS');
  assert.equal(result.filters?.kind, 'headphones');
  assert.equal(result.filters?.category, 'electronics');
  assert.equal(result.filters?.budget, 10000);
  assert.equal(result.filters?.purpose, 'studying');
  assert.deepEqual(result.filters?.requirements, ['wireless']);
  assert.equal(fallbackIntent('Saya nak beli kasut bawah RM80.', catalogue).filters?.budget, 8000);
  assert.equal(fallbackIntent('Saya nak beli kasut bawah RM80.', catalogue).filters?.kind, 'shoes');
  assert.equal(fallbackIntent('Where is my parcel?', catalogue).action, 'TRACK_ORDER');
  assert.equal(fallbackIntent('Di mana pesanan saya?', catalogue).action, 'TRACK_ORDER');
  assert.equal(fallbackIntent('How do I return my order?', catalogue).action, 'START_RETURN_REQUEST');
  assert.equal(fallbackIntent('Show my previous purchases.', catalogue).action, 'VIEW_ORDERS');
  assert.equal(fallbackIntent('Find me something below RM100.', catalogue).action, 'CLARIFY');
  assert.equal(fallbackIntent('replacement cable', catalogue).action, 'SEARCH_PRODUCTS');
});

test('intent validation rejects unknown actions and identifiers, malformed AI responses fall back', async t => {
  assert.equal(validateIntent({ action: 'CREATE_ORDER' }, catalogue), null);
  assert.equal(validateIntent({ action: 'VIEW_PRODUCT', productId: 'fictional' }, catalogue), null);
  assert.equal(validateIntent({ action: 'TRACK_ORDER', orderId: '../../orders' }, catalogue), null);
  assert.equal(validateIntent({ action: 'CLARIFY', question: '<'.repeat(141) }, catalogue), null);
  assert.equal(validateIntent({ action: 'SEARCH_PRODUCTS', filters: { kind: 'unregistered' } }, catalogue), null);
  assert.deepEqual(validateIntent({ action: 'SEARCH_PRODUCTS', filters: { kind: 'lamp', category: '__proto__', budget: -50 } }, catalogue),
    { action: 'SEARCH_PRODUCTS', filters: { kind: 'lamp' } });
  const prev = { AI_API_KEY: process.env.AI_API_KEY, AI_MODEL: process.env.AI_MODEL };
  process.env.AI_API_KEY = 'test-only';
  process.env.AI_MODEL = 'test-only';
  t.after(() => {
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('Service failure', { status: 503 })));
  assert.deepEqual(await classify('Where is my parcel?', catalogue), { intent: { action: 'TRACK_ORDER', orderId: undefined }, source: 'local' });
});

test('ranking enforces category, stock, budget and required tags before scoring', () => {
  const { filters } = fallbackIntent('wireless headphones for studying under RM100', catalogue);
  const found = rankProducts(catalogue, filters!);
  assert.deepEqual(found.map(item => item.product.id), ['studysound-h20', 'studysound-lite', 'quietstudy-pro']);
  assert.ok(found.every(item => item.sku.price <= 10000 && item.sku.stock > 0 && !item.sku.accessory));
  const requiresAnc = rankProducts(catalogue, { ...filters, requirements: ['noise cancelling'] });
  assert.deepEqual(requiresAnc.map(item => item.product.id), ['quietstudy-pro']);
  assert.deepEqual(rankProducts(catalogue, { query: 'Studio Air' })[0].missing, ['Battery life']);
  assert.equal(rankProducts(catalogue, { kind: 'headphones', budget: 300 }).length, 0);
  const cable = fallbackIntent('replacement cable for headphones', catalogue);
  assert.deepEqual(rankProducts(catalogue, cable.filters!).map(item => item.sku.id), ['h20-cable']);
});

test('order writes are isolated, idempotent, persistent and reject stale or invalid checkout', () => {
  const folder = mkdtempSync(join(tmpdir(), 'shopsimple-test-'));
  const db = join(folder, 'test.sqlite');
  let store = openStore(db);
  try {
    const { id } = store.session();
    const { id: other } = store.session();
    assert.notEqual(id, other);
    assert.ok(!store.session(id).fresh);
    assert.equal(store.orders(id).length, 3);
    assert.throws(() => store.changeCart(id, { skuId: 'quietstudy-pro-2', quantity: 1, operation: 'add' }), /out of stock/);
    assert.throws(() => store.changeCart(id, { skuId: 'studysound-h20-1', quantity: 41, operation: 'add' }), /valid variation and quantity/);
    store.changeCart(id, { skuId: 'studysound-h20-1', quantity: 1, operation: 'add' });
    const payment = 'Demo card', delivery = 'Standard delivery';
    const basket = store.basket(id, { region: demoAddress.region, payment, delivery });
    const input = { nonce: randomUUID(), address: demoAddress, payment, delivery, cartKey: cartKey(basket.items), total: basket.quote.total };
    assert.throws(() => store.createOrder(id, { ...input, total: 1 }), /total changed/);
    const order = store.createOrder(id, input);
    assert.equal(order.status, 'Confirmed');
    assert.equal(order.quote.total, 8400);
    assert.equal(store.basket(id).items.length, 0);
    const stock = (user: string) => store.products(user).find(product => product.id === 'studysound-h20')!.skus.find(sku => sku.id === 'studysound-h20-1')!.stock;
    assert.equal(stock(id), stock(other) - 1);
    assert.equal(store.createOrder(id, input).id, order.id);
    assert.throws(() => store.order(other, order.id), /could not find/);
    assert.throws(() => store.requestSupport(other, order.id, 'cancel'), /could not find/);
    assert.throws(() => store.requestSupport(id, order.id, 'return'), /unavailable/);
    assert.equal(store.requestSupport(id, order.id, 'cancel').status, 'Cancelled');
    assert.equal(stock(id), stock(other));
    const delivered = store.orders(id).find(o => o.status === 'Delivered')!;
    assert.equal(store.requestSupport(id, delivered.id, 'return').status, 'Return requested');
    store.close();
    store = openStore(db);
    assert.equal(store.order(id, order.id).events.at(-1)?.status, 'Cancelled');
    assert.equal(store.orders(id).length, 4);
  } finally { store.close(); rmSync(folder, { recursive: true, force: true }); }
});

test('delivery region follows the Malaysian state and invalid addresses are rejected', () => {
  assert.equal(validateAddress({ ...demoAddress, state: 'Sabah', postcode: '88000' }).region, 'East Malaysia');
  assert.throws(() => validateAddress({ ...demoAddress, postcode: '12' }), /valid Malaysian address/);
});
