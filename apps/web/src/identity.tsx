import { useEffect, useState } from 'react';
import { api } from './api';
export function useOptions() {
  const [options, set] = useState({ google: false, github: false, email: false });
  useEffect(() => {
    api<typeof options>('/auth/options')
      .then(set)
      .catch(() => {});
  }, []);
  return options;
}
export function EmailNotice() {
  const options = useOptions();
  const [status, set] = useState(''),
    [busy, wait] = useState(false);
  if (!options.email) return null;
  return (
    <section className="panel">
      <h2>Confirm your email</h2>
      <p role="status">
        {status || 'Open your confirmation email to verify this account. Links expire in 30 minutes.'}
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await api('/auth/resend', 'POST');
            set('Check your inbox for a new confirmation link.');
          } catch {
            set('Could not send a link. Try again later.');
          } finally {
            wait(false);
          }
        }}
      >
        Resend confirmation
      </button>
    </section>
  );
}
export function AccountAction() {
  const [route] = useState(() => location.hash);
  const [status, set] = useState(''),
    [busy, wait] = useState(false),
    [done, finish] = useState(false);
  const action = /^#(verify|reset)\/([a-f0-9]{64})$/.exec(route);
  useEffect(() => {
    if (action || route.startsWith('#login-')) history.replaceState(null, '', '#home');
  }, [route]);
  if (route === '#login-existing')
    return <p role="alert">This email already has an account. Sign in with your original method.</p>;
  if (route === '#login-error')
    return (
      <p role="alert">Sign-in could not be completed. Check your provider’s verified email and try again.</p>
    );
  if (!action) return null;
  const reset = action[1] === 'reset';
  return (
    <section className="panel">
      <h2>{reset ? 'Reset password' : 'Confirm email'}</h2>
      {done ? (
        <p role="status">
          {reset ? 'Password updated. Sign in again.' : 'Your email is confirmed.'}{' '}
          <a className="text-link" href="/">
            Continue
          </a>
        </p>
      ) : (
        <form
          className="account-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const password = new FormData(e.currentTarget).get('password');
            wait(true);
            try {
              await api('/auth/' + action[1], 'POST', { token: action[2], password });
              finish(true);
            } catch (e) {
              set(e instanceof Error ? e.message : 'Try again later.');
            } finally {
              wait(false);
            }
          }}
        >
          {reset && (
            <label>
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
          )}
          <button className="primary" disabled={busy}>
            {reset ? 'Save new password' : 'Confirm my email'}
          </button>
          {status && <p role="alert">{status}</p>}
        </form>
      )}
    </section>
  );
}
