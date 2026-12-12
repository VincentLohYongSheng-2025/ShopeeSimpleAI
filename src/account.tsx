import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Check, ChevronRight, CircleHelp, ClipboardList, Download, MapPin, Package, RotateCcw, Truck } from 'lucide-react';
import { api, message, useResource } from './client.ts';
import { dateLabel, money } from './domain.ts';
import type { Order, Profile, Status } from './domain.ts';
import { OrderItems, SessionContent } from './purchase.tsx';
import { AddressFields, Empty, Link, PageHeading, PriceBox, Resource, usePageEvent, useShop } from './ui.tsx';

const orderDescriptions: Record<Status, string> = {
  Confirmed: 'Your demo order is confirmed and waiting to ship.',
  Shipped: 'Your demo parcel is on its way.',
  Delivered: 'Your demo parcel was delivered.',
  Cancelled: 'This demo order was cancelled.',
  'Return requested': 'Your demo return request has been recorded.',
};
function StatusTag({ status }: { status: Status }) {
  return <span className={'status-tag status-' + status.toLowerCase().replace(' ', '-')}>{status}</span>;
}
export function Orders({ mode }: { mode: string | null }) {
  return <SessionContent>{() => <OrderList mode={mode} />}</SessionContent>;
}
function OrderList({ mode }: { mode: string | null }) {
  const state = useResource<Order[]>('orders');
  usePageEvent(mode === 'track' ? 'tracking_accessed' : 'orders_viewed');
  return <>
    <PageHeading title={mode === 'return' ? 'Returns and cancellations' : mode === 'track' ? 'Track an order' : 'My orders'}
      description={mode === 'return' ? 'Choose an eligible demo order to request a return or cancellation.' : 'View your purchases and their simulated delivery status.'}>
      <Link className="btn secondary" href={mode ? '/orders' : '/help'}>{mode ? <ClipboardList size={18} /> : <CircleHelp size={18} />}{mode ? 'All orders' : 'Get help'}</Link>
    </PageHeading>
    <Resource state={state}>{orders => {
      const visible = mode === 'return' ? orders.filter(o => o.status === 'Delivered' || o.status === 'Confirmed') : orders;
      return visible.length ? <div className="order-list">
        {visible.map(order => <Link className="order-card" key={order.id} href={'/orders/' + order.id + (mode === 'return' ? '?view=return' : '')}>
          <img src={order.items[0]?.sku.image ?? order.items[0]?.product.image} alt="" />
          <div><strong>{order.items[0]?.product.name}{order.items.length > 1 ? ' +' + (order.items.length - 1) : ''}</strong>
            <p>{order.id} · {dateLabel(order.createdAt)}</p></div>
          <StatusTag status={order.status} /><strong>{money(order.quote.total)}</strong><ChevronRight size={19} />
        </Link>)}
      </div> : <Empty title={mode === 'return' ? 'No eligible orders' : 'No orders yet'} description={mode === 'return' ?
        'Confirmed orders can be cancelled. Delivered orders can be returned in the demo.' : 'Your orders will appear here after checkout.'}
        href={mode ? '/orders' : '/browse'} label={mode ? 'View all orders' : 'Browse products'} />;
    }}</Resource>
  </>;
}

export function OrderPage({ id, confirmation, support }: { id: string; confirmation?: boolean; support?: boolean }) {
  return <SessionContent>{() => <OrderLoaded key={id} id={id} confirmation={confirmation} support={support} />}</SessionContent>;
}
function OrderLoaded({ id, confirmation, support }: { id: string; confirmation?: boolean; support?: boolean }) {
  const state = useResource<Order>('orders/' + encodeURIComponent(id));
  usePageEvent(confirmation ? 'order_confirmation_viewed' : 'tracking_accessed', id);
  return <Resource state={state}>{order => confirmation ? <Confirmation order={order} /> : <Tracking order={order} support={support} />}</Resource>;
}

