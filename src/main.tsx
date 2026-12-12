import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Check, GitCompareArrows, X } from 'lucide-react';
import { Account, Help, OrderPage, Orders } from './account.tsx';
import { Browse, ComparePage, ProductPage } from './catalogue.tsx';
import { api, searchParams, useResource } from './client.ts';
import type { Session } from './client.ts';
import type { Basket, Intent, Order, Profile } from './domain.ts';
import { Cart, Checkout } from './purchase.tsx';
import { Empty, Footer, Header, Home, Link, ShopContext } from './ui.tsx';
import './styles.css';

const currentLocation = () => window.location.pathname + window.location.search;
const comparisonKey = 'shopsimple-comparison';
function loadComparison(): string[] {
  try {
    const items: unknown = JSON.parse(sessionStorage.getItem(comparisonKey) ?? '[]');
    return Array.isArray(items) ? items.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]{1,48}$/.test(id)).slice(0, 3) : [];
  } catch { return []; }
}

function Page({ path, params }: { path: string; params: URLSearchParams }) {
  if (path === '/') return <Home />;
  if (path === '/browse' || path === '/search') return <Browse key={path} params={params} guided={path === '/search'} />;
  if (path === '/compare') return <ComparePage />;
  if (path === '/cart') return <Cart />;
  if (path === '/checkout') return <Checkout />;
  if (path === '/orders') return <Orders mode={params.get('view')} />;
  if (path === '/account') return <Account />;
  if (path === '/help') return <Help />;
  const product = path.match(/^\/products\/([a-z0-9-]+)$/i);
  if (product) return <ProductPage id={product[1]} selected={params.get('sku')} />;
  const order = path.match(/^\/orders\/(ss-[a-z0-9]+)(\/confirmation)?$/i);
  if (order) return <OrderPage id={order[1]} confirmation={!!order[2]} support={params.get('view') === 'return'} />;
  return <Empty title="We couldn’t find that page" description="Head back to ShopSimple to start again." href="/" label="Go home" />;
}
const titles: Record<string, string> = {
  '/browse': 'Browse products', '/search': 'Shopping matches', '/compare': 'Compare products', '/cart': 'Your cart',
  '/checkout': 'Checkout', '/orders': 'My orders', '/account': 'Your account', '/help': 'Help centre',
};

