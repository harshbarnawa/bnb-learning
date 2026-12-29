import { useEffect, useState, useRef } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  LayoutGrid,
  List,
  LockKeyhole,
  Search,
  X,
  Route,
  BookOpen,
  ArrowUpDown,
  ShieldCheck,
} from 'lucide-react';
import { api } from './api';
import { tierAllows } from './subscriptions';
import { Thumbnail } from './thumbnail';
import { describe, order, paths, titleCase, useCatalog } from './projects';
import { useSpace, SaveButton, message } from './space';

export function ProjectIcon({ slug }: { slug: string }) {
  const { Icon, tone } = describe(slug);
  return (
    <span className={'picon ' + tone}>
      <Icon size={20} strokeWidth={1.85} />
    </span>
  );
}
type Props = {
  page: string;
  search: string;
  setSearch: (s: string) => void;
  onSignIn: (slug: string) => void;
  focusSlug: string;
};
export function Catalog({ page, search, setSearch, onSignIn, focusSlug }: Props) {
  const { account, preferences, save, entries, progress, member, ready } = useSpace();
  const { items, loading, error, retry } = useCatalog();
  const [category, setCategory] = useState(''),
    [level, setLevel] = useState(''),
    [status, setStatus] = useState(''),
    [tier, setTier] = useState(''),
    [skill, setSkill] = useState(''),
    [sort, setSort] = useState('Recommended');
  const [preview, setPreview] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [guestGrid, setGuestGrid] = useState(false);
  const [track, setTrack] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const grid = account ? preferences.grid : guestGrid;
  const heading = (
    {
      projects: 'Project library',
      mine: 'My projects',
      saved: 'Saved projects',
      paths: 'Learning paths',
      premium: 'Premium projects',
    } as Record<string, string>
  )[page];
  const path = track === null ? null : paths[track];
  const map = new Map(progress?.projects.map((p) => [p.slug, p]));
  const all = items.map((p) => {
    const v = p.latestVersion,
      active = map.get(p.slug),
      access = active?.accessTier ?? v.accessTier;
    const locked = account?.role !== 'ADMIN' && !tierAllows(member?.plan ?? 'FREE', access);
    const state = active?.completed ? 'Completed' : active ? 'In progress' : 'Not started';
    const detail = describe(p.slug, p.module.title);
    return {
      ...p,
      ...detail,
      ...v.guide,
      v,
      active,
      access,
      locked,
      state,
      level: active?.difficulty ?? v.difficulty,
      total: active?.totalTasks ?? v.phases.reduce((n, f) => n + f._count.tasks, 0),
    };
  });
  const pool = all.filter((p) =>
    page === 'premium'
      ? p.access !== 'FREE'
      : page === 'mine'
        ? p.active
        : page === 'saved'
          ? entries.some((e) => e.saved && e.project.slug === p.slug)
          : !path || path.slugs.includes(p.slug),
  );
  const categories = [...new Set(pool.map((p) => p.category))];
  const filters = !!(level || status || category || tier || skill);
  function reset() {
    setLevel('');
    setStatus('');
    setCategory('');
    setTier('');
    setSkill('');
    setSort('Recommended');
  }
  function rank(p: (typeof all)[number]) {
    const i = (path?.slugs ?? order).indexOf(p.slug);
    return (
      (i < 0 ? 1000 : i) +
      (path
        ? 0
        : p.state === 'In progress'
          ? -100
          : p.active
            ? 100
            : p.category === preferences.interest
              ? -20
              : 0)
    );
  }
  const visible = pool
    .filter(
      (p) =>
        (!category || p.category === category) &&
        (!status || p.state === status) &&
        (!level || level === p.level) &&
        (!tier || tier === p.access) &&
        (!skill || p.skills.includes(skill)) &&
        [p.title, p.category, p.module.title, ...p.skills, ...p.v.phases.map((f) => f.title)]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'Newest'
        ? (Date.parse(b.v.publishedAt || '') || 0) - (Date.parse(a.v.publishedAt || '') || 0)
        : sort === 'Difficulty'
          ? ['BASIC', 'INTERMEDIATE', 'ADVANCED'].indexOf(a.level) -
            ['BASIC', 'INTERMEDIATE', 'ADVANCED'].indexOf(b.level)
          : sort === 'Name'
            ? a.title.localeCompare(b.title)
            : rank(a) - rank(b),
    );
  const [displayLimit,setDisplayLimit]=useState(36);
  useEffect(()=>setDisplayLimit(36),[page,category,status,level,tier,skill,sort,search,track]);
  const selected = all.find((p) => p.slug === preview);
  useEffect(() => {
    setPreview(focusSlug);
  }, [focusSlug]);
  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected?.slug]);
  function close() {
    dialog.current?.close();
    setPreview('');
    setNotice('');
    if (focusSlug) {
      history.replaceState(null, '', '#' + page);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }
  function open(slug: string) {
    setPreview(slug);
    setNotice('');
  }
  async function begin() {
    if (!selected) return;
    if (!account) {
      close();
      onSignIn(selected.slug);
      return;
    }
    if (selected.active) {
      location.hash = 'learning/' + selected.active.enrollmentId;
      return;
    }
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>(
        '/projects/' + encodeURIComponent(selected.slug) + '/enroll',
        'POST',
      );
      location.hash = 'learning/' + id;
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function view(next: boolean) {
    if (!account) {
      setGuestGrid(next);
      return;
    }
    try {
      await save({ grid: next });
      setNotice('');
    } catch (e) {
      setNotice(message(e));
    }
  }
  const action = (p: (typeof all)[number]) =>
    p.locked ? 'Preview' : p.active?.completed ? 'Review' : p.active ? 'Resume' : 'Start project';
  const select = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <select aria-label={'Filter ' + label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">All {label === 'technologies' ? 'tech' : label}</option>
      {options.map((x) => (
        <option value={x} key={x}>
          {x === x.toUpperCase() && label !== 'technologies' ? titleCase(x) : x}
        </option>
      ))}
    </select>
  );
  const done = pool.filter((p) => p.active?.completed).length;
  return (
    <>
      <div className="line between page-heading">
        <div>
          <span className="kicker">BUILD &amp; PRACTICE</span>
          <h1>{heading}</h1>
        </div>
        {account && pool.length > 0 && (
          <div className="count">
            <CheckCircle2 size={17} />
            {done} / {pool.length} completed
          </div>
        )}
      </div>
      {loading ? (
        <p role="status">Loading projects…</p>
      ) : error ? (
        <div role="alert">
          {error} <button onClick={retry}>Retry</button>
        </div>
      ) : (
        <>
          {page === 'paths' && (
            <div className="track-grid">
              {paths.map((t, i) => {
                const group = all.filter((p) => t.slugs.includes(p.slug)),
                  count = group.filter((p) => p.active?.completed).length;
                if (!group.length) return null;
                return (
                  <button
                    className={'track ' + t.tone}
                    key={t.name}
                    aria-pressed={track === i}
                    onClick={() => {
                      setTrack(track === i ? null : i);
                      reset();
                      setSearch('');
                    }}
                  >
                    <Route size={29} />
                    <strong>{t.name}</strong>
                    <span>{t.summary}</span>
                    <progress value={count} max={group.length} />
                    <b>
                      {count} / {group.length} completed <ArrowRight size={16} />
                    </b>
                  </button>
                );
              })}
            </div>
          )}
          {page === 'projects' && (
            <div className="journey">
              <span className="pathmark">
                <Route />
              </span>
              <div>
                <strong>Frontend foundations</strong>
                <small>Portfolio · React basics · Todo · Notes</small>
              </div>
              <a className="text-link line" href="#paths">
                Learning paths <ArrowRight size={16} />
              </a>
            </div>
          )}
          {path && <h2>{path.name}</h2>}
          {pool.length > 0 && (
            <>
              <div className="category-tabs" aria-label="Project categories">
                {['', ...categories].map((c) => (
                  <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
                    {c || 'All projects'} <small>{pool.filter((p) => !c || p.category === c).length}</small>
                  </button>
                ))}
              </div>
              <div className="tools">
                <label className="search-field">
                  <Search size={17} />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search projects or skills"
                    aria-label="Filter projects"
                  />
                </label>
                {select('levels', level, setLevel, ['BASIC', 'INTERMEDIATE', 'ADVANCED'])}
                {account &&
                  select('statuses', status, setStatus, ['Not started', 'In progress', 'Completed'])}
                {select(
                  'plans',
                  tier,
                  setTier,
                  page === 'premium' ? ['PLUS', 'PRO'] : ['FREE', 'PLUS', 'PRO'],
                )}
                {select('technologies', skill, setSkill, [...new Set(pool.flatMap((p) => p.skills))])}
                <label className="sorter">
                  <ArrowUpDown size={15} />
                  <select aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {['Recommended', 'Newest', 'Difficulty', 'Name'].map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
                <div className="view-switch">
                  {[List, LayoutGrid].map((Icon, i) => (
                    <button
                      key={i}
                      aria-label={i ? 'Grid view' : 'List view'}
                      aria-pressed={grid === !!i}
                      onClick={() => view(!!i)}
                    >
                      <Icon size={17} />
                    </button>
                  ))}
                </div>
                {(filters || sort !== 'Recommended') && (
                  <button className="clear" onClick={reset}>
                    Reset filters
                  </button>
                )}
              </div>
            </>
          )}
          {notice && !selected && <p role="alert">{notice}</p>}
          {!visible.length ? (
            <div className="blank">
              <BookOpen />
              <p>
                {!pool.length && page === 'saved'
                  ? 'Bookmark projects to find them here.'
                  : !pool.length && page === 'mine'
                    ? 'Start a project to see your progress here.'
                    : 'No published projects match your search.'}
              </p>
              {!pool.length ? (
                <a className="text-link" href="#projects">
                  Explore projects →
                </a>
              ) : (
                <button
                  onClick={() => {
                    reset();
                    setSearch('');
                  }}
                >
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className={grid ? 'library grid' : 'library rows'}>
              {!grid && (
                <div className="lib-head">
                  <span>Project</span>
                  <span>Level</span>
                  <span>Access</span>
                  <span>Progress</span>
                  <span>Action</span>
                </div>
              )}
              {visible.slice(0,displayLimit).map((p) => (
                <article key={p.slug} className="project-card lib-item">
                  {grid && (
                    <button className="cover" aria-label={'Preview ' + p.title} onClick={() => open(p.slug)}>
                      <Thumbnail slug={p.slug} />
                    </button>
                  )}
                  <button className="project-name" onClick={() => open(p.slug)}>
                    <ProjectIcon slug={p.slug} />
                    <span>
                      <strong>{p.title}</strong>
                      <small>
                        {p.skills.slice(0, 2).join(' · ')} · {p.total} tasks
                      </small>
                    </span>
                  </button>
                  <span className={'level ' + p.level}>{titleCase(p.level)}</span>
                  <span className={'access ' + p.access}>
                    {p.locked && <LockKeyhole size={13} />}
                    {titleCase(p.access)}
                  </span>
                  <span className="task-pct">
                    {p.active?.completed ? (
                      <b>
                        <CheckCircle2 size={15} /> Completed
                      </b>
                    ) : p.active ? (
                      <>
                        <progress max={p.total || 1} value={p.active.verifiedTasks} />
                        {p.active.verifiedTasks}/{p.total}
                      </>
                    ) : p.v.fullyVerifiable ? (
                      'Not started'
                    ) : (
                      'Practice only'
                    )}
                  </span>
                  <button
                    className="row-action"
                    disabled={!!account && !ready}
                    onClick={() =>
                      p.active && !p.locked
                        ? (location.hash = 'learning/' + p.active.enrollmentId)
                        : open(p.slug)
                    }
                  >
                    {action(p)} <ChevronRight size={15} />
                  </button>
                  <SaveButton slug={p.slug} signIn={() => onSignIn(p.slug)} />
                </article>
              ))}
            </div>
          )}
          {visible.length>displayLimit&&<button onClick={()=>setDisplayLimit(n=>n+36)}>Show more projects ({visible.length-displayLimit} remaining)</button>}
        </>
      )}
      {selected && (
        <dialog
          className="preview-dialog"
          ref={dialog}
          aria-label={selected.title}
          onCancel={close}
          onClick={(e) => {
            if (e.target === dialog.current) close();
          }}
        >
          <div>
            <div className="preview-head line">
              <ProjectIcon slug={selected.slug} />
              <h2>{selected.title}</h2>
              <button aria-label="Close preview" onClick={close}>
                <X size={18} />
              </button>
            </div>
            <div className="preview-columns">
              <div>
                <h3>What you’ll build</h3>
                <p>{selected.overview}</p>
                <h3>What you’ll learn</h3>
                <p>{selected.outcome}</p>
                <h3>Prerequisites</h3>
                <p>
                  {selected.v.guide?.prerequisites ?? (selected.slug === 'portfolio'
                    ? 'A code editor, a browser and a GitHub account.'
                    : selected.skills.includes('React')
                      ? 'JavaScript basics, Node.js, Git and a GitHub account.'
                      : 'Review the project stack and prepare a GitHub repository.')}
                </p>
                <h3>Curriculum · {selected.v.phases.length} phases</h3>
                {selected.active && selected.active.version !== selected.v.number && (
                  <p>
                    Previewing the latest curriculum. Your progress stays on version {selected.active.version}
                    .
                  </p>
                )}
                <ol>
                  {selected.v.phases.map((f) => (
                    <li key={f.position}>{f.title}</li>
                  ))}
                </ol>
                <p className="line">
                  <ShieldCheck size={18} />{' '}
                  {selected.v.fullyVerifiable
                    ? 'Push your code to GitHub and verify each task in order.'
                    : 'Practice only. Some checks are unavailable. No project credits or badge.'}
                </p>
              </div>
              <div>
                <Thumbnail slug={selected.slug} />
                <div className="line">
                  <span className={'level ' + selected.level}>{titleCase(selected.level)}</span>
                  <span className={'access ' + selected.access}>{titleCase(selected.access)}</span>
                </div>
                <p>{selected.skills.join(' · ')}</p>
                {selected.v.fullyVerifiable && (
                  <div className="reward-preview">
                    {Number.isFinite(selected.v.xp) && Number.isFinite(selected.v.credits) && (
                      <strong>
                        {selected.v.xp} XP · {selected.v.credits}{' '}
                        {selected.v.credits === 1 ? 'credit' : 'credits'}
                      </strong>
                    )}
                    <small>Project badge on completion</small>
                  </div>
                )}
              </div>
            </div>
            {notice && <p role="alert">{notice}</p>}
            <div className="line preview-foot">
              <SaveButton
                full
                slug={selected.slug}
                signIn={() => {
                  close();
                  onSignIn(selected.slug);
                }}
              />
              {selected.locked ? (
                <a className="primary" href="#subscriptions">
                  Subscribe to unlock <ArrowRight size={16} />
                </a>
              ) : (
                <button className="primary" disabled={busy || (!!account && !ready)} onClick={begin}>
                  {busy ? 'Starting…' : action(selected)} <ArrowRight size={16} />
                </button>
              )}
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
