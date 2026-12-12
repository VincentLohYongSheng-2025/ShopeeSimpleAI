import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleAlert, GitCompareArrows, ShoppingCart, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react';
import { api, message, parseSearch, searchParams, useResource } from './client.ts';
import { categories, dateLabel, money, principalSku, regions } from './domain.ts';
import type { Basket, Filters, Match, Product, Quote, Region } from './domain.ts';
import { Empty, Link, PageHeading, PriceBox, ProductCard, Quantity, Resource, usePageEvent, useShop } from './ui.tsx';

export function Browse({ params, guided }: { params: URLSearchParams; guided: boolean }) {
  const { navigate } = useShop();
  const filters = parseSearch(params);
  const origin = params.get('origin') ?? '';
  const all = params.has('all') || !guided;
  const path = guided ? '/search' : '/browse';
  const results = useResource<Match[]>('search?' + searchParams(filters).toString());
  const [keyword, setKeyword] = useState(filters.query ?? '');
  const [budget, setBudget] = useState(filters.budget === undefined ? '' : String(filters.budget / 100));
  useEffect(() => {
    setKeyword(filters.query ?? '');
    setBudget(filters.budget === undefined ? '' : String(filters.budget / 100));
  }, [filters.query, filters.budget]);
  function apply(extra: Partial<Filters>, showAll = all) {
    const values = searchParams({ ...filters, ...extra }, { ...(guided && origin ? { origin } : {}), ...(guided && showAll ? { all: '1' } : {}),
      ...(params.get('source') ? { source: params.get('source')! } : {}) });
    navigate(path + (values.size ? '?' + values : ''), { scroll: false });
  }
  function filter(event: FormEvent) {
    event.preventDefault();
    apply({ query: keyword.trim() || undefined, budget: budget === '' ? undefined : Math.round(Number(budget) * 100) });
  }
  return <>
    <PageHeading title={guided ? 'Your shopping matches' : 'Browse products'} description={guided ? (origin ? '“' + origin + '”' : 'Product suggestions based on your request.') : 'Explore the catalogue by category or search by keyword.'}>
      {guided && <Link href="/browse" className="btn secondary">Browse catalogue <ArrowRight size={17} /></Link>}
    </PageHeading>
    {guided && <div className="intent-summary">
      <Sparkles size={18} /><strong>{params.get('source') === 'ai' ? 'AI-guided search' : 'Guided search'}</strong>
      {filters.kind && <span>{filters.kind}</span>}
      {filters.purpose && <span>{filters.purpose}</span>}
      {filters.budget !== undefined && <span>Up to {money(filters.budget)}</span>}
      {filters.requirements?.map(requirement => <span key={requirement}>{requirement}</span>)}
    </div>}
    <div className="browse-layout">
      <aside className="filter-panel">
        <h2><SlidersHorizontal size={18} /> Filters</h2>
        <form onSubmit={filter}>
          <label htmlFor="filter-keyword">Keyword</label>
          <input id="filter-keyword" placeholder="Product or brand" value={keyword} onChange={e => setKeyword(e.target.value)} maxLength={120} />
          <label htmlFor="filter-category">Category</label>
          <select id="filter-category" value={filters.category ?? ''} onChange={e => apply({ category: (e.target.value || undefined) as Filters['category'], kind: undefined, requirements: [] })}>
            <option value="">All categories</option>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label htmlFor="filter-budget">Max item price (RM)</label>
          <input id="filter-budget" type="number" min="0" max="1000000" step=".01" placeholder="Any amount" value={budget} onChange={e => setBudget(e.target.value)} />
          <button className="btn primary" type="submit">Apply filters</button>
          <Link className="text-btn" href={path}>Clear filters</Link>
        </form>
      </aside>
      <div className="results">
        <Resource state={results}>{matches => <>
          <div className="results-toolbar">
            <p>{matches.length} {matches.length === 1 ? 'product' : 'products'}{guided && !all && matches.length > 3 ? ' · Showing the top 3' : ''}</p>
            <label>Sort by <select value={filters.sort} onChange={e => apply({ sort: e.target.value as Filters['sort'] })}>
              <option value="recommended">Recommended</option><option value="price-asc">Lowest price</option>
              <option value="price-desc">Highest price</option><option value="rating">Top rated</option>
            </select></label>
          </div>
          {matches.length ? <div className="product-grid results-grid">
            {(all ? matches : matches.slice(0, 3)).map((match, index) =>
              <ProductCard key={match.product.id} product={match.product} variant={match.sku} match={guided ? match : undefined} best={guided && index === 0 && filters.sort === 'recommended'} />)}
          </div> : <Empty title="No matching products" description="Try a different keyword or change your category, budget or requirements." href={path} label="Clear filters" />}
          {!all && matches.length > 3 && <button className="btn secondary show-all" onClick={() => apply({}, true)}>Show all {matches.length} matches <ArrowRight size={17} /></button>}
        </>}</Resource>
      </div>
    </div>
  </>;
}

