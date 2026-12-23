import { useState, useEffect, type FormEvent } from 'react';
import { Github, Linkedin, Link2, MapPin, GraduationCap, Settings2, Medal, LockKeyhole } from 'lucide-react';
import { Avatar, Profile, type Account } from './account';
import { api } from './api';
import { message, SaveButton, useSpace, type Preferences } from './space';
import { ActivityHeatmap, type Activity } from './progress';
import { describe, titleCase } from './projects';
import { ProjectIcon } from './catalog';

const sections = [
  ['edit', 'Edit profile'],
  ['account', 'Account'],
  ['security', 'Security'],
  ['privacy', 'Privacy'],
  ['notifications', 'Notifications'],
  ['preferences', 'Preferences'],
] as const;
const links = [
  ['subscriptions', 'Subscription & billing'],
  ['credits', 'Credit history'],
  ['orders', 'Orders'],
];
export function SettingsPage({ section, onUpdate }: { section: string; onUpdate: (a: Account) => void }) {
  const { account, ready, preferences } = useSpace();
  if (!ready || !account) return <p>Loading settings…</p>;
  const active = sections.find(([s]) => section === s) ?? sections[0];
  return (
    <div className="settings-wrap">
      <div className="settings-nav">
        <h2>Settings</h2>
        {sections.map(([id, label]) => (
          <a href={'#settings/' + id} key={id} aria-current={active[0] === id ? 'page' : undefined}>
            {label}
          </a>
        ))}
        {links.map(([id, label]) => (
          <a href={'#' + id} key={id}>
            {label} ↗
          </a>
        ))}
      </div>
      <div key={active[0]}>
        {active[0] === 'edit' ? (
          <Profile account={account} onUpdate={onUpdate} />
        ) : (
          <>
            <div className="page-heading">
              <h1>{active[1]}</h1>
            </div>
            {active[0] === 'account' || active[0] === 'security' ? (
              <Security account={account} security={active[0] === 'security'} />
            ) : (
              <Options section={active[0]} initial={preferences} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
function Security({ account, security }: { account: Account; security: boolean }) {
  const { hasPassword, providers } = useSpace();
  const [sessions, setSessions] = useState<{ current: boolean; createdAt: string; expiresAt: string }[]>([]),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  async function refresh() {
    setSessions(await api('/space/sessions'));
  }
  useEffect(() => {
    if (security) refresh().catch((e) => setStatus(message(e)));
  }, [security]);
  async function change(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const form = e?.currentTarget;
    if (!form && !confirm('Sign out all other sessions?')) return;
    setBusy(true);
    try {
      if (form) {
        await api('/space/password', 'POST', Object.fromEntries(new FormData(form)));
        form.reset();
        setStatus('Password updated. Other sessions signed out.');
      } else {
        await api('/space/sessions', 'DELETE');
        setStatus('Other sessions signed out.');
      }
      await refresh();
    } catch (e) {
      setStatus(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!security ? (
        <section className="surface">
          <h3>Sign-in details</h3>
          {[
            ['Username', '@' + account.username],
            ['Email', account.email],
            ['Verification', account.emailVerifiedAt ? 'Verified' : 'Unverified'],
            ['Phone', account.phone || 'Not set'],
            [
              'Sign-in methods',
              [...providers.map(titleCase), ...(hasPassword ? ['Password'] : [])].join(', ') ||
                'Linked account',
            ],
          ].map(([label, value]) => (
            <div key={label} className="line between setting-row">
              <b>{label}</b>
              <span>{value}</span>
            </div>
          ))}
          <a className="text-link" href="#settings/edit">
            Edit profile →
          </a>
        </section>
      ) : (
        <>
          {hasPassword ? (
            <form className="surface account-form" onSubmit={change}>
              <h3>Change password</h3>
              <label>
                Current password
                <input
                  name="oldPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                />
              </label>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                />
                <small>Use at least 12 characters. Other sessions will be signed out.</small>
              </label>
              <button className="primary" disabled={busy}>
                Update password
              </button>
            </form>
          ) : (
            <p>Manage your password with your connected sign-in provider.</p>
          )}
          <section className="surface">
            <h3>Active sessions</h3>
            {sessions.map((s, i) => (
              <p key={i}>
                {s.current ? 'This session' : 'Another session'} · Started{' '}
                {new Date(s.createdAt).toLocaleString()}
                <br />
                <small>Expires {new Date(s.expiresAt).toLocaleString()}</small>
              </p>
            ))}
            <button disabled={busy || sessions.length < 2} onClick={() => change()}>
              Sign out other sessions
            </button>
          </section>
        </>
      )}
      <p role="status">{status}</p>
    </>
  );
}
function Options({ initial, section }: { initial: Preferences; section: string }) {
  const { save } = useSpace();
  const [form, edit] = useState(initial),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  const fields =
    section === 'privacy'
      ? [
          [
            'isPublic',
            'Public developer profile',
            'Anyone with the link can view your profile details, XP, completed projects and skills.',
          ],
          [
            'showActivity',
            'Public activity calendar',
            'Include daily verified task counts and streaks on your public profile.',
          ],
        ]
      : section === 'notifications'
        ? [
            ['notifyProjects', 'Project rewards', 'Credits from verified projects and tasks.'],
            ['notifyDaily', 'Daily activity', 'Credits from check-ins and quizzes.'],
            ['notifyCredits', 'Other credit updates', 'Approved ideas, refunds and adjustments.'],
          ]
        : [['grid', 'Grid view', 'Show thumbnails by default instead of compact project rows.']];
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await save(
        section === 'preferences'
          ? { grid: form.grid, interest: form.interest, weeklyGoal: form.weeklyGoal }
          : Object.fromEntries(fields.map(([k]) => [k, form[k as keyof Preferences]])),
      );
      setStatus('Preferences saved.');
    } catch (e) {
      setStatus(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="surface account-form" onSubmit={submit} onChange={() => setStatus('')}>
      {section === 'notifications' && (
        <p>Choose what appears in the notification bell. Your full credit history is always available.</p>
      )}
      {fields.map(([key, label, hint]) => (
        <label className="toggle" key={key}>
          <input
            type="checkbox"
            checked={!!form[key as keyof Preferences]}
            disabled={key === 'showActivity' && !form.isPublic}
            onChange={(e) => edit({ ...form, [key]: e.target.checked })}
          />
          <span>
            {label}
            <small>{hint}</small>
          </span>
        </label>
      ))}
      {section === 'preferences' && (
        <>
          <label>
            Learning interest
            <select value={form.interest} onChange={(e) => edit({ ...form, interest: e.target.value })}>
              <option value="">All topics</option>
              {['Frontend', 'Productivity', 'Data analytics', 'Commerce', 'Communication', 'Media'].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Weekly task goal
            <input
              type="number"
              required
              min={1}
              max={50}
              value={form.weeklyGoal || ''}
              onChange={(e) => edit({ ...form, weeklyGoal: Number(e.target.value) })}
            />
          </label>
        </>
      )}
      <button className="primary" disabled={busy}>
        Save preferences
      </button>
      <span role="status">{status}</span>
      {section === 'privacy' && (
        <a className="text-link" href="#profile">
          View my profile →
        </a>
      )}
    </form>
  );
}

type Showcase = Pick<Preferences, 'bio' | 'website' | 'location' | 'college' | 'github' | 'linkedin'> &
  Pick<Account, 'username' | 'name' | 'avatarUrl'> & {
    verifiedTasks: number;
    level: number;
    xp: number;
    activity: Activity | null;
    projects: { title: string; slug: string; difficulty: string; featured: boolean }[];
  };
export const publicLink = (name: string) => location.origin + '/u/' + name;
export const linkedin = (url: string) =>
  'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url);
export function Developer({ username }: { username?: string }) {
  const { account, preferences, entries, progress: p } = useSpace();
  const [remote, setRemote] = useState<Showcase>(),
    [error, setError] = useState(''),
    [copied, setCopied] = useState(false),
    [copyFallback, setCopyFallback] = useState(false);
  useEffect(() => {
    if (!username) return;
    let active = true;
    api<Showcase>('/people/' + encodeURIComponent(username))
      .then((d) => {
        if (active) setRemote(d);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [username]);
  const d: Showcase | undefined = username
    ? remote
    : account && p
      ? {
          ...account,
          ...preferences,
          ...p,
          projects: p.projects
            .filter((x) => x.completed)
            .map((x) => ({ ...x, featured: !!entries.find((e) => e.project.slug === x.slug)?.featured })),
        }
      : undefined;
  if (error)
    return (
      <div className="blank">
        <LockKeyhole />
        <h2>{error}</h2>
        <a href="/">Back to BNB Learning</a>
      </div>
    );
  if (!d) return <p>Loading profile…</p>;
  const skills = [...new Set(d.projects.flatMap((x) => describe(x.slug).skills))];
  const url = publicLink(d.username);
  return (
    <div className="developer">
      <div className="surface bio">
        <Avatar account={d} />
        <h1>{d.name}</h1>
        <p>@{d.username}</p>
        {d.bio && <p>{d.bio}</p>}
        {d.location && (
          <p className="line">
            <MapPin size={16} />
            {d.location}
          </p>
        )}
        {d.college && (
          <p className="line">
            <GraduationCap size={16} />
            {d.college}
          </p>
        )}
        <div className="line">
          {(
            [
              ['github', Github],
              ['linkedin', Linkedin],
              ['website', Link2],
            ] as const
          ).map(
            ([key, Icon]) =>
              d[key] && (
                <a key={key} href={d[key]} target="_blank" rel="noopener noreferrer" aria-label={key}>
                  <Icon size={20} />
                </a>
              ),
          )}
        </div>
        {!username && (
          <>
            <a href="#settings/edit" className="primary">
              <Settings2 size={15} /> Edit profile
            </a>
            {preferences.isPublic ? (
              <>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      setCopied(true);
                    } catch {
                      setCopyFallback(true);
                    }
                  }}
                >
                  {copied ? 'Link copied' : 'Copy profile link'}
                </button>
                <a href={url} target="_blank" rel="noreferrer">
                  View public profile ↗
                </a>
                {copyFallback && (
                  <input
                    readOnly
                    aria-label="Public profile link"
                    value={url}
                    onFocus={(e) => e.target.select()}
                  />
                )}
              </>
            ) : (
              <a href="#settings/privacy" className="text-link">
                Private · Change visibility
              </a>
            )}
          </>
        )}
        {!!skills.length && (
          <>
            <h3>Skills in verified builds</h3>
            <div className="tags">
              {skills.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
          </>
        )}
      </div>
      <div>
        <div className="profile-stats">
          <div className="surface">
            <div className="level-ring">{d.level}</div>
            <b>Level {d.level}</b>
            <p>
              {d.xp} XP · {d.verifiedTasks} tasks verified
            </p>
          </div>
          <div className="surface">
            <h3>{d.projects.length} projects completed</h3>
            {['BASIC', 'INTERMEDIATE', 'ADVANCED'].map((x) => (
              <div className="line breakdown" key={x}>
                <span className={'level ' + x}>{titleCase(x)}</span>
                <progress
                  value={d.projects.filter((y) => y.difficulty === x).length}
                  max={d.projects.length || 1}
                />
                <b>{d.projects.filter((y) => y.difficulty === x).length}</b>
              </div>
            ))}
          </div>
        </div>
        {d.activity && <ActivityHeatmap activity={d.activity} />}
        <div className="surface">
          <h3>Verified projects &amp; badges</h3>
          {!d.projects.length && <p>Completed projects will appear here.</p>}
          {[...d.projects]
            .sort((a, b) => Number(b.featured) - Number(a.featured))
            .map((x) => (
              <div className="mini-row line" key={x.slug}>
                <ProjectIcon slug={x.slug} />
                <div>
                  <strong>{x.title}</strong>
                  <small>
                    {x.featured ? 'Featured · ' : ''}
                    {titleCase(x.difficulty)} · Completed
                  </small>
                </div>
                <Medal size={23} color="#bb780f" />
                {!username && <SaveButton slug={x.slug} feature full />}
              </div>
            ))}
        </div>
        {!username && (
          <a href="#rewards" className="text-link">
            See all achievements →
          </a>
        )}
      </div>
    </div>
  );
}
