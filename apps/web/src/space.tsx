import { createContext, useState, useEffect, useRef, useContext, useCallback, type ReactNode } from 'react';
import { api, ApiError } from './api';
import type { Progress } from './progress';
import { useMembership, type Membership } from './subscriptions';
import type { Account } from './account';
import { Bookmark, Check, PencilLine } from 'lucide-react';

export const defaults = {
  bio: '',
  college: '',
  location: '',
  website: '',
  github: '',
  linkedin: '',
  interest: '',
  weeklyGoal: 5,
  grid: false,
  isPublic: false,
  showActivity: false,
  notifyCredits: true,
  notifyDaily: true,
  notifyProjects: true,
};
export type Preferences = typeof defaults;
export type Entry = {
  project: { slug: string; title: string };
  saved: boolean;
  featured: boolean;
  note: string;
  visitedAt: string | null;
};
type Data = {
  entries: Entry[];
  preferences: Preferences;
  checkins: string[];
  providers: string[];
  hasPassword: boolean;
};
type Context = Data & {
  account: Account | null;
  member: Membership | null;
  progress: Progress | null;
  ready: boolean;
  error: string;
  reload: () => void;
  update: (
    slug: string,
    patch: Partial<Pick<Entry, 'note' | 'saved' | 'featured'>> & { visit?: boolean },
  ) => Promise<void>;
  save: (patch: Partial<Preferences>) => Promise<void>;
};
const Space = createContext<Context>(null!);
export const useSpace = () => useContext(Space);
export const message = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.');
export function SpaceProvider({ account, children }: { account: Account | null; children: ReactNode }) {
  const [data, setData] = useState<Data>({
    entries: [],
    preferences: defaults,
    providers: [],
    checkins: [],
    hasPassword: false,
  });
  const [progress, setProgress] = useState<Progress | null>(null),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false);
  const member = useMembership(account?.id);
  const seq = useRef(0),
    pending = useRef(0),
    reading = useRef(false),
    deferred = useRef(false);
  const reload = useCallback(() => {
    if (!account) return;
    if (pending.current) {
      deferred.current = true;
      return;
    }
    reading.current = true;
    const n = ++seq.current;
    Promise.all([api<Progress>('/dashboard'), api<Data>('/space')])
      .then(([p, s]) => {
        if (n !== seq.current) return;
        setData({ ...s, preferences: { ...defaults, ...s.preferences } });
        setProgress(p);
        setError('');
        setReady(true);
      })
      .catch((e) => {
        if (n !== seq.current) return;
        setError(
          e instanceof ApiError && e.status === 404
            ? 'Your learner workspace is waiting for the API update.'
            : message(e),
        );
      })
      .finally(() => {
        if (n === seq.current) reading.current = false;
      });
  }, [account?.id]);
  useEffect(() => {
    reload();
    const events = ['focus', 'bnb-credits', 'hashchange'];
    events.forEach((e) => window.addEventListener(e, reload));
    return () => {
      seq.current++;
      events.forEach((e) => window.removeEventListener(e, reload));
    };
  }, [reload]);
  async function write<T>(path: string, patch: unknown) {
    if (!ready) throw new Error('Wait for your profile to load, then try again.');
    if (reading.current) deferred.current = true;
    pending.current++;
    seq.current++;
    try {
      return await api<T>(path, 'PATCH', patch);
    } finally {
      pending.current--;
      // A save can race navigation or a task verification. Refresh after the last write.
      if (!pending.current && deferred.current) {
        deferred.current = false;
        reload();
      }
    }
  }
  async function update(slug: string, patch: Parameters<Context['update']>[1]) {
    const entry = await write<Entry>('/space/projects/' + encodeURIComponent(slug), patch);
    setData((d) => {
      const stored = d.entries.find((e) => e.project.slug === slug);
      const { visit, ...changes } = patch;
      const merged = { ...entry, ...stored, ...changes, ...(visit ? { visitedAt: entry.visitedAt } : {}) };
      return { ...d, entries: [merged, ...d.entries.filter((e) => e.project.slug !== slug)] };
    });
  }
  async function save(patch: Partial<Preferences>) {
    const prefs = await write<Preferences>('/space/preferences', patch);
    setData((d) => ({
      ...d,
      preferences: {
        ...d.preferences,
        ...Object.fromEntries(Object.keys(patch).map((k) => [k, prefs[k as keyof Preferences]])),
      },
    }));
  }
  return (
    <Space.Provider value={{ ...data, account, member, progress, error, ready, reload, save, update }}>
      {error && (
        <div role="alert" className="sync-alert">
          {error} <button onClick={reload}>Retry sync</button>
        </div>
      )}
      {children}
    </Space.Provider>
  );
}
export function SaveButton({
  slug,
  signIn,
  full = false,
  feature = false,
}: {
  slug: string;
  signIn?: () => void;
  full?: boolean;
  feature?: boolean;
}) {
  const { account, update, entries, ready } = useSpace(),
    field = feature ? 'featured' : 'saved';
  const active = !!entries.find((e) => e.project.slug === slug)?.[field];
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const label = feature
    ? active
      ? 'Unfeature'
      : 'Feature project'
    : active
      ? 'Remove bookmark'
      : 'Save project';
  async function toggle() {
    if (!account) {
      signIn?.();
      return;
    }
    setBusy(true);
    setError('');
    try {
      await update(slug, { [field]: !active });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={'save-btn ' + (active ? 'on' : '')}
        title={label}
        aria-label={label}
        aria-pressed={active}
        disabled={busy || (!!account && !ready)}
        onClick={toggle}
      >
        <Bookmark size={17} fill={active ? 'currentColor' : 'none'} />
        {full && label}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
export function ProjectNote({ slug, expanded = false }: { slug: string; expanded?: boolean }) {
  const { update, entries, ready } = useSpace();
  const saved = entries.find((e) => e.project.slug === slug)?.note || '';
  const [draft, setDraft] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState('');
  const value = draft ?? saved;
  async function submit(note: string) {
    if (!note && saved && !window.confirm('Delete this private note?')) return;
    setBusy(true);
    try {
      await update(slug, { note });
      setDraft(null);
      setStatus(note ? 'Note saved' : 'Note deleted');
    } catch (e) {
      setStatus(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (draft === null || draft === saved) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [draft, saved]);
  return (
    <details className="note-box" open={expanded || undefined}>
      <summary>
        <PencilLine size={16} /> My private note {saved && <Check size={14} />}
      </summary>
      <textarea
        rows={5}
        aria-label="Private project note"
        value={value}
        maxLength={6000}
        disabled={!ready || busy}
        onChange={(e) => {
          setDraft(e.target.value);
          setStatus('');
        }}
        placeholder="Keep a snippet, a question or your next step…"
      />
      <div className="line">
        <button className="primary" disabled={busy || value === saved} onClick={() => submit(value.trim())}>
          Save note
        </button>
        {saved && (
          <button disabled={busy} onClick={() => submit('')}>
            Delete
          </button>
        )}
        <small role="status">{status || value.length + ' / 6000'}</small>
      </div>
    </details>
  );
}
