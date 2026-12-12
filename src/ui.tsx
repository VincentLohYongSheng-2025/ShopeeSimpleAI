import { createContext, useContext, useEffect, useState } from 'react';
import type { AnchorHTMLAttributes, FormEvent, ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, BadgeCheck, Box, Check, ChevronRight, CircleHelp, CreditCard, Headphones,
  House, LayoutGrid, MapPin, Minus, Package, Plus, Search, ShieldCheck, Shirt, ShoppingBag, ShoppingCart,
  Sparkles, Star, Truck, UserRound } from 'lucide-react';
import type { Address, Basket, Intent, Match, Product, Quote, Sku } from './domain.ts';
import { categories, money, principalSku } from './domain.ts';
import type { Session } from './client.ts';
import { api, message, useResource } from './client.ts';

export type Shop = {
  location: string; navigate: (target: string, options?: { replace?: boolean; scroll?: boolean }) => void;
  session: Session | undefined; sessionError?: string; retrySession: () => void;
  basket: Basket | undefined; setBasket: (basket: Basket) => void; setProfile: (profile: Session['profile']) => void;
  compare: string[]; setCompare: (ids: string[]) => void; toggleCompare: (id: string) => void;
  notice: (message: string) => void; log: (name: string, duration?: number, interactions?: number) => void;
  startTask: () => void; finishTask: () => void; act: (intent: Intent, source: string, query: string) => Promise<void>;
};
export const ShopContext = createContext<Shop | undefined>(undefined);
export function useShop() {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error('Shop context is missing');
  return shop;
}
export function Link({ href, onClick, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate } = useShop();
  return <a href={href} {...props} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || href.startsWith('#') || props.target === '_blank') return;
    event.preventDefault();
    navigate(href);
  }}>{children}</a>;
}

export function SearchBox({ hero = false, seed = '' }: { hero?: boolean; seed?: string }) {
  const { session, sessionError, retrySession, log, act, startTask } = useShop();
  const [query, setQuery] = useState(seed);
  const [clarification, setClarification] = useState<{ original: string; question: string }>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  async function search(value: string) {
    if (!value.trim() || working) return;
    if (!session) { setError(sessionError ?? 'Your demo session is opening. Try again in a moment.'); return; }
    const combined = [clarification?.original, value.trim()].filter(Boolean).join(' ').slice(0, 240);
    setWorking(true);
    setError('');
    startTask();
    log('search_initiated');
    try {
      const { intent, source } = await api<{ intent: Intent; source: string }>('intent', { query: combined });
      if (intent.action === 'CLARIFY') {
        setClarification({ original: combined, question: intent.question || 'What are you looking for?' });
        setQuery('');
      } else {
        await act(intent, source, combined);
        setClarification(undefined);
        if (!hero) setQuery('');
      }
    } catch (failure) {
      setError(message(failure));
    } finally { setWorking(false); }
  }
  function submit(event: FormEvent) { event.preventDefault(); void search(query); }
  return <div className={hero ? 'search-area hero-search-area' : 'search-area compact-search'}>
    <form className={hero ? 'search-box hero-search' : 'search-box'} onSubmit={submit} role="search" aria-label={hero ? 'Shopping search' : 'Universal search'}>
      {hero ? <Sparkles size={21} aria-hidden="true" className="search-spark" /> : <Search size={18} aria-hidden="true" />}
      <input aria-label={hero ? 'What are you looking for?' : 'Search ShopSimple'} value={query} onChange={event => setQuery(event.target.value)}
        type="search" maxLength={240} autoComplete="off" placeholder={clarification ? 'Type your answer…' : hero ? 'Search or describe what you need…' : 'Search products or ask anything…'} required />
      <button className={hero ? 'btn primary' : 'header-submit'} type="submit" disabled={working} aria-label={hero ? undefined : 'Submit search'}>
        {hero ? (working ? 'Searching…' : 'Search') : <ArrowRight size={18} aria-hidden="true" />}
      </button>
    </form>
    {clarification && <div className="search-feedback" role="status"><span>{clarification.question}</span><button className="text-btn" onClick={() => { setClarification(undefined); setQuery(''); }}>Clear</button></div>}
    {error && <div className="search-feedback error" role="alert">{error}{sessionError && <button className="text-btn" onClick={() => { setError(''); retrySession(); }}>Retry connection</button>}</div>}
    {hero && <div className="examples" aria-label="Example searches">
      <span>Try</span>
      <button onClick={() => { setQuery('Wireless headphones for studying below RM100'); void search('Wireless headphones for studying below RM100'); }}>Headphones under RM100 <ArrowUpRight size={13} /></button>
      <button onClick={() => { setQuery('Where is my parcel?'); void search('Where is my parcel?'); }}>Where is my parcel? <ArrowUpRight size={13} /></button>
    </div>}
  </div>;
}

