import { useSpace } from './space';
import { DailyActions, useWallet } from './daily';
import { Ideas } from './ideas';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AchievementGrid, LevelCard, ProjectBadges } from './progress';
import { paths } from './projects';
export type Account = {
  emailVerifiedAt: string | null;
  id: string;
  email: string;
  username: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  role: 'STUDENT' | 'ADMIN';
};
import { useOptions } from './identity';
import { api } from './api';
export { api } from './api';
import { RewardStore } from './rewards';

export function Avatar({ account }: { account: Pick<Account, 'name' | 'username' | 'avatarUrl'> }) {
  return account.avatarUrl ? (
    <img className="account-avatar" src={account.avatarUrl} alt="Profile photo" />
  ) : (
    <span className="account-avatar initials">
      {(account.name || account.username).slice(0, 2).toUpperCase()}
    </span>
  );
}
export function AuthForm({
  mode,
  onMode,
  onSuccess,
}: {
  mode: 'login' | 'register';
  onMode: () => void;
  onSuccess: (account: Account) => void;
}) {
  const options = useOptions();
  const [forgot, setForgot] = useState(false),
    [notice, setNotice] = useState('');
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState(''),
    [username, setUsername] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (forgot) {
        await api('/auth/forgot', 'POST', { email });
        setNotice('If this email has a password account, check your inbox for a reset link.');
        return;
      }
      const account = await api<Account>(
        '/auth/' + mode,
        'POST',
        mode === 'register' ? { email, password, name, username } : { email, password },
      );
      setPassword('');
      onSuccess(account);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      {!forgot && (options.github || options.google) && (
        <div className="providers">
          {options.google && <a href="/api/v1/auth/google/start">Continue with Google</a>}
          {options.github && <a href="/api/v1/auth/github/start">Continue with GitHub</a>}
          <small>or use your email</small>
        </div>
      )}
      {mode === 'register' && (
        <>
          <label>
            Full name
            <input
              required
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Username
            <input
              required
              pattern="[a-z0-9_]{3,24}"
              maxLength={24}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your_username"
            />
          </label>
        </>
      )}
      <label>
        Email
        <input
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {!forgot && (
        <label>
          Password
          <input
            type="password"
            required
            minLength={mode === 'register' ? 12 : 1}
            maxLength={128}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}
      {mode === 'register' && (
        <small>Use at least 12 characters. {options.email ? 'Check your inbox after signing up.' : ''}</small>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy
          ? 'Please wait…'
          : forgot
            ? 'Send reset link'
            : mode === 'register'
              ? 'Create account'
              : 'Sign in'}
      </button>
      {notice && <p role="status">{notice}</p>}
      {mode === 'login' && options.email && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setForgot(!forgot);
            setPassword('');
            setNotice('');
            setError('');
          }}
        >
          {forgot ? 'Back to sign in' : 'Forgot password?'}
        </button>
      )}
      {!forgot && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError('');
            setPassword('');
            onMode();
          }}
        >
          {mode === 'register' ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </button>
      )}
    </form>
  );
}
export function Profile({ account, onUpdate }: { account: Account; onUpdate: (a: Account) => void }) {
  const { preferences: p, reload } = useSpace();
  const [details, setDetails] = useState({
    bio: p.bio,
    college: p.college,
    location: p.location,
    github: p.github,
    linkedin: p.linkedin,
    website: p.website,
  });
  const [name, setName] = useState(account.name),
    [username, setUsername] = useState(account.username),
    [phone, setPhone] = useState(account.phone ?? ''),
    [avatarUrl, setAvatar] = useState(account.avatarUrl),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  async function photo(file: File | undefined) {
    if (!file) return;
    setMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 128 * 1024) {
      setMessage('Choose a PNG, JPEG or WebP under 128 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatar(String(reader.result));
    reader.onerror = () => setMessage('Could not read image.');
    reader.readAsDataURL(file);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const updated = await api<Account>('/profile', 'PATCH', {
        name,
        username,
        phone: phone.trim() || null,
        avatarUrl,
        details,
      });
      onUpdate(updated);
      reload();
      setMessage('Profile saved.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <h1>Profile settings</h1>
        <p>Choose what appears on your developer profile. Your email and phone stay private.</p>
      </div>
      <section className="panel profile">
        <div className="profile-header">
          <Avatar account={{ ...account, avatarUrl }} />
          <div>
            <h2>{account.name}</h2>
            <p>@{account.username}</p>
          </div>
        </div>
        <form className="account-form" onSubmit={save}>
          <label>
            Profile photo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void photo(e.target.files?.[0])}
            />
          </label>
          <button type="button" disabled={!avatarUrl} onClick={() => setAvatar(null)}>
            Remove photo
          </button>
          <label>
            Full name
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Username
            <input
              required
              pattern="[a-z0-9_]{3,24}"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          {(
            [
              ['bio', 'Bio', 300],
              ['college', 'College', 100],
              ['location', 'Location', 80],
              ['github', 'GitHub URL', 200],
              ['linkedin', 'LinkedIn URL', 200],
              ['website', 'Portfolio URL', 250],
            ] as const
          ).map(([key, label, maxLength]) => (
            <label key={key}>
              {label}
              <input
                type={label.includes('URL') ? 'url' : 'text'}
                maxLength={maxLength}
                value={details[key]}
                onChange={(e) => setDetails({ ...details, [key]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Email
            <input readOnly type="email" value={account.email} />
            <small>Email changes will require verification when available.</small>
          </label>
          <label>
            Phone
            <input type="tel" maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {message && <p role="status">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </section>
    </>
  );
}
type PageProps = { account: Account | null; onSignIn: () => void };
export function RewardsPage({ account, onSignIn }: PageProps) {
  const { progress: p } = useSpace();
  return (
    <>
      <div className="page-heading">
        <h1>XP &amp; badges</h1>
        <p>
          Earn XP by verifying tasks. Your XP determines your level and stays with you when you spend credits.
        </p>
      </div>
      {account ? (
        p ? (
          <>
            <LevelCard progress={p} />
            <AchievementGrid progress={p} />
            <ProjectBadges progress={p} />
            <section className="surface">
              <h2>Learning path badges</h2>
              {paths.map((path) => {
                const done = path.slugs.filter((slug) =>
                  p.projects.some((x) => x.slug === slug && x.completed),
                ).length;
                return (
                  <a key={path.name} href="#paths" className="mini-row line">
                    <strong>{path.name}</strong>
                    <span>
                      {done === path.slugs.length
                        ? '✓ Badge earned'
                        : done + ' / ' + path.slugs.length + ' projects'}
                    </span>
                  </a>
                );
              })}
            </section>
          </>
        ) : (
          <p role="status">Loading your progress…</p>
        )
      ) : (
        <button className="primary" onClick={onSignIn}>
          Sign in to see your progress
        </button>
      )}
      <p>
        <a className="text-link" href="#redeem">
          View and redeem credits →
        </a>
      </p>
    </>
  );
}
export function RedeemPage({ page, account, onSignIn }: PageProps & { page: string }) {
  const { wallet, refresh } = useWallet();
  return (
    <>
      <div className="store-head">
        <div>
          <span className="kicker">BNB REWARDS</span>
          <h1>{page === 'earn' ? 'Earn credits' : 'Redeem store'}</h1>
          <p>Spend credits on rewards. Your XP stays with you.</p>
        </div>
        {account ? (
          <a href="#credits" className="big-balance">
            <strong>{wallet?.balance.toLocaleString() ?? '…'}</strong> available credits
          </a>
        ) : (
          <button className="primary" onClick={onSignIn}>
            Sign in to view balance
          </button>
        )}
      </div>
      <div className="category-tabs">
        {[
          ['redeem', 'Redeem'],
          ['earn', 'Earn credits'],
          ['orders', 'My orders'],
          ['credits', 'Credit history'],
        ].map(([id, label]) => (
          <a href={'#' + id} key={id} aria-current={id === page ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </div>
      {page !== 'earn' ? (
        <RewardStore
          page={page}
          key={account?.id ?? 'guest'}
          account={account}
          credits={wallet?.balance ?? null}
          onSignIn={onSignIn}
          onBalanceChange={refresh}
        />
      ) : (
        <>
          {account && <DailyActions />}
          <div className="earn-grid">
            {[
              ['Daily check-in', '1', 'Open BNB Learning while signed in to earn your daily credit automatically.', 'dashboard'],
              ['Daily quiz', '5', 'Answer all three questions correctly.', 'quiz'],
              ['Basic project', '1', 'Complete every verified task.', 'projects'],
              ['Intermediate project', '2', 'Finish a free intermediate project.', 'projects'],
              ['Advanced or premium', '5', 'Verify your final task to earn project credits.', 'projects'],
            ].map(([name, n, hint, id]) => (
              <a key={name} className="surface" href={'#' + id}>
                <strong>+{n}</strong>
                <h3>{name}</h3>
                <p>{hint}</p>
              </a>
            ))}
          </div>
          <Ideas key={account?.id} signedIn={!!account} onSignIn={onSignIn} />
        </>
      )}
    </>
  );
}