function App() {
  const [location, setLocation] = useState(currentLocation);
  const [compare, setCompare] = useState(loadComparison);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);
  const [basketOverride, setBasket] = useState<Basket>();
  const [profileOverride, setProfile] = useState<Profile>();
  const main = useRef<HTMLElement>(null);
  const task = useRef<{ started: number; interactions: number }>();
  const sessionState = useResource<Session>('session');
  const session = sessionState.data;
  const active = Boolean(session);

  const log = useCallback((name: string, duration?: number, interactions?: number) => {
    if (active) void api('analytics', { name, duration, interactions }).catch(() => undefined);
  }, [active]);
  const startTask = useCallback(() => {
    if (task.current || !active) return;
    task.current = { started: performance.now(), interactions: 1 };
    log('task_started');
  }, [active, log]);
  const finishTask = useCallback(() => {
    if (!task.current) return;
    log('task_completed', Math.round(performance.now() - task.current.started), task.current.interactions);
    task.current = undefined;
  }, [log]);
  useEffect(() => {
    function count(event: MouseEvent) {
      if (task.current && event.target instanceof Element && event.target.closest('a, button, input, select, summary')) task.current.interactions += 1;
    }
    function onPop() {
      setLocation(currentLocation());
      log('navigation_backtracked');
    }
    window.addEventListener('popstate', onPop);
    window.addEventListener('click', count, true);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('click', count, true);
    };
  }, [log]);
  useEffect(() => {
    try { sessionStorage.setItem(comparisonKey, JSON.stringify(compare)); } catch { /* Comparison remains available in memory. */ }
  }, [compare]);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const navigate = useCallback((target: string, options?: { replace?: boolean; scroll?: boolean }) => {
    if (target !== currentLocation()) {
      window.clearTimeout(toastTimer.current);
      setToast('');
      if (options?.replace) window.history.replaceState(null, '', target);
      else window.history.pushState(null, '', target);
      setLocation(target);
    }
    if (options?.scroll !== false) {
      window.scrollTo(0, 0);
      window.requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
    }
  }, []);
  const notice = useCallback((value: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(value);
    if (value) toastTimer.current = window.setTimeout(() => setToast(''), 5000);
  }, []);
  function toggleCompare(id: string) {
    if (compare.includes(id)) setCompare(compare.filter(item => item !== id));
    else if (compare.length < 3) setCompare([...compare, id]);
    else notice('Compare up to three products. Remove one to add another.');
  }

  async function act(intent: Intent, source: string, query: string) {
    switch (intent.action) {
      case 'SEARCH_PRODUCTS':
      case 'APPLY_FILTERS': {
        const params = searchParams(intent.filters ?? {}, { origin: query, source });
        navigate('/search?' + params);
        log('search_completed');
        break;
      }
      case 'VIEW_PRODUCT':
        if (intent.productId) navigate('/products/' + intent.productId);
        break;
      case 'COMPARE_PRODUCTS':
        if (intent.ids?.length) setCompare(intent.ids);
        navigate('/compare');
        break;
      case 'VIEW_CART': navigate('/cart'); break;
      case 'VIEW_ORDERS': navigate('/orders'); break;
      case 'TRACK_ORDER': {
        if (intent.orderId) navigate('/orders/' + intent.orderId);
        else {
          const orders = await api<Order[]>('orders');
          const recent = orders.find(order => order.status === 'Shipped' || order.status === 'Confirmed') ?? orders[0];
          navigate(recent ? '/orders/' + recent.id : '/orders?view=track');
        }
        finishTask();
        break;
      }
      case 'START_RETURN_REQUEST':
        navigate(intent.orderId ? '/orders/' + intent.orderId + '?view=return' : '/orders?view=return');
        break;
      case 'OPEN_HELP': navigate('/help'); break;
      case 'CLARIFY': break;
    }
  }

  const url = new URL(location, window.location.origin);
  const path = url.pathname.replace(/\/$/, '') || '/';
  useEffect(() => {
    const title = titles[path] ?? (path.startsWith('/products/') ? 'Product details' : path.endsWith('/confirmation') ? 'Order confirmation' : path.startsWith('/orders/') ? 'Track order' : '');
    document.title = title ? title + ' · ShopSimple AI' : 'ShopSimple AI · Shop with confidence';
  }, [path]);
  const tray = !!compare.length && /^\/(?:$|browse|search|products)/.test(path);

  return <ShopContext.Provider value={{
    location, navigate, compare, setCompare, toggleCompare, notice, startTask, finishTask, act, log,
    session: session && profileOverride ? { ...session, profile: profileOverride } : session, sessionError: sessionState.error, retrySession: sessionState.retry,
    basket: basketOverride ?? session?.basket, setBasket, setProfile,
  }}>
    <a className="skip-link" href="#main">Skip to content</a>
    <Header />
    <main className={'shell main ' + (path === '/' ? 'home-main' : 'inner-main')} id="main" ref={main} tabIndex={-1}>
      <Page path={path} params={url.searchParams} />
    </main>
    <Footer />
    {tray && <aside className="compare-tray" aria-label="Selected products">
      <GitCompareArrows size={20} aria-hidden="true" />
      <strong>{compare.length} of 3 selected</strong>
      <button className="text-btn" onClick={() => setCompare([])}>Clear</button>
      <Link className="btn primary" href="/compare">Compare <ArrowRight size={17} /></Link>
    </aside>}
    <div className={'toast-region' + (tray ? ' above-tray' : '')} role="status">
      {toast && <div className="toast"><Check size={19} /><span>{toast}</span><button className="icon-btn" aria-label="Dismiss message" onClick={() => notice('')}><X size={17} /></button></div>}
    </div>
  </ShopContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<App />);