export function Brand() {
  return <Link href="/" className="brand" aria-label="ShopSimple AI home">
    <span className="brand-mark"><ShoppingBag size={20} strokeWidth={2.25} /></span>
    <span>ShopSimple<span className="brand-ai">AI</span></span>
  </Link>;
}
const navItems = [
  { label: 'Home', href: '/', icon: House },
  { label: 'Browse', href: '/browse', icon: LayoutGrid },
  { label: 'Cart', href: '/cart', icon: ShoppingCart },
  { label: 'Orders', href: '/orders', icon: Package },
  { label: 'Account', href: '/account', icon: UserRound },
];
export function Header() {
  const { basket, location } = useShop();
  const count = basket?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const path = location.split('?')[0];
  const active = (href: string) => href === '/' ? path === '/' : path.startsWith(href) || (href === '/browse' && /^\/(search|products|compare)/.test(path));
  return <>
    <header className="site-header">
      <div className="shell header-row">
        <Brand />
        <SearchBox />
        <nav className="desktop-nav" aria-label="Main navigation">
          {[navItems[1], navItems[3], navItems[2], navItems[4]].map(({ label, href, icon: Icon }) =>
            <Link key={href} href={href} className={active(href) ? 'nav-active' : ''} aria-current={active(href) ? 'page' : undefined}>
              <Icon size={18} /><span>{label === 'Orders' ? 'My orders' : label}</span>
              {label === 'Cart' && count > 0 && <span className="cart-count">{count}</span>}
            </Link>)}
        </nav>
      </div>
    </header>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {navItems.map(({ label, href, icon: Icon }) => <Link key={href} href={href} className={active(href) ? 'nav-active' : ''}
        aria-current={active(href) ? 'page' : undefined}><Icon size={21} /><span>{label}</span>
        {label === 'Cart' && count > 0 && <span className="cart-count">{count}</span>}</Link>)}
    </nav>
  </>;
}
export function Footer() {
  return <footer className="site-footer"><div className="shell footer-row">
    <Brand /><span>Malaysia · MYR (RM)</span>
    <div><Link href="/orders?view=track"><Truck size={16} /> Track an order</Link><Link href="/help"><CircleHelp size={16} /> Help centre</Link></div>
    <small>Hackathon demo · Sample products and simulated orders</small>
  </div></footer>;
}

export function Hero() {
  return <section className="hero" aria-labelledby="hero-heading">
    <div className="hero-copy">
      <div className="eyebrow"><Sparkles size={15} /> AI-GUIDED SHOPPING</div>
      <h1 id="hero-heading">What are you<br className="hero-break" /> looking for<span>?</span></h1>
      <p>Tell us what you need. Find the right products, compare your options, and see what you’ll pay.</p>
      <SearchBox hero />
    </div>
    <div className="hero-visual">
      <img src="/hero.jpg" alt="Graphite wireless headphones and a cream earbud case on a lavender plinth" fetchPriority="high" />
      <Link className="hero-product-link" href="/products/studysound-h20"><Headphones size={16} /> Shop headphones <ArrowUpRight size={15} /></Link>
    </div>
  </section>;
}

