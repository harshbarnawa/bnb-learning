import { Crown, Check, ArrowRight, LifeBuoy } from 'lucide-react';
import { useCatalog, titleCase } from './projects';
import { Thumbnail } from './thumbnail';
import { useEffect, useState } from 'react';
import { api } from './api';
import type { Account } from './account';
export type Membership = {
  plan: 'FREE' | 'PLUS' | 'PRO';
  expiresAt: string | null;
  grants: { plan: string; startsAt: string; endsAt: string }[];
};
type Plan = {
  plan: Membership['plan'];
  amount: number | null;
  currency: string;
  days: number | null;
  available: boolean;
  mode?: 'TEST' | 'LIVE' | null;
};
type Payment = {
  id: string;
  plan: string;
  amount: number;
  currency: string;
  days: number;
  state: string;
  checkoutUrl: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
};
const label = (value: string) => (value === 'PLUS' ? 'Plus' : value === 'PRO' ? 'Pro' : 'Free');
const money = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 }).format(
    value / 100,
  );
const date = (value: string) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export function useMembership(userId?: string) {
  const [membership, setMembership] = useState<Membership | null>(null);
  useEffect(() => {
    let live = true;
    setMembership(null);
    if (!userId) return;
    const refresh = () =>
      api<Membership>('/subscriptions/me')
        .then((m) => {
          if (live) setMembership(m);
        })
        .catch(() => {
          if (live) setMembership(null);
        });
    void refresh();
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener('bnb-membership', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      live = false;
      window.removeEventListener('bnb-membership', refresh);
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);
  return membership;
}
export function tierAllows(actual: Membership['plan'], required: string) {
  return required === 'FREE' || actual === 'PRO' || (actual === 'PLUS' && required === 'PLUS');
}
export function Subscriptions({ account, onSignIn }: { account: Account | null; onSignIn: () => void }) {
  const { items } = useCatalog();
  const [plans, setPlans] = useState<Plan[]>([]),
    [membership, setMembership] = useState<Membership | null>(null),
    [history, setHistory] = useState<Payment[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function load() {
    setError('');
    try {
      const [p, m, h] = await Promise.all([
        api<Plan[]>('/subscriptions/plans'),
        account ? api<Membership>('/subscriptions/me') : Promise.resolve(null),
        account ? api<Payment[]>('/subscriptions/payments') : Promise.resolve([]),
      ]);
      setPlans(p);
      setMembership(m);
      setHistory(h);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load plans.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [account?.id]);
  async function start(plan: Plan) {
    if (!account) {
      onSignIn();
      return;
    }
    if (
      plan.amount === null ||
      !window.confirm(
        'Create a ' +
          label(plan.plan) +
          ' 30-day checkout for ' +
          money(plan.amount) +
          '? This is a one-time payment.',
      )
    )
      return;
    setBusy(plan.plan);
    setError('');
    setNotice('');
    try {
      const checkout = await api<Payment>('/subscriptions/checkout', 'POST', {
        plan: plan.plan,
        expectedAmount: plan.amount,
      });
      if (checkout.checkoutUrl) {
        location.assign(checkout.checkoutUrl);
        return;
      } else setNotice('Checkout is pending. Refresh its status before starting another payment.');
      await load();
    } catch (e) {
      await load();
      setError(e instanceof Error ? e.message : 'Could not create checkout.');
    } finally {
      setBusy('');
    }
  }
  async function refresh(id: string) {
    setBusy(id);
    setError('');
    setNotice('');
    try {
      const row = await api<Payment>('/subscriptions/payments/' + id + '/refresh', 'POST');
      if (row.state === 'PAID') window.dispatchEvent(new Event('bnb-membership'));
      setNotice(
        row.state === 'PAID'
          ? 'Payment verified and access activated.'
          : 'Payment status: ' + row.state.toLowerCase() + '.',
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not verify payment yet.');
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <div className="price-title">
        <span className="kicker">
          <Crown size={18} /> BNB PREMIUM
        </span>
        <h1>Choose your learning plan</h1>
        <p>30 days of access. Pay once through Razorpay. No automatic renewal.</p>
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="reward-feedback">
          {notice}
        </p>
      )}
      {account?.role === 'ADMIN' && (
        <section className="panel membership-banner">
          <div>
            <h2>Admin testing access</h2>
            <p>
              You can open all Plus and Pro projects without checkout. Your billing plan is shown separately.
            </p>
          </div>
          <a className="text-link" href="#premium">
            Test premium projects →
          </a>
        </section>
      )}
      {account && membership && (
        <section className="panel membership-banner">
          <div>
            <h2>Your plan: {label(membership.plan)}</h2>
            <p>
              {membership.expiresAt
                ? 'Active until ' + date(membership.expiresAt)
                : 'Free access to basic learning projects.'}
            </p>
          </div>
          <a href="#projects" className="primary">
            Explore projects →
          </a>
        </section>
      )}
      {loading ? (
        <p>Loading plans…</p>
      ) : (
        <div className="subscription-grid">
          {plans.map((p) => (
            <article className={'panel subscription-card ' + p.plan} key={p.plan}>
              <div className="line between">
                <h2>{label(p.plan)}</h2>
                {membership?.plan === p.plan ? (
                  <span>Current plan</span>
                ) : p.plan === 'PRO' ? (
                  <Crown />
                ) : null}
              </div>
              <p className="subscription-price">
                {p.amount === null ? 'Pricing pending' : money(p.amount)}
                <small>{p.plan === 'FREE' ? ' / forever' : ' / ' + p.days + ' days'}</small>
              </p>
              <ul>
                {(p.plan === 'FREE'
                  ? ['Free project library', 'XP, badges and streaks', 'Daily quizzes & credits']
                  : p.plan === 'PLUS'
                    ? ['Everything in Free', 'Free and Plus projects', 'Premium project rewards']
                    : ['Everything in Plus', 'All published project tiers', 'Exclusive Pro projects']
                ).map((x) => (
                  <li key={x}>
                    <Check size={15} />
                    {x}
                  </li>
                ))}
              </ul>
              {p.plan === 'FREE' ? (
                <a className="primary" href="#projects">
                  Explore free projects
                </a>
              ) : (
                <button className="primary" disabled={!p.available || !!busy} onClick={() => void start(p)}>
                  {!p.available
                    ? 'Coming soon'
                    : busy === p.plan
                      ? 'Preparing…'
                      : !account
                        ? 'Sign in to subscribe'
                        : membership?.plan === p.plan
                          ? 'Extend ' + label(p.plan)
                          : 'Get ' + label(p.plan)}
                </button>
              )}
              {p.plan === 'FREE' ? (
                <small>No payment required.</small>
              ) : (
                <small>
                  {p.mode === 'TEST'
                    ? 'Test checkout — no real payment.'
                    : 'View project phases in the catalog before buying.'}
                </small>
              )}
            </article>
          ))}
        </div>
      )}
      <section className="compare">
        <h2>Compare access</h2>
        <div className="plan-row">
          <strong>Included projects</strong>
          {['Free', 'Plus', 'Pro'].map((x) => (
            <b key={x}>{x}</b>
          ))}
        </div>
        {(['FREE', 'PLUS', 'PRO'] as const).map((tier) => (
          <div className="plan-row" key={tier}>
            <span>
              {titleCase(tier)} projects{' '}
              {items.length
                ? '(' + items.filter((x) => x.latestVersion.accessTier === tier).length + ')'
                : ''}
            </span>
            {(['FREE', 'PLUS', 'PRO'] as const).map((plan) => (
              <b key={plan}>{tierAllows(plan, tier) ? '✓' : '—'}</b>
            ))}
          </div>
        ))}
      </section>
      {!!items.some((x) => x.latestVersion.accessTier !== 'FREE') && (
        <section>
          <div className="line between">
            <h2>Explore premium projects</h2>
            <a className="text-link" href="#premium">
              View all →
            </a>
          </div>
          <div className="sample-projects">
            {['PLUS', 'PRO']
              .flatMap((t) => items.filter((x) => x.latestVersion.accessTier === t).slice(0, 2))
              .map((x) => (
                <a href={'#projects/' + x.slug} key={x.slug}>
                  <Thumbnail slug={x.slug} />
                  <small>{x.latestVersion.accessTier}</small>
                  <h3>{x.title}</h3>
                </a>
              ))}
          </div>
        </section>
      )}
      <section className="panel">
        <h2>Redeem your credits</h2>
        <p>
          When a subscription reward is available, redeem earned credits to activate premium access directly.
          No payment or shipping details are needed.
        </p>
        <a className="text-link" href="#redeem">
          Browse rewards →
        </a>
      </section>
      {account && (
        <section className="panel">
          <div className="admin-row">
            <h2>Payment history</h2>
            <button disabled={!!busy} onClick={() => void load()}>
              Refresh list
            </button>
          </div>
          {!history.length ? (
            <p>No payment checkouts yet.</p>
          ) : (
            history.map((p) => (
              <div className="admin-project" key={p.id}>
                <div className="admin-row">
                  <div>
                    <strong>
                      {label(p.plan)} · {money(p.amount)}
                    </strong>
                    <p className="small">
                      {date(p.createdAt)} · {p.state}
                    </p>
                    {p.state === 'CREATING' && (
                      <p className="small">Waiting for gateway confirmation. Do not pay again.</p>
                    )}
                  </div>
                  <div className="admin-actions">
                    {p.checkoutUrl && p.state === 'PENDING' && (
                      <a className="primary" href={p.checkoutUrl} target="_blank" rel="noopener noreferrer">
                        Open secure checkout ↗
                      </a>
                    )}
                    {['CREATING', 'PENDING'].includes(p.state) && (
                      <button disabled={!!busy} onClick={() => void refresh(p.id)}>
                        Check payment
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      )}
      <Help embedded />
    </>
  );
}

export function Help({ embedded = false }: { embedded?: boolean }) {
  return (
    <section className="faq">
      {!embedded && <h1>Help &amp; support</h1>}
      <h2>Frequently asked questions</h2>
      {[
        [
          'How do I start a project?',
          'Open Projects, choose a project to preview the curriculum, then select Start project. Sign in to save your work.',
        ],
        [
          'How do I verify my work?',
          'Use the GitHub instructions in your workspace. Push your changes to the default branch before verifying. The project preview shows when checks are unavailable.',
        ],
        [
          'What happens when my pass ends?',
          'Your account keeps its progress, XP and badges. Premium tasks require an active pass with the right access level. No automatic renewal is scheduled.',
        ],
        [
          'Can I use credits instead of paying?',
          'Open the Redeem store to check the current price and stock for a Plus pass. Redeeming credits keeps your XP intact.',
        ],
        [
          'My payment is pending. What should I do?',
          'Sign in, open Plans & pricing and choose Check payment in Payment history. Wait for confirmation before attempting another payment.',
        ],
      ].map(([question, answer]) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
      {!embedded && (
        <div className="line">
          <LifeBuoy size={17} />{' '}
          <a className="text-link" href="https://boardnbyte.vercel.app/" target="_blank" rel="noreferrer">
            Visit Board N Byte for support ↗
          </a>
        </div>
      )}
    </section>
  );
}
