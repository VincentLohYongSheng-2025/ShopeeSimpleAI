import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, CreditCard, MapPin, Package, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { api, message } from './client.ts';
import { cartKey, deliveryMethods, methods, money, regions } from './domain.ts';
import type { Address, Basket, Delivery, Item, Order, Payment, Region } from './domain.ts';
import { AddressFields, Empty, Link, PageHeading, PriceBox, Quantity, Resource, stepIcons, usePageEvent, useShop } from './ui.tsx';

function ItemRow({ item, change, busy }: { item: Item; change?: (quantity: number) => void; busy?: boolean }) {
  return <article className="item-row">
    <img src={item.sku.image ?? item.product.image} alt="" />
    <div className="item-info">
      <Link href={'/products/' + item.product.id + '?sku=' + item.skuId}>{item.product.name}</Link>
      <p>{item.sku.name}{!change && ' · Qty ' + item.quantity}</p>
      {change && <div className="item-actions">
        <Quantity value={item.quantity} max={Math.min(item.sku.stock, 20)} change={change} disabled={busy} />
        <button className="icon-btn" type="button" aria-label={'Remove ' + item.product.name} disabled={busy} onClick={() => change(0)}><Trash2 size={17} /></button>
      </div>}
    </div>
    <strong className="line-price">{money(item.sku.price * item.quantity)}</strong>
  </article>;
}

export function SessionContent({ children }: { children: () => React.ReactNode }) {
  const { session, sessionError, retrySession } = useShop();
  return <Resource state={{ data: session, error: sessionError, retry: retrySession }}>{children}</Resource>;
}

export function Cart() {
  return <SessionContent>{() => <CartBody />}</SessionContent>;
}
function CartBody() {
  const { basket, setBasket, session, startTask } = useShop();
  const items = basket?.items ?? [];
  const [region, setRegion] = useState<Region>(session?.profile.address.region ?? 'Peninsular Malaysia');
  const [quoted, setQuoted] = useState<{ key: string; data?: Basket; error?: string }>();
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const key = cartKey(items) + ':' + region + ':' + retry;
  useEffect(() => {
    const controller = new AbortController();
    api<Basket>('quote', { region }, controller.signal)
      .then(data => setQuoted({ key, data }))
      .catch(error => { if (!controller.signal.aborted) setQuoted({ key, error: message(error) }); });
    return () => controller.abort();
  }, [key, region]);
  async function change(skuId: string, quantity: number) {
    if (pending) return;
    setPending(true); setError('');
    try { setBasket(await api<Basket>('cart', { operation: 'set', skuId, quantity })); }
    catch (failure) { setError(message(failure)); }
    finally { setPending(false); }
  }
  return <>
    <PageHeading title="Your cart" description={items.length ? 'Check the items and variations before you continue.' : undefined}>
      <Link className="btn secondary" href="/browse"><ArrowLeft size={17} /> Keep shopping</Link>
    </PageHeading>
    {!items.length ? <Empty title="Your cart is empty" description="Add a product to review the price and delivery options here." /> :
      <div className="two-column">
        <section className="panel cart-items" aria-label="Cart items">
          {error && <div className="notice error" role="alert">{error}</div>}
          {items.map(item => <ItemRow key={item.skuId} item={item} busy={pending} change={quantity => void change(item.skuId, quantity)} />)}
        </section>
        <div>
          <label className="cart-region">Estimate delivery to <select value={region} onChange={e => setRegion(e.target.value as Region)}>
            {regions.map(value => <option key={value}>{value}</option>)}
          </select></label>
          {quoted?.key === key && quoted.error ? <div className="notice error" role="alert">{quoted.error} <button className="text-btn" onClick={() => setRetry(value => value + 1)}>Retry price</button></div>
            : <PriceBox quote={quoted?.key === key ? quoted.data?.quote : undefined}>
              <Link className="btn primary wide" href="/checkout" onClick={startTask}>Continue to checkout <ArrowRight size={18} /></Link>
            </PriceBox>}
        </div>
      </div>}
  </>;
}