export const categoryCards = [
  { key: 'electronics', label: 'Electronics', description: 'Headphones, laptops & more', icon: Headphones, theme: 'purple' },
  { key: 'fashion', label: 'Fashion & footwear', description: 'Shoes, bags & everyday wear', icon: Shirt, theme: 'pink' },
  { key: 'home', label: 'Home & living', description: 'Lighting, furniture & essentials', icon: House, theme: 'green' },
];
function Categories() {
  const { startTask } = useShop();
  return <section aria-labelledby="categories-title" className="home-section categories-section">
    <div className="section-heading"><h2 id="categories-title">Shop by category</h2></div>
    <div className="category-grid">
      {categoryCards.map(({ key, label, description, icon: Icon, theme }) =>
        <Link key={key} href={'/browse?category=' + key} onClick={startTask} className="category-card">
          <span className={'category-icon ' + theme}><Icon size={23} strokeWidth={1.8} /></span>
          <div><h3>{label}</h3><p>{description}</p></div><ChevronRight size={19} className="category-arrow" />
        </Link>)}
    </div>
  </section>;
}
export function Home() {
  const featured = useResource<Product[]>('featured');
  const { startTask } = useShop();
  return <>
    <Hero />
    <div className="trust-strip" aria-label="Shopping features">
      <div><BadgeCheck size={19} /><span>Clear prices, including delivery</span></div>
      <div><ShieldCheck size={19} /><span>Eligible savings applied automatically</span></div>
      <div><Truck size={19} /><Link href="/orders?view=track">Easy order tracking <ArrowUpRight size={13} /></Link></div>
    </div>
    <Categories />
    <section className="home-section" aria-labelledby="featured-title">
      <div className="section-heading">
        <h2 id="featured-title">Featured products</h2><Link className="section-link" href="/browse" onClick={startTask}>Browse all <ArrowRight size={17} /></Link>
      </div>
      <Resource state={featured}>{products => <div className="product-grid">{products.map(product => <ProductCard key={product.id} product={product} />)}</div>}</Resource>
    </section>
  </>;
}

