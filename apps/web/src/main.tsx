import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '@bnb/ui/tokens.css';
import '@fontsource-variable/inter';
import './style.css';
import './layout.css';
import { WalletNav, WalletProvider, DailyQuiz } from './daily';
import { HomeIntro } from './home';
import {
  BookOpen,
  Bookmark,
  Route,
  NotebookPen,
  Coins,
  Crown,
  House,
  LayoutDashboard,
  FolderCode,
  Trophy,
  Gift,
  BrainCircuit,
  CreditCard,
  Gem,
  Settings,
  ShieldCheck,
  Menu,
  Pin,
  PinOff,
  Search,
  LogOut,
} from 'lucide-react';
const icons = {
  paths: Route,
  mine: BookOpen,
  saved: Bookmark,
  notes: NotebookPen,
  earn: Coins,
  home: House,
  dashboard: LayoutDashboard,
  projects: FolderCode,
  rewards: Trophy,
  redeem: Gift,
  quiz: BrainCircuit,
  subscriptions: CreditCard,
  premium: Gem,
  settings: Settings,
  admin: ShieldCheck,
};
import { SpaceProvider } from './space';
import { AccountMenu } from './navigation';
import { Dashboard, Notes } from './dashboard';
import { Developer, SettingsPage } from './profile';
import { Help } from './subscriptions';
import { AccountAction, EmailNotice } from './identity';
import { api, AuthForm, RewardsPage, RedeemPage } from './account';
import type { Account } from './account';
import { Catalog } from './catalog';
import { LearningWorkspace } from './learning';
import { AdminDashboard } from './admin';
import { Subscriptions } from './subscriptions';
import { ApiError } from './api';
import './studio.css';
import './shell.css';