export function ProductPage({ id, selected }: { id: string; selected: string | null }) {
  const resource = useResource<Product[]>('products/' + encodeURIComponent(id));
  usePageEvent('product_viewed', id);
  return <Resource state={resource}>{products =>
    products[0] ? <ProductDetails key={id + ':' + selected} product={products[0]} selected={selected} />
      : <Empty title="Product unavailable" description="Browse the catalogue to find another product." />
  }</Resource>;
}

function ProductDetails({ product, selected }: { product: Product; selected: string | null }) {
  const { session, sessionError, setBasket, compare, toggleCompare, notice, log, startTask } = useShop();
  const initial = product.skus.find(sku => sku.id === selected && sku.stock > 0) ?? principalSku(product);
  const [skuId, setSkuId] = useState(initial?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [regionOverride, setRegion] = useState<Region>();
  const region = regionOverride ?? session?.profile.address.region ?? 'Peninsular Malaysia';
  const [quote, setQuote] = useState<Quote>();
  const [quoteError, setQuoteError] = useState('');
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const sku = product.skus.find(value => value.id === skuId);
  const compared = compare.includes(product.id);
  useEffect(() => {
    if (!skuId || !session) return;
    const controller = new AbortController();
    api<Quote>('quote', { skuId, quantity, region }, controller.signal).then(setQuote).catch(error => {
      if (!controller.signal.aborted) setQuoteError(message(error));
    });
    return () => controller.abort();
  }, [session, skuId, quantity, region, quoteRetry]);
  function reprice() { setQuote(undefined); setQuoteError(''); setError(''); }
  async function add() {
    if (!session || !sku || working) return;
    setWorking(true); setError('');
    try {
      const basket = await api<Basket>('cart', { operation: 'add', skuId, quantity });
      setBasket(basket);
      startTask();
      log('cart_added');
      notice(product.name + ' added to your cart.');
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  return <>
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <Link href="/browse">Browse</Link><ChevronRight size={14} />
      <Link href={'/browse?category=' + product.category}>{categories[product.category]}</Link><ChevronRight size={14} /><span>{product.name}</span>
    </nav>
    <div className="detail-grid">
      <div className="detail-photo"><img src={sku?.image ?? product.image} alt={(sku?.accessory ? sku.name : product.name) + ' demonstration image'} /></div>
      <section className="detail-copy">
        <div className="product-meta">{categories[product.category]} <span><Star size={15} fill="currentColor" /> {product.rating.toFixed(1)}</span></div>
        <h1>{product.name}</h1>
        <p className="muted">Sold by {product.seller} · Demo listing</p>
        <p>{sku?.accessory ? sku.name + ' for ' + product.name + '.' : product.benefit}</p>
        <p className="tradeoff">{sku?.accessory ? 'Headphones are sold separately.' : product.tradeoff}</p>
        <div className="variation-group">
          <h2>Choose a variation</h2>
          <div className="choices" role="group" aria-label="Product variation">
            {product.skus.map(option => <button key={option.id} className={option.id === skuId ? 'chosen' : ''}
              type="button" disabled={!option.stock || working} aria-pressed={option.id === skuId} onClick={() => {
                if (option.id !== skuId) { reprice(); setSkuId(option.id); setQuantity(1); }
              }}>
              {option.name} <span>{option.stock ? money(option.price) : 'Out of stock'}</span>
            </button>)}
          </div>
        </div>
        {sku ? <>
          <div className="detail-controls">
            <Quantity value={quantity} max={Math.min(20, sku.stock)} disabled={working} change={next => { reprice(); setQuantity(next); }} />
            <label>Delivery region <select value={region} onChange={e => { reprice(); setRegion(e.target.value as Region); }}>
              {regions.map(option => <option key={option}>{option}</option>)}
            </select></label>
          </div>
          {quoteError ? <p className="notice error" role="alert">{quoteError} <button className="text-btn" onClick={() => { reprice(); setQuoteRetry(value => value + 1); }}>Retry price</button></p>
            : <PriceBox quote={quote} sku={sku} />}
          {(error || sessionError) && <div className="notice error" role="alert">{error || sessionError}</div>}
          <div className="button-row">
            <button className="btn primary" disabled={!session || working} onClick={add}><ShoppingCart size={18} /> {working ? 'Adding…' : 'Add to cart'}</button>
            <button className="btn secondary" aria-pressed={compared} onClick={() => toggleCompare(product.id)}>
              {compared ? <Check size={18} /> : <GitCompareArrows size={18} />} {compared ? 'Added to compare' : 'Compare'}
            </button>
          </div>
        </> : <div className="notice"><CircleAlert size={18} /> This product is currently out of stock.</div>}
      </section>
    </div>
    <div className="detail-extra">
      <section className="panel">
        <h2>Specifications</h2>
        {Object.keys(product.specs).length ? <dl className="specs">{Object.entries(product.specs).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p>Specifications are unavailable for this demo listing.</p>}
        {product.kind === 'headphones' && !product.specs['Battery life'] && <p>Battery life is unavailable.</p>}
      </section>
      <section className="panel"><h2>Customer reviews</h2><p className="muted">Sample reviews from the demo catalogue.</p>
        {product.reviews.map(review => <div className="review" key={review.author}>
          <div><strong>{review.author}</strong><span><Star size={14} fill="currentColor" /> {review.rating} · {dateLabel(review.date)}</span></div><p>{review.text}</p>
        </div>)}
      </section>
    </div>
  </>;
}

export function ComparePage() {
  const { compare, toggleCompare } = useShop();
  const state = useResource<Product[]>(compare.length ? 'products/' + compare.join(',') : null);
  usePageEvent('comparison_opened');
  return <>
    <PageHeading title="Compare products" description="See the prices, specifications and trade-offs side by side.">
      <Link className="btn secondary" href="/browse"><ArrowLeft size={17} /> Browse products</Link>
    </PageHeading>
    {!compare.length ? <Empty title="Choose products to compare" description="Add up to three products from any listing." /> : <Resource state={state}>{products => {
      const keys = [...new Set(products.flatMap(product => Object.keys(product.specs)))];
      return <div className="compare-scroll" tabIndex={0} aria-label="Product comparison table">
        <table className="compare-table"><thead><tr><th scope="col">Product details</th>
          {products.map(product => <th scope="col" key={product.id}>
            <button aria-label={'Remove ' + product.name + ' from comparison'} className="icon-btn remove-compare" onClick={() => toggleCompare(product.id)}><X size={17} /></button>
            <img src={product.image} alt="" /><Link href={'/products/' + product.id}>{product.name}</Link>
          </th>)}
        </tr></thead><tbody>
          <tr><th scope="row">Item price</th>{products.map(product => {
            const sku = principalSku(product);
            return <td key={product.id}><strong>{sku ? money(sku.price) : 'Out of stock'}</strong></td>;
          })}</tr>
          <tr><th scope="row">Good for</th>{products.map(product => <td key={product.id}>{product.benefit}</td>)}</tr>
          <tr><th scope="row">Trade-off</th>{products.map(product => <td key={product.id}>{product.tradeoff}</td>)}</tr>
          {keys.map(key => <tr key={key}><th scope="row">{key}</th>{products.map(product => <td key={product.id}>{product.specs[key] ?? 'Information unavailable'}</td>)}</tr>)}
          <tr><th scope="row">Demo rating</th>{products.map(product => <td key={product.id}>{product.rating.toFixed(1)} / 5</td>)}</tr>
          <tr><th scope="row">Next step</th>{products.map(product => <td key={product.id}><Link className="btn primary" href={'/products/' + product.id}>View product <ArrowRight size={16} /></Link></td>)}</tr>
        </tbody></table>
      </div>;
    }}</Resource>}
  </>;
}