export function ProductCard({ product, match, variant, best = false }: { product: Product; match?: Match; variant?: Sku; best?: boolean }) {
  const { compare, toggleCompare, startTask } = useShop();
  const sku = variant ?? principalSku(product);
  const selected = compare.includes(product.id);
  const href = '/products/' + product.id + (sku && variant ? '?sku=' + sku.id : '');
  return <article className={'product-card' + (match ? ' match-card' : '')}>
    <Link href={href} className="product-photo" tabIndex={-1} aria-hidden="true" onClick={startTask}>
      <img src={sku?.image ?? product.image} alt="" loading="lazy" />
      {best && <span className="match-label"><Sparkles size={13} /> Top match</span>}
    </Link>
    <div className="product-content">
      <div className="product-meta">{categories[product.category]} <span><Star size={13} fill="currentColor" /> {product.rating.toFixed(1)}</span></div>
      <h3><Link href={href} onClick={startTask}>{sku?.accessory ? sku.name + ' · ' + product.name : product.name}</Link></h3>
      {sku ? <div className="product-price">{money(sku.price)}</div> : <span>Out of stock</span>}
      {match && <div className="match-reasons">
        <p>{match.reasons[0]}</p>
        <p className="tradeoff">{sku?.accessory ? 'Headphones are sold separately.' : product.tradeoff}</p>
        <details><summary>Why it matches</summary>
          <ul>{match.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
          {!!match.missing.length && <p>Unavailable details: {match.missing.join(', ')}</p>}
          {!sku?.accessory && <p><strong>From demo reviews</strong> {match.reviewSummary}</p>}
        </details>
      </div>}
      {!sku?.accessory && <button className={'compare-toggle' + (selected ? ' selected' : '')} type="button" aria-pressed={selected} onClick={() => toggleCompare(product.id)}>
        {selected ? <Check size={15} /> : <Plus size={15} />} {selected ? 'Added to compare' : 'Compare'}
      </button>}
    </div>
  </article>;
}

export function Resource<T>({ state, children }: { state: { data?: T; error?: string; retry: () => void }; children: (data: T) => ReactNode }) {
  if (state.error) return <div className="notice error" role="alert">{state.error} <button onClick={state.retry} className="text-btn">Try again</button></div>;
  if (state.data === undefined) return <p className="loading" role="status">Loading…</p>;
  return <>{children(state.data)}</>;
}
export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}
  </div>;
}
export function Empty({ title, description, href = '/browse', label = 'Browse products' }: { title: string; description: string; href?: string; label?: string }) {
  return <div className="empty"><Box size={36} /><h2>{title}</h2><p>{description}</p><Link className="btn primary" href={href}>{label} <ArrowRight size={17} /></Link></div>;
}
export function Quantity({ value, max, change, disabled }: { value: number; max: number; change: (value: number) => void; disabled?: boolean }) {
  return <div className="quantity">
    <button type="button" aria-label="Decrease quantity" disabled={disabled || value <= 1} onClick={() => change(value - 1)}><Minus size={17} /></button>
    <span aria-label="Quantity" aria-live="polite">{value}</span>
    <button type="button" aria-label="Increase quantity" disabled={disabled || value >= max} onClick={() => change(value + 1)}><Plus size={17} /></button>
  </div>;
}
export function PriceBox({ quote, sku, title = 'TruePrice', children }: { quote?: Quote; sku?: Sku; title?: string; children?: ReactNode }) {
  return <aside className="price-box">
    <div className="price-title"><BadgeCheck size={22} /><h2>{title}</h2></div>
    {sku && <p className="sku-note">Selected variation <strong>{sku.name}</strong></p>}
    {quote ? <dl className="price-lines">
      <div><dt>Product subtotal</dt><dd>{money(quote.subtotal)}</dd></div>
      <div><dt>Delivery fee</dt><dd>{money(quote.shipping)}</dd></div>
      {quote.discounts.map(discount => <div className="savings" key={discount.id}><dt>{discount.label}</dt><dd>−{money(discount.amount)}</dd></div>)}
      <div className="total"><dt>{quote.estimated ? 'Estimated total' : 'Total payable'}</dt><dd>{money(quote.total)}</dd></div>
    </dl> : <p className="loading" role="status">Updating price…</p>}
    {quote?.estimated && <p className="price-note">Your delivery and payment selections can change the total.</p>}
    {children}
  </aside>;
}
export function AddressFields({ address, setAddress, states }: { address: Address; setAddress: (value: Address) => void; states: string[] }) {
  const field = (key: 'name' | 'street' | 'postcode' | 'city', label: string, maxLength: number, autoComplete: string) => <label>
    {label}<input required value={address[key]} autoComplete={autoComplete} maxLength={maxLength}
      inputMode={key === 'postcode' ? 'numeric' : undefined} pattern={key === 'postcode' ? '[0-9]{5}' : undefined}
      onChange={event => setAddress({ ...address, [key]: event.target.value })} />
  </label>;
  return <div className="form-grid">
    {field('name', 'Recipient name', 80, 'name')}
    {field('street', 'Street address', 180, 'street-address')}
    {field('postcode', 'Postcode', 5, 'postal-code')}
    {field('city', 'City', 80, 'address-level2')}
    <label>State or territory<select required value={address.state} onChange={event => {
      const state = event.target.value;
      setAddress({ ...address, state, region: ['Sabah', 'Sarawak', 'Labuan'].includes(state) ? 'East Malaysia' : 'Peninsular Malaysia' });
    }}>{states.map(state => <option key={state}>{state}</option>)}</select></label>
  </div>;
}
export const stepIcons = [ShoppingBag, MapPin, CreditCard, Check];
export function usePageEvent(event: string, key = '') {
  const { session, log } = useShop();
  useEffect(() => { if (session) log(event); }, [event, key, log, session]);
}