const projects = [
  {
    id: 'todo',
    name: 'Todo App',
    icon: '✓',
    level: 'Basic',
    premium: false,
    description: 'Build a task manager from scratch with React.',
    skills: ['React', 'JavaScript', 'CSS'],
    credits: 1,
  },
  {
    id: 'notes',
    name: 'Notes App',
    icon: '✎',
    level: 'Intermediate',
    premium: false,
    description: 'Create and edit notes in a clean, interactive interface.',
    skills: ['React', 'JavaScript'],
    credits: 1,
  },
  {
    id: 'store',
    name: 'E-commerce',
    icon: '▣',
    level: 'Advanced',
    premium: true,
    description: 'Build a complete online store with products and a cart.',
    skills: ['React', 'JavaScript', 'CSS'],
    credits: 5,
  },
  {
    id: 'stream',
    name: 'Streaming App',
    icon: '▶',
    level: 'Advanced',
    premium: true,
    description: 'Create a streaming catalog with a personalized watchlist.',
    skills: ['React', 'JavaScript', 'localStorage'],
    credits: 5,
  },
  {
    id: 'chat',
    name: 'Chat App',
    icon: '▤',
    level: 'Advanced',
    premium: true,
    description: 'Sync messages across two tabs in your browser.',
    skills: ['React', 'JavaScript', 'BroadcastChannel'],
    credits: 5,
  },
] as const;
type Project = (typeof projects)[number];
const nav = [
  { id: 'home', label: 'Home', group: 'Learn', short: 'Home' },
  { id: 'dashboard', label: 'Dashboard', group: 'Learn', short: 'Dashboard' },
  { id: 'projects', label: 'Projects', group: 'Learn', short: 'Projects' },
  { id: 'paths', label: 'Learning paths', group: 'Learn', short: 'Paths' },
  { id: 'quiz', label: 'Daily quiz', group: 'Learn', short: 'Quiz' },
  { id: 'mine', label: 'My projects', group: 'My space', short: 'My projects' },
  { id: 'saved', label: 'Saved projects', group: 'My space', short: 'Saved' },
  { id: 'notes', label: 'My notes', group: 'My space', short: 'Notes' },
  { id: 'rewards', label: 'XP & badges', group: 'Rewards', short: 'Badges' },
  { id: 'earn', label: 'Earn credits', group: 'Rewards', short: 'Earn' },
  { id: 'redeem', label: 'Redeem store', group: 'Rewards', short: 'Redeem' },
  { id: 'settings', label: 'Settings', group: 'Account', short: 'Settings' },
  { id: 'admin', label: 'Admin dashboard', group: 'Account', short: 'Admin' },
  { id: 'premium', label: 'Premium projects', group: 'Premium', short: 'Premium' },
  { id: 'subscriptions', label: 'Plans & pricing', group: 'Premium', short: 'Plans' },
] as const;
const extra = ['profile', 'help', 'orders', 'credits', 'public'] as const;
type Page = (typeof nav)[number]['id'] | (typeof extra)[number] | 'learning';
const privatePages: readonly Page[] = [
  'dashboard',
  'mine',
  'saved',
  'notes',
  'profile',
  'orders',
  'credits',
  'settings',
  'learning',
  'admin',
];
const publicName = () => /^\/u\/([a-z0-9_]{3,24})\/?$/.exec(location.pathname)?.[1];
function learningIdFromHash() {
  return /^#learning\/([a-f0-9-]{36})$/i.exec(location.hash)?.[1] ?? '';
}
function requestedPage(): Page {
  if (publicName() && !location.hash) return 'public';
  const key = location.hash.slice(1).split('/')[0];
  return learningIdFromHash()
    ? 'learning'
    : (nav.find((n) => n.id === key)?.id ?? extra.find((x) => x === key && x !== 'public') ?? 'home');
}
function pageFromHash(): Page {
  return requestedPage();
}
function Brand() {
  return (
    <a href="#home" className="brand" aria-label="BNB Learning home">
      <img src="/brand.svg" alt="BNB" />
      <span>
        Learning<span className="brand-dot">.</span>
      </span>
    </a>
  );
}
function Demo({ project }: { project: Project }) {
  const [tasks, setTasks] = useState([
    { id: 1, text: 'Create project structure', done: true },
    { id: 2, text: 'Build the main component', done: false },
  ]);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('My first project idea');
  const [cart, setCart] = useState(0);
  const [watch, setWatch] = useState<string[]>([]);
  const [messages, setMessages] = useState(['Welcome to the demo!']);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    if (project.id === 'todo') setTasks((t) => [...t, { id: Date.now(), text: value.trim(), done: false }]);
    else setMessages((m) => [...m, value.trim()]);
    setValue('');
  }
  if (project.id === 'todo')
    return (
      <div className="demo">
        <h3>
          My tasks{' '}
          <small>
            {tasks.filter((t) => t.done).length}/{tasks.length} completed
          </small>
        </h3>
        <form className="inline-form" onSubmit={submit}>
          <input
            aria-label="New task"
            placeholder="Add a task..."
            maxLength={100}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button className="primary">Add</button>
        </form>
        <div className="task-list">
          {tasks.map((t) => (
            <div className="task-row" key={t.id}>
              <label>
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() =>
                    setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                  }
                />
                <span className={t.done ? 'done' : ''}>{t.text}</span>
              </label>
              <button
                className="plain"
                aria-label={'Remove ' + t.text}
                onClick={() => setTasks((ts) => ts.filter((x) => x.id !== t.id))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  if (project.id === 'notes')
    return (
      <div className="demo">
        <h3>Quick notes</h3>
        <label htmlFor="note">Your note</label>
        <textarea id="note" rows={5} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <small>{note.length}/500 characters</small>
      </div>
    );
  if (project.id === 'store')
    return (
      <div className="demo">
        <h3>
          Mini store <small>Cart: {cart}</small>
        </h3>
        <div className="mini-grid">
          {['Notebook', 'Headphones', 'Backpack'].map((n, i) => (
            <div className="mini-card" key={n}>
              <div className="mini-art">{['▤', '♫', '▣'][i]}</div>
              <strong>{n}</strong>
              <button onClick={() => setCart((c) => c + 1)}>Add to cart</button>
            </div>
          ))}
        </div>
        <button onClick={() => setCart(0)}>Clear cart</button>
      </div>
    );
  if (project.id === 'stream')
    return (
      <div className="demo">
        <h3>
          Watchlist <small>{watch.length} saved</small>
        </h3>
        <div className="mini-grid">
          {['The Journey', 'Beyond Earth', 'Code Stories'].map((n) => (
            <div className="mini-card" key={n}>
              <div className="mini-art">▶</div>
              <strong>{n}</strong>
              <button
                aria-pressed={watch.includes(n)}
                onClick={() => setWatch((w) => (w.includes(n) ? w.filter((x) => x !== n) : [...w, n]))}
              >
                {watch.includes(n) ? 'Saved ✓' : 'Watchlist +'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="demo">
      <h3>Demo chat</h3>
      <div className="messages">
        {messages.map((m, i) => (
          <p key={i}>{m}</p>
        ))}
      </div>
      <form className="inline-form" onSubmit={submit}>
        <input
          aria-label="Message"
          placeholder="Write a message..."
          maxLength={200}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary">Send</button>
      </form>
    </div>
  );
}
function App() {
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [sub, setSub] = useState(() => location.hash.split('/')[1] || '');
  const [learningId, setLearningId] = useState(learningIdFromHash);
  const [selected, setSelected] = useState<Project>(projects[0]);
  const [initialHash] = useState(() => location.hash);
  const [returnProject, setReturnProject] = useState('');
  const [showAuth, setShowAuth] = useState(false);
  const [search, setSearch] = useState('');
  const [mobile, setMobile] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [serviceReady, setServiceReady] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [accountError, setAccountError] = useState('');
  const [serviceAttempt, setServiceAttempt] = useState(0);
  useEffect(() => {
    let live = true,
      timer: number | undefined;
    async function connect() {
      try {
        await api<{ status: string }>('/ready', 'GET', undefined, AbortSignal.timeout(15000));
        let user: Account | null = null;
        try {
          user = await api<Account>('/auth/me', 'GET', undefined, AbortSignal.timeout(12000));
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 401)) throw e;
        }
        if (live) {
          setAccount(user);
          setServiceReady(true);
          setSessionReady(true);
        }
      } catch {
        if (live) {
          setServiceReady(false);
          timer = window.setTimeout(connect, 8000);
        }
      }
    }
    void connect();
    return () => {
      live = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [serviceAttempt]);
  function openAuth(mode: 'login' | 'register' = 'login', project = '') {
    setReturnProject(project);
    setAuthMode(mode);
    setShowAuth(true);
  }
  async function logout() {
    try {
      await api('/auth/logout', 'POST');
      setAccount(null);
      location.hash = 'home';
      setPage('home');
      setAccountError('');
    } catch (e) {
      setAccountError(e instanceof Error ? e.message : 'Sign out failed.');
    }
  }
  useEffect(() => {
    const f = () => {
      if (sessionReady && !account && privatePages.includes(requestedPage())) {
        openAuth();
        history.replaceState(null, '', '#home');
      }
      if (publicName() && location.hash) history.replaceState(null, '', '/' + location.hash);
      setSub(location.hash.split('/')[1] || '');
      if (requestedPage() !== 'projects') setSearch('');
      setPage(pageFromHash());
      setLearningId(learningIdFromHash());
      setMobile(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    if (requestedPage() !== page || (!account && privatePages.includes(requestedPage()))) f();
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, [account, sessionReady]);
  useEffect(() => {
    if (!showAuth && !mobile) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAuth(false);
        setMobile(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [showAuth, mobile]);
  function openDemo(p: Project) {
    setSelected(p);
    if (page !== 'home') location.hash = 'home';
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth' }),
      ),
    );
  }
  return (
    <SpaceProvider key={account?.id || 'guest'} account={account}>
      <WalletProvider userId={account?.id}>
        <div className={'app-shell' + (sidebarPinned ? ' sidebar-pinned' : '')}>
          <header className="topbar">
            <Brand />
            {!['projects', 'mine', 'saved', 'paths', 'premium'].includes(page) ? (
              <form
                className="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  location.hash = 'projects';
                }}
              >
                <input
                  aria-label="Search projects"
                  placeholder="Search projects or skills..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button aria-label="Search" type="submit">
                  <Search size={18} />
                </button>
              </form>
            ) : (
              <div style={{ flex: 1 }} />
            )}
            {account && <WalletNav key={account.id} userId={account.id} />}
            {account ? (
              <AccountMenu logout={logout} />
            ) : (
              <button className="primary sign-in" onClick={() => openAuth()}>
                Sign in
              </button>
            )}
          </header>
          {mobile && (
            <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />
          )}
          <aside
            onClick={(e) => {
              if ((e.target as Element).closest('a,.sidebar-bottom button')) setMobile(false);
            }}
            className={mobile ? 'sidebar open' : 'sidebar'}
            id="main-navigation"
            aria-label="Main navigation"
          >
            <div className="sidebar-nav" id="sidebar-links">
              {['Learn', 'My space', 'Rewards', 'Account', 'Premium'].map((group) => {
                const links = nav.filter(
                  (n) =>
                    n.group === group &&
                    (!!account || !privatePages.includes(n.id)) &&
                    (n.id !== 'admin' || account?.role === 'ADMIN'),
                );
                return (
                  !!links.length && (
                    <div className={'nav-group ' + (group === 'Premium' ? 'nav-end' : '')} key={group}>
                      <p className="nav-heading">{group.toUpperCase()}</p>
                      <nav>
                        {links.map((n) => {
                          const Icon = n.id === 'subscriptions' ? Crown : icons[n.id];
                          const current =
                            page === n.id ||
                            (page === 'learning' && n.id === 'mine') ||
                            (['orders', 'credits'].includes(page) && n.id === 'redeem');
                          return (
                            <a
                              key={n.id}
                              href={'#' + n.id}
                              aria-current={current ? 'page' : undefined}
                              aria-label={n.label}
                              data-compact={['home', 'dashboard', 'projects', 'quiz'].includes(n.id) || undefined}
                              className={
                                'rail-item ' + (current ? 'active ' : '') + (n.id === 'subscriptions' ? 'plans-link' : '')
                              }
                              onClick={() => setSearch('')}
                            >
                              <Icon size={19} aria-hidden="true" />
                              <span className="rail-label" aria-hidden="true">{n.short}</span>
                              <span className="rail-full">{n.label}</span>
                            </a>
                          );
                        })}
                      </nav>
                    </div>
                  )
                );
              })}
              {account && (
                <div className="sidebar-bottom">
                  <button className="rail-item" onClick={logout} aria-label="Sign out">
                    <LogOut size={19} aria-hidden="true" />
                    <span className="rail-label" aria-hidden="true">Sign out</span>
                    <span className="rail-full">Sign out</span>
                  </button>
                </div>
              )}
            </div>
            <div className="rail-controls">
              <button
                type="button"
                className="rail-item rail-pin"
                aria-label={sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}
                aria-pressed={sidebarPinned}
                onClick={() => setSidebarPinned((value) => !value)}
              >
                {sidebarPinned ? <PinOff size={17} /> : <Pin size={17} />}
                <span className="rail-label" aria-hidden="true">{sidebarPinned ? 'Unpin' : 'Pin'}</span>
                <span className="rail-full">{sidebarPinned ? 'Unpin sidebar' : 'Pin sidebar'}</span>
              </button>
              <button
                type="button"
                className="rail-item mobile-more"
                aria-label={mobile ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobile}
                aria-controls="sidebar-links"
                onClick={() => setMobile((value) => !value)}
              >
                <Menu size={20} aria-hidden="true" />
                <span>{mobile ? 'Close menu' : 'More'}</span>
              </button>
            </div>
          </aside>
          <div className="workspace">
            <main className={'page-' + page}>
              <AccountAction route={initialHash} />
              {account && !account.emailVerifiedAt && (page === 'settings' || page === 'dashboard') && (
                <EmailNotice />
              )}
              {accountError && <p role="alert">{accountError}</p>}
              {!sessionReady && privatePages.includes(page) && <p>Checking session…</p>}
              {account &&
                page === 'admin' &&
                (account.role === 'ADMIN' ? (
                  <AdminDashboard key={account.id} />
                ) : (
                  <section className="panel">
                    <h1>Access denied</h1>
                    <p>This page is only available to administrators.</p>
                    <a className="primary" href="#dashboard">
                      Go to dashboard
                    </a>
                  </section>
                ))}
              {account && page === 'dashboard' && <Dashboard />}
              {account && page === 'learning' && learningId && (
                <LearningWorkspace key={account.id + learningId} enrollmentId={learningId} />
              )}{' '}
              {account && page === 'settings' && <SettingsPage section={sub} onUpdate={setAccount} />}
              {page === 'profile' && account && <Developer key="owner" />}
              {page === 'public' && <Developer key={publicName()} username={publicName()} />}
              {page === 'help' && <Help />}
              {page === 'notes' && account && <Notes />}
              {page === 'home' && (
                <>
                  <HomeIntro
                    browse={(term) => {
                      setSearch(term);
                      location.hash = 'projects';
                    }}
                    preview={() => openDemo(selected)}
                  />
                  <section id="showcase" className="showcase">
                    <div className="section-title">
                      <div>
                        <h2>Project playground</h2>
                        <p>Try a working example before you start a project.</p>
                      </div>
                      <a className="text-link" href="#projects" onClick={() => setSearch('')}>
                        All projects →
                      </a>
                    </div>
                    <div className="project-tabs" aria-label="Choose a project demo">
                      {projects.map((p) => (
                        <button
                          key={p.id}
                          aria-pressed={p.id === selected.id}
                          className={p.id === selected.id ? 'selected' : ''}
                          onClick={() => setSelected(p)}
                        >
                          <span aria-hidden="true">{p.icon}</span> {p.name}
                        </button>
                      ))}
                    </div>
                    <div className="playground">
                      <div className="playground-info">
                        <div className="tags">
                          <span>{selected.level}</span>
                          <span>{selected.premium ? 'Premium project' : 'Free project'}</span>
                        </div>
                        <h3>{selected.name}</h3>
                        <p>{selected.description}</p>
                        <div className="skills">
                          {selected.skills.map((s) => (
                            <span key={s}>{s}</span>
                          ))}
                        </div>
                        <p className="small">
                          Try the interactive preview. Demo actions do not earn XP or credits.
                        </p>
                        <button
                          className="primary"
                          onClick={() =>
                            document
                              .querySelector<HTMLElement>(
                                '#demo-panel input, #demo-panel textarea, #demo-panel button',
                              )
                              ?.focus()
                          }
                        >
                          Try it yourself →
                        </button>
                        <a className="text-link" href={'#projects/' + selected.id}>
                          Preview guided project →
                        </a>
                      </div>
                      <div id="demo-panel" className="browser" tabIndex={-1}>
                        <div className="browser-bar">
                          <i />
                          <i />
                          <i />
                          <span>{selected.name} / interactive preview</span>
                        </div>
                        <Demo key={selected.id} project={selected} />
                      </div>
                    </div>
                  </section>

                  {!account && (
                    <section className="account-cta">
                      <div>
                        <span className="eyebrow">YOUR LEARNING JOURNEY</span>
                        <h2>Build today. Pick up tomorrow.</h2>
                        <p>
                          A free account will keep your projects, XP, credits and learning streak together.
                        </p>
                        <ul className="benefits">
                          <li>Verified progress</li>
                          <li>Project badges</li>
                          <li>XP and streaks</li>
                          <li>Redeemable credits</li>
                        </ul>
                      </div>
                      <div className="account-actions">
                        <h3>Make it your own.</h3>
                        <p>Explore the playground without an account.</p>
                        <button className="primary" onClick={() => openAuth()}>
                          Sign in
                        </button>
                        <button onClick={() => openAuth('register')}>Create an account</button>
                      </div>
                    </section>
                  )}
                </>
              )}
              {['projects', 'premium', 'mine', 'saved', 'paths'].includes(page) &&
                (!privatePages.includes(page) || account) &&
                (serviceReady ? (
                  <Catalog
                    key={page}
                    page={page}
                    search={search}
                    setSearch={setSearch}
                    focusSlug={page === 'projects' ? sub : ''}
                    onSignIn={(slug) => openAuth('login', slug)}
                  />
                ) : (
                  <section className="pending">
                    <h1>Project library</h1>
                    <p role="status">Connecting to the project library…</p>
                    <button onClick={() => setServiceAttempt((n) => n + 1)}>Retry connection</button>
                  </section>
                ))}
              {page === 'quiz' && (
                <DailyQuiz key={account?.id} signedIn={!!account} onSignIn={() => openAuth()} />
              )}
              {['redeem', 'earn', 'orders', 'credits'].includes(page) &&
                (!privatePages.includes(page) || account) && (
                  <RedeemPage page={page} account={account} onSignIn={() => openAuth()} />
                )}
              {page === 'rewards' && <RewardsPage account={account} onSignIn={() => openAuth()} />}
              {page === 'subscriptions' && (
                <Subscriptions key={account?.id ?? 'guest'} account={account} onSignIn={() => openAuth()} />
              )}
            </main>
            <footer className="site-footer">
              <nav className="footer-links" aria-label="Footer navigation">
                <a href="#projects">Project library</a>
                <a href="#quiz">Daily quiz</a>
                <a href="#rewards">XP &amp; badges</a>
                <a href="#redeem">Redeem credits</a>
                <a href="#premium">Premium projects</a>
                <a href="#subscriptions">Subscriptions</a>
                <a href="#help">Help &amp; support</a>
                <a href="https://boardnbyte.vercel.app/" target="_blank" rel="noreferrer">
                  Board N Byte ↗
                </a>
              </nav>
              <div className="footer-bottom">
                <span>© {new Date().getFullYear()} Board N Byte. All rights reserved.</span>
                <a href="https://harshbarnawa.in" target="_blank" rel="noopener noreferrer">
                  Developed by Harsh Barnawa
                </a>
              </div>
            </footer>
          </div>
          {showAuth && (
            <div className="overlay" onClick={() => setShowAuth(false)}>
              <section
                className="auth-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="auth-title"
                onClick={(e) => e.stopPropagation()}
              >
                <button className="close" autoFocus onClick={() => setShowAuth(false)} aria-label="Close">
                  ×
                </button>
                <Brand />
                <h2 id="auth-title">
                  {authMode === 'register' ? 'Create your BNB account' : 'Sign in to BNB Learning'}
                </h2>
                {serviceReady ? (
                  <AuthForm
                    mode={authMode}
                    onMode={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
                    onSuccess={(a) => {
                      const destination = returnProject
                        ? 'projects'
                        : ['subscriptions', 'redeem', 'quiz'].includes(page)
                          ? page
                          : 'dashboard';
                      history.replaceState(
                        null,
                        '',
                        '/#' + destination + (returnProject ? '/' + returnProject : ''),
                      );
                      setSub(returnProject);
                      setReturnProject('');
                      setAccount(a);
                      setShowAuth(false);
                      setPage(destination);
                    }}
                  />
                ) : (
                  <>
                    <p>Connecting to the account service. Free hosting may need a moment to wake up.</p>
                    <button onClick={() => setServiceAttempt((n) => n + 1)}>Retry connection</button>
                    <button className="primary" onClick={() => setShowAuth(false)}>
                      Continue exploring
                    </button>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </WalletProvider>
    </SpaceProvider>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
