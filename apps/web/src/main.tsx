import {Thumbnail} from './thumbnail';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '@bnb/ui/tokens.css';
import '@fontsource-variable/inter';
import './style.css';
import './layout.css';
import {WalletNav,WalletProvider,DailyQuiz} from './daily';
import { HomeIntro } from './home';
import {
  House,
  LayoutDashboard,
  FolderCode,
  Trophy, Gift, BrainCircuit,
  CreditCard,
  Gem,
  Settings,
  ShieldCheck,
  Menu,
  Search,
  LogOut,
  LogIn,
} from 'lucide-react';
const icons = {
  home: House,
  dashboard: LayoutDashboard,
  projects: FolderCode,
  rewards: Trophy, redeem: Gift, quiz: BrainCircuit,
  subscriptions: CreditCard,
  premium: Gem,
  settings: Settings,
  admin: ShieldCheck,
};
import {AccountAction,EmailNotice} from './identity';
import { api, Avatar, AuthForm, Profile, Dashboard, RewardsPage, RedeemPage } from './account';
import type { Account } from './account';
import { Catalog } from './catalog';
import { LearningWorkspace } from './learning';
import { AdminDashboard } from './admin';
import { Subscriptions } from './subscriptions';
import { ApiError } from './api';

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
    level: 'Basic',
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
    skills: ['React', 'Express', 'MongoDB'],
    credits: 5,
  },
  {
    id: 'stream',
    name: 'Streaming App',
    icon: '▶',
    level: 'Advanced',
    premium: true,
    description: 'Create a streaming catalog with a personalized watchlist.',
    skills: ['React', 'REST API', 'MongoDB'],
    credits: 5,
  },
  {
    id: 'chat',
    name: 'Chat App',
    icon: '▤',
    level: 'Advanced',
    premium: true,
    description: 'Build a real-time messaging app.',
    skills: ['React', 'Node.js', 'WebSockets'],
    credits: 5,
  },
] as const;
type Project = (typeof projects)[number];
const nav = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'projects', label: 'Projects', icon: '▤' },
  { id: 'quiz', label: 'Daily quiz', icon: '☆' },
  { id: 'rewards', label: 'XP & badges', icon: '☆' },
  { id: 'redeem', label: 'Redeem credits', icon: '◇' },
  { id: 'subscriptions', label: 'Subscriptions', icon: '◇' },
  { id: 'premium', label: 'Premium Features', icon: '♔' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
  { id: 'admin', label: 'Admin dashboard', icon: '▦' },
] as const;
type Page = (typeof nav)[number]['id'] | 'learning';
// Private routes depend on the authenticated server session, never browser storage.
const privatePages: readonly Page[] = ['dashboard', 'settings', 'learning', 'admin'];
function learningIdFromHash() {
  return /^#learning\/([a-f0-9-]{36})$/i.exec(location.hash)?.[1] ?? '';
}
function requestedPage(): Page {
  return learningIdFromHash() ? 'learning' : (nav.find((n) => n.id === location.hash.slice(1))?.id ?? 'home');
}
function pageFromHash(): Page {
  return requestedPage();
}
function Brand() {
  return (
    <a href="#home" className="brand">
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
function ProjectCard({ project, onTry }: { project: Project; onTry: () => void }) {
  return (
    <article className="project-card">
      <Thumbnail slug={project.id}/>
      <div className="tags">
        <span>{project.level}</span>
        <span>{project.premium ? 'Premium' : 'Free'}</span>
      </div>
      <h3>{project.name}</h3>
      <p>{project.description}</p>
      <div className="skills">
        {project.skills.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <div className="card-bottom">
        <small>
          +{project.credits} {project.credits === 1 ? 'credit' : 'credits'} / project
        </small>
        {project.premium ? (
          <a href="#subscriptions" className="text-link">
            Subscribe to unlock →
          </a>
        ) : (
          <button onClick={onTry}>Try demo →</button>
        )}
      </div>
    </article>
  );
}
if(new URLSearchParams(location.search).get('payment')==='return'){
 history.replaceState(null,'','/#subscriptions');
}
function App() {
  const [collapsed, setCollapsed] = useState(false);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [learningId, setLearningId] = useState(learningIdFromHash);
  const [selected, setSelected] = useState<Project>(projects[0]);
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
  function openAuth(mode: 'login' | 'register' = 'login') {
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
        setShowAuth(true);
        history.replaceState(null, '', '#home');
      }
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
  const visible = projects.filter(
    (p) =>
      (page !== 'premium' || p.premium) &&
      [p.name, p.description, ...p.skills].join(' ').toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <WalletProvider userId={account?.id}><div className={collapsed ? 'collapsed' : ''}>
      <header className="topbar">
        <button
          className="collapse"
          aria-label="Toggle sidebar"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
        >
          <Menu size={21} />
        </button>
        <button
          className="mobile-toggle"
          aria-expanded={mobile}
          aria-label="Toggle navigation"
          onClick={() => setMobile((v) => !v)}
        >
          <Menu size={21} />
        </button>
        <Brand />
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
        {account && <WalletNav key={account.id} userId={account.id}/> }
        {account ? (
          <a href="#settings" className="account-chip">
            <Avatar account={account} />
            <span>{account.name || account.username}</span>
          </a>
        ) : (
          <button className="primary sign-in" onClick={() => openAuth()}>
            Sign in
          </button>
        )}
      </header>
      {mobile && <button className="scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
      <aside
        onClick={(e) => {
          if ((e.target as Element).closest('a,button')) setMobile(false);
        }}
        className={mobile ? 'sidebar open' : 'sidebar'}
        aria-label="Main navigation"
      >
        <p className="nav-heading">LEARN</p>
        <nav>
          {nav
            .filter(
              (n) =>
                (!!account || !privatePages.includes(n.id)) &&
                (n.id !== 'admin' || account?.role === 'ADMIN'),
            )
            .map((n) => {
              const Icon = icons[n.id];
              return (
                <a
                  key={n.id}
                  href={'#' + n.id}
                  aria-current={page === n.id ? 'page' : undefined}
                  className={page === n.id || (page === 'learning' && n.id === 'dashboard') ? 'active' : ''}
                >
                  <span className="nav-icon" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  {n.label}
                </a>
              );
            })}
        </nav>
        <div className="sidebar-bottom">
          <p className="nav-heading">ACCOUNT</p>
          {account ? (
            <>
              <button onClick={() => void logout()}>
                <LogOut size={18} /> Sign out
              </button>
              <p>Signed in as @{account.username}</p>
            </>
          ) : (
            <>
              <button onClick={() => openAuth()}>
                <LogIn size={18} /> Sign in
              </button>
              <p>Sign in to save your progress and manage your profile.</p>
            </>
          )}
        </div>
      </aside>
      <div className="workspace">
        <main>
          <AccountAction/>
          {account&&!account.emailVerifiedAt&&(page==='settings'||page==='dashboard')&&<EmailNotice/>}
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
          {account && page === 'dashboard' && <Dashboard key={account.id} account={account} />}
          {account && page === 'learning' && learningId && (
            <LearningWorkspace key={account.id + learningId} enrollmentId={learningId} />
          )}{' '}
          {account && page === 'settings' && (
            <Profile key={account.id} account={account} onUpdate={setAccount} />
          )}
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
                      <span>{selected.premium ? 'Premium course' : 'Free course'}</span>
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
                    <a className="text-link" href={selected.premium && account?.role !== 'ADMIN' ? '#subscriptions' : '#projects'}>
                      {selected.premium && account?.role !== 'ADMIN' ? 'Subscribe to unlock the course' : 'Explore guided projects'} →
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
                    <p>A free account will keep your projects, XP, credits and learning streak together.</p>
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
          {(page === 'projects' || page === 'premium') && (
            <>
              <div className="page-heading">
                <h1>{page === 'premium' ? 'Premium projects' : 'Project library'}</h1>
                <p>Browse published learning projects and start building.</p>
              </div>
              <label className="filter">
                Filter projects
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or skill"
                />
              </label>
              {serviceReady ? (
                <Catalog
                  key={page}
                  account={account}
                  premium={page === 'premium'}
                  search={search}
                  onSignIn={() => openAuth()}
                />
              ) : (
                <>
                  <p>
                    Connecting to the learning service. You can explore local demo previews while it starts.
                  </p>
                  <div className="project-grid">
                    {visible.map((p) => (
                      <ProjectCard key={p.id} project={p} onTry={() => openDemo(p)} />
                    ))}
                  </div>
                  {!visible.length && <p>No matching projects.</p>}
                </>
              )}
            </>
          )}
          {page === 'quiz' && <DailyQuiz key={account?.id} signedIn={!!account} onSignIn={()=>openAuth()}/>}
          {page === 'redeem' && <RedeemPage account={account} onSignIn={()=>openAuth()}/>}
          {page === 'rewards' && <RewardsPage account={account} onSignIn={() => openAuth()} />}
          {page === 'subscriptions' && (
            <Subscriptions key={account?.id ?? 'guest'} account={account} onSignIn={() => openAuth()} />
          )}
        </main>
        <footer>
          <div className="footer-grid">
            <div>
              <Brand />
              <p>Practical learning for the next generation of developers.</p>
              <a href="https://boardnbyte.vercel.app/" target="_blank" rel="noreferrer">
                Board N Byte ↗
              </a>
            </div>
            <div>
              <h3>Learn</h3>
              <a href="#projects">Project library</a>
              <a href="#quiz">Daily quiz</a><a href="#rewards">XP &amp; badges</a><a href="#redeem">Redeem credits</a>
            </div>
            <div>
              <h3>Explore</h3>
              <a href="#premium">Premium projects</a>
              <a href="#subscriptions">Subscriptions</a>
            </div>
            <div>
              <h3>Connect</h3>
              <a href="https://boardnbyte.vercel.app/" target="_blank" rel="noreferrer">
                Visit Board N Byte ↗
              </a>
            </div>
          </div>
          <div className="footer-bottom">© {new Date().getFullYear()} Board N Byte. All rights reserved. <a href="https://harshbarnawa.in" target="_blank" rel="noopener noreferrer">Developed by Harsh Barnawa</a></div>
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
                  history.replaceState(null, '', '#dashboard');
                  setAccount(a);
                  setShowAuth(false);
                  setPage('dashboard');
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
    </div></WalletProvider>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
