import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import { featuredIds } from './catalogue.ts';
import { classify, rankProducts, validateFilters } from './intent.ts';
import { openStore, states, UserError, validateContext } from './store.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const development = process.argv.includes('--dev');
const file = process.env.SHOP_DB ?? resolve(root, '.shop-data/store.sqlite');
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
const shop = openStore(file);
const vite = development ? await createVite({ root, server: { middlewareMode: true, hmr: false } }) : undefined;

function json(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new UserError('Expected a JSON request.', 415);
  let value = '';
  for await (const chunk of req) {
    value += chunk;
    if (value.length > 24_000) throw new UserError('Request is too large.', 413);
  }
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed as Record<string, unknown>;
  } catch { throw new UserError('Invalid request data.'); }
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const path = url.pathname.slice('/api/'.length);
  const verb = req.method;
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)shopsimple=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (verb === 'POST' && (req.headers['sec-fetch-site'] === 'cross-site' ||
    (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))) throw new UserError('This request must come from ShopSimple.', 403);
  if (path === 'featured' && verb === 'GET') {
    const products = shop.products(cookie);
    return json(res, featuredIds.flatMap(id => products.filter(product => product.id === id)));
  }
  if (path === 'search' && verb === 'GET') {
    const filters = validateFilters({
      ...Object.fromEntries(url.searchParams),
      budget: url.searchParams.has('budget') ? Number(url.searchParams.get('budget')) : undefined,
      requirements: url.searchParams.getAll('req'), preferences: url.searchParams.getAll('pref'),
    });
    return json(res, rankProducts(shop.products(cookie), filters));
  }
  if (path.startsWith('products/') && verb === 'GET') {
    const ids = path.slice(9).split(',').slice(0, 3);
    const products = shop.products(cookie);
    return json(res, ids.flatMap(id => products.filter(product => product.id === id)));
  }
  const session = shop.session(cookie);
  const user = session.id;
  if (session.fresh) {
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('Set-Cookie', 'shopsimple=' + user + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000' + secure);
  }

  if (path === 'session' && verb === 'GET') return json(res, { basket: shop.basket(user), profile: shop.profile(user), states });
  if (path === 'intent' && verb === 'POST') {
    const { query } = await body(req);
    if (typeof query !== 'string' || !query.trim() || query.length > 240) throw new UserError('Enter a shopping question up to 240 characters.');
    const result = await classify(query.trim(), shop.products(user));
    shop.log(user, { name: 'intent_recognised' });
    if (result.intent.action === 'CLARIFY') shop.log(user, { name: 'clarification_requested' });
    return json(res, result);
  }
  if (path === 'quote' && verb === 'POST') {
    const input = await body(req);
    const context = validateContext(input);
    if (input.skuId !== undefined) {
      if (typeof input.skuId !== 'string' || typeof input.quantity !== 'number') throw new UserError('Select a valid variation.');
      return json(res, shop.quote(shop.resolve([{ skuId: input.skuId, quantity: input.quantity }], user), context));
    }
    return json(res, shop.basket(user, context));
  }
  if (path === 'cart' && verb === 'GET') return json(res, shop.basket(user));
  if (path === 'cart' && verb === 'POST') return json(res, shop.changeCart(user, await body(req)));
  if (path === 'checkout' && verb === 'POST') return json(res, shop.createOrder(user, await body(req)));
  if (path === 'profile' && verb === 'POST') return json(res, shop.updateProfile(user, await body(req)));
  if (path === 'analytics' && verb === 'POST') {
    shop.log(user, await body(req));
    return json(res, {});
  }
  if (path === 'analytics' && verb === 'GET') return json(res, shop.analytics(user));
  if (path === 'orders' && verb === 'GET') return json(res, shop.orders(user));
  if (path.startsWith('orders/') && verb === 'GET') return json(res, shop.order(user, path.slice(7)));
  if (path.startsWith('orders/') && verb === 'POST') {
    const { action } = await body(req);
    return json(res, shop.requestSupport(user, path.slice(7), action));
  }
  throw new UserError('This page is unavailable.', 404);
}

const mime: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const dist = resolve(root, 'dist');
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (vite) return vite.middlewares(req, res, () => { res.statusCode = 404; res.end('Page unavailable'); });
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, { error: 'Method unavailable.' }, 405);
    const target = resolve(dist, '.' + decodeURIComponent(url.pathname));
    if (target !== dist && !target.startsWith(dist + sep)) return json(res, { error: 'Page unavailable.' }, 404);
    const asset = extname(target) ? target : resolve(dist, 'index.html');
    if (!existsSync(asset) || !statSync(asset).isFile()) return json(res, { error: 'Page unavailable.' }, 404);
    res.writeHead(200, {
      'Content-Type': mime[extname(asset)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': target.startsWith(resolve(dist, 'assets') + sep) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(asset).pipe(res);
  } catch (err) {
    if (err instanceof UserError) return json(res, { error: err.message }, err.status);
    console.error(err);
    return json(res, { error: 'Something went wrong. Please try again.' }, 500);
  }
});
server.listen(Number(process.env.PORT || '4173'), process.env.HOST || '127.0.0.1',
  () => console.log('ShopSimple is ready at http://' + (process.env.HOST || '127.0.0.1') + ':' + (process.env.PORT || '4173')));