function Confirmation({ order }: { order: Order }) {
  return <>
    <div className="confirmation-banner">
      <span><Check size={30} /></span><h1>Demo order placed</h1>
      <p>Your confirmation is saved under {order.id}.</p>
      <div className="button-row">
        <Link className="btn primary" href={'/orders/' + order.id}><Truck size={18} /> Track order</Link>
        <Link className="btn secondary" href="/browse">Continue shopping <ArrowRight size={17} /></Link>
      </div>
    </div>
    <div className="two-column"><OrderItems order={order} /><PriceBox quote={order.quote} title="Order total" /></div>
  </>;
}
function Tracking({ order, support }: { order: Order; support?: boolean }) {
  const [current, setCurrent] = useState(order);
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const { notice } = useShop();
  const eligible = current.status === 'Confirmed' ? 'cancel' : current.status === 'Delivered' ? 'return' : undefined;
  async function request() {
    if (!eligible || working) return;
    setWorking(true); setError('');
    try {
      setCurrent(await api<Order>('orders/' + current.id, { action: eligible }));
      notice(eligible === 'cancel' ? 'Demo order cancelled.' : 'Demo return requested.');
      setConfirm(false);
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(false); }
  }
  return <>
    <PageHeading title="Track order" description={current.id + ' · Placed ' + dateLabel(current.createdAt)}>
      <Link className="btn secondary" href="/orders">All orders <ArrowRight size={17} /></Link>
    </PageHeading>
    <div className="two-column">
      <div className="order-main">
        <section className="panel tracking-panel">
          <div className="tracking-heading"><div><h2>Delivery status</h2><p>{orderDescriptions[current.status]}</p></div><StatusTag status={current.status} /></div>
          <ol className="timeline">{[...current.events].reverse().map(event => <li key={event.status}>
            <span className="timeline-dot"><Check size={15} /></span><div><strong>{event.status}</strong><p>{dateLabel(event.at)}</p></div>
          </li>)}</ol>
        </section>
        <OrderItems order={current} />
      </div>
      <div className="order-main">
        <section className="panel"><h2><MapPin size={20} /> Delivery address</h2>
          <strong>{current.address.name}</strong><p>{current.address.street}<br />{current.address.postcode} {current.address.city}<br />{current.address.state}, Malaysia</p>
          <p className="muted">{current.delivery} · {current.payment}</p>
        </section>
        <PriceBox quote={current.quote} title="Order total" />
        {(eligible || support) && <section className="panel">
          <h2><RotateCcw size={20} /> Order assistance</h2>
          {eligible ? <>
            <p>{eligible === 'cancel' ? 'Confirmed orders are eligible for simulated cancellation.' : 'Delivered orders are eligible for a simulated return.'}</p>
            {!confirm ? <button className="btn secondary" onClick={() => setConfirm(true)}>{eligible === 'cancel' ? 'Cancel demo order' : 'Request demo return'}</button>
              : <div className="confirm-action"><p>{eligible === 'cancel' ? 'Cancel this demo order?' : 'Submit a return for this demo order?'}</p>
                <button className="btn secondary" disabled={working} onClick={() => setConfirm(false)}>Go back</button>
                <button className="btn primary" disabled={working} onClick={() => void request()}>{working ? 'Saving…' : 'Confirm ' + (eligible === 'cancel' ? 'cancellation' : 'return')}</button>
              </div>}
          </> : <p>Returns are available after delivery. Only confirmed orders can be cancelled.</p>}
          {error && <div className="notice error" role="alert">{error}</div>}
        </section>}
      </div>
    </div>
  </>;
}

export function Account() { return <SessionContent>{() => <AccountForm />}</SessionContent>; }
function AccountForm() {
  const { session, setProfile, notice } = useShop();
  const [profile, setDraft] = useState<Profile>(session!.profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const updated = await api<Profile>('profile', profile);
      setProfile(updated); setDraft(updated); notice('Your demo profile is saved.');
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeading title="Your account" description="This browser has a private demo profile and order history." />
    <div className="two-column">
      <form className="panel account-form" onSubmit={save}>
        <h2>Profile details</h2>
        <label>Display name<input required maxLength={80} value={profile.name} onChange={e => setDraft({ ...profile, name: e.target.value })} /></label>
        <h2>Saved demo address</h2>
        <p className="muted">Use sample data for your demo address.</p>
        <AddressFields address={profile.address} setAddress={address => setDraft({ ...profile, address })} states={session!.states} />
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save details'} <Check size={17} /></button>
      </form>
      <section className="panel">
        <h2>Demo activity</h2>
        <p>View your session’s recorded interactions for usability testing.</p>
        <a className="btn secondary" download="shopsimple-activity.json" href="/api/analytics"><Download size={17} /> Download event log</a>
      </section>
    </div>
  </>;
}
export function Help() {
  return <>
    <PageHeading title="How can we help?" description="Find quick answers about shopping, price estimates and demo orders." />
    <div className="help-grid">
      <Link className="panel help-link" href="/orders?view=track"><Truck size={24} /><strong>Track a parcel</strong><ArrowRight size={18} /></Link>
      <Link className="panel help-link" href="/orders?view=return"><RotateCcw size={24} /><strong>Returns and cancellations</strong><ArrowRight size={18} /></Link>
      <Link className="panel help-link" href="/browse"><Package size={24} /><strong>Browse products</strong><ArrowRight size={18} /></Link>
    </div>
    <section className="panel faqs"><h2>Frequently asked questions</h2>
      <details><summary>How do I search in my own words?</summary><p>Describe what you need in the universal search bar. Include a budget or a use case if you have one. Common English and Bahasa Melayu shopping requests are supported.</p></details>
      <details><summary>How is my total calculated?</summary><p>TruePrice uses the selected variant and quantity, delivery region and eligible discounts. The total is confirmed after you choose delivery and payment.</p></details>
      <details><summary>How do I compare products?</summary><p>Select Compare on up to three product cards, then open the comparison tray to see prices and specifications side by side.</p></details>
      <details><summary>Will my order be shipped?</summary><p>Orders, payments, deliveries and return requests are simulated. Use the existing sample orders to try different delivery statuses.</p></details>
    </section>
  </>;
}
