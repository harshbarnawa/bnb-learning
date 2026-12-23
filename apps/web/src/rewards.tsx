import { Crown, Gift } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from './api';

type Reward = {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: 'MERCHANDISE' | 'SUBSCRIPTION';
  creditCost: number;
  stock: number;
  subscriptionPlan: string | null;
  subscriptionDays: number | null;
};
type Status = 'REQUESTED' | 'PROCESSING' | 'FULFILLED' | 'CANCELLED';
type Redemption = {
  id: string;
  rewardTitle: string;
  creditCost: number;
  status: Status;
  reference: string | null;
  createdAt: string;
  events: { id: string; status: Status; createdAt: string }[];
};
export type CreditEvent = {
  id: string;
  delta: number;
  kind: 'CHECK_IN' | 'QUIZ' | 'IDEA' | 'PROJECT' | 'VERIFIED_TASK' | 'REDEMPTION' | 'REFUND' | 'OTHER';
  createdAt: string;
};
type Learner = { id: string; name: string; phone: string | null };
const statusLabel: Record<Status, string> = {
  REQUESTED: 'Requested',
  PROCESSING: 'Processing',
  FULFILLED: 'Fulfilled',
  CANCELLED: 'Cancelled',
};
export const eventLabel: Record<CreditEvent['kind'], string> = {
  CHECK_IN: 'Daily check-in',
  QUIZ: 'Daily quiz',
  IDEA: 'Idea selected',
  PROJECT: 'Project completed',
  VERIFIED_TASK: 'Verified task',
  REDEMPTION: 'Reward redemption',
  REFUND: 'Redemption refund',
  OTHER: 'Credit adjustment',
};
const date = (value: string) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function RewardStore({
  page,
  account,
  credits,
  onSignIn,
  onBalanceChange,
}: {
  page: string;
  account: Learner | null;
  credits: number | null;
  onSignIn: () => void;
  onBalanceChange: () => void;
}) {
  const [catalog, setCatalog] = useState<Reward[]>([]),
    [history, setHistory] = useState<Redemption[]>([]),
    [ledger, setLedger] = useState<CreditEvent[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Reward | null>(null),
    [recipient, setRecipient] = useState(''),
    [address, setAddress] = useState(''),
    [phone, setPhone] = useState(''),
    [requestKey, setRequestKey] = useState(''),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState(''),
    [cancelId, setCancelId] = useState('');
  const userId = account?.id;
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      api<Reward[]>('/rewards'),
      userId ? api<Redemption[]>('/redemptions') : Promise.resolve([]),
      userId ? api<CreditEvent[]>('/credits/history') : Promise.resolve([]),
    ])
      .then(([items, orders, events]) => {
        if (active) {
          setCatalog(items);
          setHistory(orders);
          setLedger(events);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not load rewards.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, revision, credits]);
  useEffect(() => {
    setSelected(null);
    setCancelId('');
    setHistory([]);
    setLedger([]);
    setMessage('');
    setFormError('');
  }, [userId]);
  function start(reward: Reward) {
    if (!account) {
      onSignIn();
      return;
    }
    setSelected(reward);
    requestAnimationFrame(() =>
      document.querySelector('.reward-confirm')?.scrollIntoView({ block: 'center' }),
    );
    setRecipient(account.name);
    setPhone(account.phone ?? '');
    setAddress('');
    setRequestKey(crypto.randomUUID());
    setFormError('');
    setMessage('');
  }
  function reload() {
    setRevision((n) => n + 1);
    onBalanceChange();
  }
  async function redeem(e: FormEvent) {
    e.preventDefault();
    if (!selected || !account || busy) return;
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      const result = await api<{ redemption: Redemption; replayed: boolean }>('/redemptions', 'POST', {
        rewardId: selected.id,
        expectedCreditCost: selected.creditCost,
        idempotencyKey: requestKey,
        ...(selected.kind === 'MERCHANDISE' ? { shipping: { recipient, address, phone } } : {}),
      });
      setMessage(
        selected.kind === 'SUBSCRIPTION' && result.redemption.status === 'FULFILLED'
          ? 'Subscription access activated. View your plan in Subscriptions.'
          : result.redemption.status === 'REQUESTED'
            ? 'Redemption requested. Your credits have been reserved and the request is awaiting review.'
            : 'This redemption request already exists. Check your history.',
      );
      setSelected(null);
      setAddress('');
      setPhone('');
      setRecipient('');
      reload();
      window.dispatchEvent(new Event('bnb-membership'));
    } catch (e) {
      setFormError(
        e instanceof Error ? e.message : 'Could not submit redemption. Retry using the same request.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function cancel(id: string) {
    if (busy) return;
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      await api('/redemptions/' + encodeURIComponent(id) + '/cancel', 'POST');
      setMessage('Request cancelled. Credits returned to your balance.');
      setCancelId('');
      reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not cancel the request.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {page === 'redeem' && (
        <section className="panel reward-store">
          <div className="section-title">
            <div>
              <h2>Rewards store</h2>
              <p>Redeem earned credits for available rewards.</p>
            </div>
            <button onClick={reload} disabled={loading || busy}>
              Refresh
            </button>
          </div>
          {message && (
            <p className="reward-feedback" role="status">
              {message}
            </p>
          )}
          {error ? (
            <div role="alert">
              <p>{error}</p>
              <button onClick={reload}>Retry</button>
            </div>
          ) : loading ? (
            <p role="status">Loading rewards…</p>
          ) : !catalog.length ? (
            <div className="reward-empty">
              <h3>No rewards available yet</h3>
              <p>
                Keep learning and saving credits. Merchandise and subscription rewards will appear once they
                are approved and published.
              </p>
            </div>
          ) : (
            <div className="reward-grid">
              {catalog.map((reward) => {
                const insufficient = credits !== null && credits < reward.creditCost;
                return (
                  <article className="reward-card" key={reward.id}>
                    <div className="pass-art">
                      {reward.kind === 'SUBSCRIPTION' ? (
                        <>
                          <Crown size={42} />
                          <b>BNB {reward.subscriptionPlan}</b>
                          <small>{reward.subscriptionDays} DAY PASS</small>
                        </>
                      ) : (
                        <Gift size={52} />
                      )}
                    </div>
                    <div className="reward-info">
                      <span className="reward-type">
                        {reward.kind === 'SUBSCRIPTION'
                          ? 'Subscription · ' + reward.subscriptionDays + ' days'
                          : 'Merchandise'}
                      </span>
                      <h3>{reward.title}</h3>
                      <p>{reward.description}</p>
                      <div className="reward-price">
                        {reward.creditCost.toLocaleString()} <small>credits</small>
                      </div>
                      <small>{reward.stock === 0 ? 'Out of stock' : reward.stock + ' available'}</small>
                      {credits !== null && (
                        <progress max={reward.creditCost} value={Math.min(credits, reward.creditCost)} />
                      )}
                      {insufficient && credits !== null && (
                        <a className="text-link" href="#earn">
                          Earn {reward.creditCost - credits} more credits →
                        </a>
                      )}
                      <button
                        className="primary"
                        disabled={
                          busy || reward.stock === 0 || (!!account && (insufficient || credits === null))
                        }
                        onClick={() => start(reward)}
                      >
                        {reward.stock === 0
                          ? 'Out of stock'
                          : !account
                            ? 'Sign in to redeem'
                            : insufficient
                              ? 'Not enough credits'
                              : 'Redeem reward'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {selected && account && (
            <form className="reward-confirm account-form" onSubmit={redeem}>
              <h3>Confirm redemption: {selected.title}</h3>
              <p>
                <strong>{selected.creditCost} credits</strong> will be deducted when you submit.{' '}
                {selected.kind === 'SUBSCRIPTION'
                  ? 'Your subscription access will activate immediately; this redemption cannot be cancelled.'
                  : 'You can cancel before processing starts.'}
              </p>
              {selected.kind === 'MERCHANDISE' && (
                <>
                  <label>
                    Recipient name
                    <input
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      required
                      minLength={2}
                      maxLength={100}
                      autoComplete="name"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    Delivery phone
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      minLength={7}
                      maxLength={24}
                      autoComplete="tel"
                      type="tel"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    Full delivery address
                    <textarea
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      required
                      minLength={12}
                      maxLength={500}
                      autoComplete="street-address"
                      rows={4}
                      placeholder="Street, city, state, postal code and country"
                      disabled={busy}
                    />
                  </label>
                  <small>
                    Delivery details are visible only to authorized fulfillment staff and are cleared after
                    fulfillment or cancellation.
                  </small>
                </>
              )}
              {formError && <p role="alert">{formError}</p>}
              <div className="reward-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSelected(null);
                    setAddress('');
                    setFormError('');
                  }}
                >
                  Back
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? 'Submitting…' : 'Confirm redemption'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
      {account && page === 'orders' && (
        <>
          <section className="panel">
            <div className="section-title">
              <div>
                <h2>My redemptions</h2>
                <p>Track requests and delivery status.</p>
              </div>
            </div>
            {!selected && formError && <p role="alert">{formError}</p>}
            {loading ? (
              <p>Loading requests…</p>
            ) : error ? (
              <p>Request history is unavailable.</p>
            ) : !history.length ? (
              <p>No redemption requests yet.</p>
            ) : (
              <div className="redemption-list">
                {history.map((order) => (
                  <article className="redemption-row" key={order.id}>
                    <div className="redemption-main">
                      <div>
                        <h3>{order.rewardTitle}</h3>
                        <p>
                          {order.creditCost} credits · {date(order.createdAt)}
                        </p>
                      </div>
                      <span className={'redemption-status status-' + order.status.toLowerCase()}>
                        {statusLabel[order.status]}
                      </span>
                    </div>
                    {order.reference && <p className="small">Fulfillment reference: {order.reference}</p>}
                    {order.status === 'CANCELLED' && <p className="small">Credits refunded.</p>}
                    <details>
                      <summary>Request timeline</summary>
                      <ul>
                        {order.events.map((event) => (
                          <li key={event.id}>
                            {statusLabel[event.status]} · {date(event.createdAt)}
                          </li>
                        ))}
                      </ul>
                    </details>
                    {order.status === 'REQUESTED' &&
                      (cancelId === order.id ? (
                        <div className="reward-actions">
                          <button disabled={busy} onClick={() => setCancelId('')}>
                            Keep request
                          </button>
                          <button className="primary" disabled={busy} onClick={() => void cancel(order.id)}>
                            Confirm cancellation
                          </button>
                        </div>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => {
                            setCancelId(order.id);
                            setFormError('');
                          }}
                        >
                          Cancel request
                        </button>
                      ))}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {account && page === 'credits' && (
        <>
          <section className="panel">
            <h2>Credit history</h2>
            {loading ? (
              <p>Loading credit history…</p>
            ) : error ? (
              <p>Credit history is unavailable.</p>
            ) : !ledger.length ? (
              <p>No credit activity yet. Complete a project to start earning.</p>
            ) : (
              <div className="credit-ledger">
                {ledger.map((event) => (
                  <div key={event.id} className="credit-ledger-row">
                    <div>
                      <strong>{eventLabel[event.kind]}</strong>
                      <p className="small">{date(event.createdAt)}</p>
                    </div>
                    <strong className={event.delta > 0 ? 'credit-positive' : 'credit-negative'}>
                      {event.delta > 0 ? '+' : ''}
                      {event.delta} credits
                    </strong>
                  </div>
                ))}
              </div>
            )}
            {ledger.length === 100 && <small>Showing the most recent 100 credit events.</small>}
          </section>
        </>
      )}
    </>
  );
}