const steps = ['Review items', 'Delivery', 'Payment', 'Confirm order'];
export function Checkout() {
  return <SessionContent>{() => <CheckoutBody />}</SessionContent>;
}
function CheckoutBody() {
  const { session, basket, setBasket, navigate, log, finishTask, startTask } = useShop();
  const [step, setStep] = useState(0);
  const [address, setAddress] = useState<Address>(session!.profile.address);
  const [delivery, setDelivery] = useState<Delivery>('Standard delivery');
  const [payment, setPayment] = useState<Payment>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [quoted, setQuoted] = useState<{ key: string; data?: Basket; error?: string }>();
  const nonce = useRef(crypto.randomUUID());
  const formHeading = useRef<HTMLHeadingElement>(null);
  const [ready, setReady] = useState(false);
  const region = step === 0 ? undefined : address.region;
  const fingerprint = cartKey(basket?.items ?? []);
  const quoteKey = [fingerprint, region, delivery, payment, retry].join(':');
  const displayed = quoted?.key === quoteKey ? quoted.data : undefined;
  const quoteError = quoted?.key === quoteKey ? quoted.error : undefined;
  usePageEvent('checkout_started');
  useEffect(() => { startTask(); }, [startTask]);
  useEffect(() => { if (ready) formHeading.current?.focus(); }, [ready, step]);
  useEffect(() => {
    if (!fingerprint) return;
    const controller = new AbortController();
    api<Basket>('quote', { region, delivery, payment }, controller.signal)
      .then(data => setQuoted({ key: quoteKey, data }))
      .catch(error => { if (!controller.signal.aborted) setQuoted({ key: quoteKey, error: message(error) }); });
    return () => controller.abort();
  }, [quoteKey, region, delivery, payment, fingerprint]);
  function goTo(index: number) { setReady(true); setStep(index); setError(''); }
  async function next(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (step < 3) { goTo(step + 1); return; }
    if (!displayed || displayed.quote.estimated || !payment) return;
    setWorking(true); setError('');
    try {
      const order = await api<Order>('checkout', { address, delivery, payment, nonce: nonce.current,
        total: displayed.quote.total, cartKey: cartKey(displayed.items) });
      log('checkout_completed');
      finishTask();
      navigate('/orders/' + order.id + '/confirmation', { replace: true });
      setBasket({ items: [], quote: { subtotal: 0, shipping: 0, total: 0, discounts: [], estimated: true } });
    } catch (failure) {
      setError(message(failure));
      if (message(failure).includes('changed')) {
        try {
          setBasket(await api<Basket>('cart'));
          setRetry(value => value + 1);
        } catch { /* Keep the first error visible and allow retry. */ }
      }
    } finally { setWorking(false); }
  }
  if (!basket?.items.length) return <Empty title="Your cart is empty" description="Add an item before you check out." />;
  return <>
    <PageHeading title="Checkout" description="Demo checkout. The payment and delivery are simulated." />
    <ol className="stepper" aria-label="Checkout progress">{steps.map((label, index) => {
      const Icon = index < step ? Check : stepIcons[index];
      return <li key={label} className={index <= step ? 'step-current' : ''} aria-current={index === step ? 'step' : undefined}>
        <span><Icon size={18} /></span><strong>{label}</strong>
      </li>;
    })}</ol>
    <div className="two-column checkout-layout">
      <form className="panel checkout-form" onSubmit={next}>
        <h2 ref={formHeading} tabIndex={-1}>{steps[step]}</h2>
        {step === 0 && <div>{basket.items.map(item => <ItemRow key={item.skuId} item={item} />)}</div>}
        {step === 1 && <>
          <p className="muted">Use the saved demo address or enter another sample Malaysian address.</p>
          <AddressFields address={address} setAddress={setAddress} states={session!.states} />
          <fieldset className="selection-list">
            <legend>Delivery method</legend>
            {deliveryMethods.map(option => <label key={option}><input type="radio" name="delivery" value={option} checked={delivery === option} onChange={() => setDelivery(option)} />
              <Truck size={20} /><span><strong>{option}</strong><small>{option === 'Standard delivery' ? '2–4 business days' : '1–2 business days · +RM6.00'}</small></span>
            </label>)}
          </fieldset>
        </>}
        {step === 2 && <fieldset className="selection-list">
          <legend>Choose a demo payment method</legend>
          {methods.map(option => <label key={option}><input type="radio" name="payment" value={option} required checked={payment === option} onChange={() => setPayment(option)} />
            <CreditCard size={20} /><span><strong>{option}</strong><small>{option === 'Demo card' ? 'Uses a sample card. No card details needed.' : 'Simulates payment on delivery.'}</small></span>
          </label>)}
        </fieldset>}
        {step === 3 && <div className="confirm-review">
          <div><MapPin size={20} /><div><strong>{address.name}</strong><p>{address.street}, {address.postcode} {address.city}, {address.state}</p></div></div>
          <div><Truck size={20} /><strong>{delivery}</strong></div>
          <div><CreditCard size={20} /><strong>{payment}</strong></div>
          <div><ShoppingBag size={20} /><strong>{basket.items.reduce((sum, item) => sum + item.quantity, 0)} items</strong></div>
          {!displayed?.quote.estimated && displayed && <div className="confirm-total"><span>Total payable</span><strong>{money(displayed.quote.total)}</strong></div>}
        </div>}
        {error && <div className="notice error" role="alert">{error}</div>}
        <div className="checkout-buttons">
          {step === 0 ? <Link className="btn secondary" href="/cart"><ArrowLeft size={17} /> Back to cart</Link>
            : <button className="btn secondary" type="button" disabled={working} onClick={() => goTo(step - 1)}><ArrowLeft size={17} /> Back</button>}
          <button className="btn primary" type="submit" disabled={working || (step === 3 && (!displayed || displayed.quote.estimated))}>
            {step === 3 ? (working ? 'Placing order…' : 'Place demo order') : 'Continue to ' + ['delivery', 'payment', 'confirmation'][step]} <ArrowRight size={17} />
          </button>
        </div>
      </form>
      {quoteError ? <div className="notice error" role="alert">{quoteError} <button className="text-btn" onClick={() => setRetry(value => value + 1)}>Retry price</button></div> :
        <PriceBox quote={displayed?.quote} title="Order total">
          <p className="price-note"><ShieldCheck size={16} /> Secure demo. No payment is collected.</p>
        </PriceBox>}
    </div>
  </>;
}

export function OrderItems({ order }: { order: Order }) {
  return <section className="panel">
    <h2><Package size={20} /> Order items</h2>
    {order.items.map(item => <ItemRow key={item.skuId} item={item} />)}
  </section>;
}
