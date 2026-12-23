import { AssistantPanel } from './assistant';
import { useSpace, ProjectNote, SaveButton } from './space';
import { linkedin, publicLink } from './profile';
import { useCatalog, order } from './projects';
import { tierAllows } from './subscriptions';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from './account';

type TaskSummary = { id: string; title: string; position: number; xp: number; verified: boolean };
type Phase = {
  id: string;
  title: string;
  position: number;
  completed: boolean;
  unlocked: boolean;
  tasks: TaskSummary[];
};
type ProjectReceipt = {
  xp: number;
  credits: number;
  completedAt: string;
  badge: { id: string; title: string };
};
type Roadmap = {
  id: string;
  completion?: ProjectReceipt | null;
  project: { title: string; slug: string };
  version: { number: number; phases: Phase[] };
};
type Proof = { token: string; repositoryFullName: string | null };
type Completion = { commitSha: string; xp: number; credits: number; verifiedAt: string };
type RuntimeJob = {
  id: string;
  state: 'QUEUED' | 'RUNNING' | 'PASSED' | 'FAILED' | 'ERROR';
  message: string;
  commitSha: string;
};
type TaskDetail = {
  id: string;
  title: string;
  instructions: string;
  phase: { title: string; position: number };
  xp: number;
  potentialCredits: number;
  verificationStatus: 'NOT_VERIFIED' | 'VERIFIED';
  verificationAvailable: boolean;
  verificationKind: 'GITHUB_STATIC' | 'LAB_CHECK' | 'VITE_RUNTIME' | null;
  verificationReason: string | null;
  runtimeJob: RuntimeJob | null;
  proof: Proof | null;
  completion: Completion | null;
};

function VerificationPanel({
  task,
  base,
  onVerified,
}: {
  task: TaskDetail;
  base: string;
  onVerified: () => void;
}) {
  const [proof, setProof] = useState(task.proof),
    [repo, setRepo] = useState(
      task.proof?.repositoryFullName ? 'https://github.com/' + task.proof.repositoryFullName : '',
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  if (task.verificationStatus === 'VERIFIED' && task.completion)
    return (
      <div className="verification-panel verification-success">
        <h3>✓ Task verified</h3>
        <p>
          {task.verificationKind === 'VITE_RUNTIME'
            ? 'Dependency installation, build and HTTP checks passed.'
            : task.verificationKind === 'LAB_CHECK'
              ? 'Lab checks passed.'
              : 'Repository setup evidence passed.'}{' '}
          Earned {task.completion.xp} XP and {task.completion.credits}{' '}
          {task.completion.credits === 1 ? 'credit' : 'credits'}.
        </p>
        <small>
          Commit: {task.completion.commitSha.slice(0, 12)} ·{' '}
          {new Date(task.completion.verifiedAt).toLocaleDateString()}
        </small>
      </div>
    );
  const lab = task.verificationKind === 'LAB_CHECK';
  const runtime = task.verificationKind === 'VITE_RUNTIME';
  const job = task.runtimeJob;
  if (job && (job.state === 'QUEUED' || job.state === 'RUNNING'))
    return (
      <div className="verification-panel" role="status">
        <h3>{job.state === 'QUEUED' ? 'Verification queued' : 'Verification running'}</h3>
        <p>{job.message}</p>
        <small>Commit {job.commitSha.slice(0, 12)} · You can continue reading while this check runs.</small>
      </div>
    );
  if (!task.verificationAvailable)
    return (
      <div className="verification-panel">
        <h3>Verify your work</h3>
        <p>
          {task.verificationReason ??
            'This task does not have an automatic checker yet. Reading instructions cannot complete it.'}
        </p>
        <button disabled>Verify task</button>
      </div>
    );
  const path = base + '/tasks/' + encodeURIComponent(task.id);
  async function generate() {
    setBusy(true);
    setError('');
    try {
      setProof(await api<Proof>(path + '/proof', 'POST'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate proof.');
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(path + '/verify', 'POST', { repositoryUrl: repo, useLatest: true });
      onVerified();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="verification-panel">
      <h3>
        {runtime ? 'Verify installation and server' : lab ? 'Verify this task' : 'Verify project setup'}
      </h3>
      <p>
        {runtime
          ? 'BNB checks npm ci, the Vite build and the development server in an isolated environment. Commit package-lock.json before submitting.'
          : lab
            ? 'Push your changes to GitHub. BNB checks the latest default-branch commit against this task and earlier requirements.'
            : 'BNB checks committed starter files and your enrollment proof at the latest default-branch commit. This check does not run your code.'}
      </p>
      {job && (job.state === 'FAILED' || job.state === 'ERROR') && <p role="alert">{job.message}</p>}
      {!proof ? (
        <button className="primary" disabled={busy || runtime} onClick={() => void generate()}>
          {busy ? 'Generating…' : 'Generate repository proof'}
        </button>
      ) : (
        <form className="account-form" onSubmit={verify}>
          {!runtime && !proof.repositoryFullName && (
            <>
              <label>
                1. Copy this proof into a file named .bnb-verification in your project root
                <input
                  readOnly
                  value={proof.token}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Enrollment proof token"
                />
              </label>
              <small>
                Save the file once, then commit and push it with your project files. This proof is public;
                never put passwords or API keys in it.
              </small>
            </>
          )}
          <label>
            {proof.repositoryFullName ? 'Linked GitHub repository URL' : '2. Public GitHub repository URL'}
            <input
              required
              type="url"
              readOnly={!!proof.repositoryFullName}
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="https://github.com/username/todo-app"
            />
          </label>
          <small>
            {proof.repositoryFullName
              ? 'Push your updated project files to the default branch.'
              : '3. Commit and push your files to the default branch.'}{' '}
            BNB automatically checks the latest commit; no SHA needed.
          </small>
          <button className="primary" disabled={busy}>
            {busy ? 'Checking GitHub…' : runtime ? 'Run verification' : 'Verify task'}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function CompletionReceipt({
  receipt,
  totalTasks,
  modal = false,
}: {
  receipt: ProjectReceipt;
  totalTasks: number;
  modal?: boolean;
}) {
  return (
    <>
      <div className="completion-medal" aria-hidden="true">
        <svg
          width="42"
          height="42"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="9" r="6" />
          <path d="m9.5 9 1.7 1.7 3.5-3.5M8 14l-1 7 5-3 5 3-1-7" />
        </svg>
      </div>
      <div className="completion-copy">
        <h2 id={modal ? 'completion-dialog-title' : undefined}>
          {modal ? 'Congratulations!' : 'Project completed!'}
        </h2>
        <p>
          {modal
            ? 'You completed ' + receipt.badge.title + '.'
            : receipt.badge.title + ' · All ' + totalTasks + ' tasks verified.'}
        </p>
      </div>
      <div className="completion-rewards">
        <div>
          <strong>+{receipt.xp}</strong>
          <small>XP earned</small>
        </div>
        <div>
          <strong>+{receipt.credits}</strong>
          <small>{receipt.credits === 1 ? 'Credit earned' : 'Credits earned'}</small>
        </div>
        <div>
          <strong>
            <span aria-hidden="true">✓ </span>Badge
          </strong>
          <small>Project badge earned</small>
        </div>
      </div>
    </>
  );
}
function CompletionDialog({
  receipt,
  totalTasks,
  onDismiss,
}: {
  receipt: ProjectReceipt;
  totalTasks: number;
  onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { account, progress, member, preferences } = useSpace();
  const { items } = useCatalog();
  const next = items
    .filter(
      (x) =>
        x.title !== receipt.badge.title &&
        !progress?.projects.some((p) => p.slug === x.slug && p.completed) &&
        (tierAllows(member?.plan ?? 'FREE', x.latestVersion.accessTier) || account?.role === 'ADMIN'),
    )
    .sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug))[0];

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => {
      if (node?.open) node.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="completion-dialog"
      aria-labelledby="completion-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
    >
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} style={{ left: ((i * 17) % 99) + '%', animationDelay: (i % 7) * 0.08 + 's' }} />
        ))}
      </div>
      <button className="completion-close" type="button" aria-label="Close rewards popup" onClick={onDismiss}>
        ×
      </button>
      <CompletionReceipt receipt={receipt} totalTasks={totalTasks} modal />
      <p className="completion-badge-label">
        Badge unlocked: <strong>{receipt.badge.title}</strong>
      </p>
      {progress && (
        <p>
          Level {progress.level} · {progress.xpToNext} XP to level {progress.level + 1}
        </p>
      )}
      <div className="award-links">
        <a href="#rewards">View badge</a>
        <a href="#projects">Back to projects</a>
        {account && preferences.isPublic ? (
          <a target="_blank" rel="noopener noreferrer" href={linkedin(publicLink(account.username))}>
            Share on LinkedIn ↗
          </a>
        ) : (
          <a href="#settings/privacy">Enable profile sharing</a>
        )}
      </div>
      {next && (
        <a className="mini-row line" href={'#projects/' + next.slug}>
          Up next · {next.title} →
        </a>
      )}
      <div className="completion-actions">
        <a className="primary" href="#redeem" onClick={onDismiss}>
          Redeem credits
        </a>
        <button type="button" onClick={onDismiss}>
          Continue
        </button>
      </div>
    </dialog>
  );
}

export function LearningWorkspace({ enrollmentId }: { enrollmentId: string }) {
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null),
    [roadmapError, setRoadmapError] = useState(''),
    [selected, setSelected] = useState(''),
    [detail, setDetail] = useState<TaskDetail | null>(null),
    [taskError, setTaskError] = useState(''),
    [retry, setRetry] = useState(0),
    [roadmapRetry, setRoadmapRetry] = useState(0);
  const [celebration, setCelebration] = useState(false),
    seenReceipt = useRef<string | null>(null);
  const base = '/enrollments/' + encodeURIComponent(enrollmentId);
  useEffect(() => {
    let active = true;
    setRoadmap(null);
    setRoadmapError('');
    setSelected('');
    api<Roadmap>(base)
      .then((r) => {
        if (active) {
          setRoadmap(r);
          const accessible = r.version.phases.filter((p) => p.unlocked).flatMap((p) => p.tasks);
          setSelected((accessible.find((t) => !t.verified) ?? accessible[0])?.id ?? '');
        }
      })
      .catch((e) => {
        if (active) setRoadmapError(e instanceof Error ? e.message : 'Could not load project.');
      });
    return () => {
      active = false;
    };
  }, [base, roadmapRetry]);
  useEffect(() => {
    let active = true;
    setDetail(null);
    setTaskError('');
    if (selected)
      api<TaskDetail>(base + '/tasks/' + encodeURIComponent(selected))
        .then((t) => {
          if (active) setDetail(t);
        })
        .catch((e) => {
          if (active) setTaskError(e instanceof Error ? e.message : 'Could not load task.');
        });
    return () => {
      active = false;
    };
  }, [base, selected, retry]);
  const jobState = detail?.runtimeJob?.state;
  useEffect(() => {
    if (!selected || (jobState !== 'QUEUED' && jobState !== 'RUNNING')) return;
    let active = true,
      inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await api<TaskDetail>(base + '/tasks/' + encodeURIComponent(selected));
        if (!active) return;
        if (next.verificationStatus === 'VERIFIED') {
          const updated = await api<Roadmap>(base);
          if (active) {
            setRoadmap(updated);
            setDetail(next);
            window.dispatchEvent(new Event('bnb-credits'));
          }
        } else setDetail(next);
      } catch {
        /* A temporary network error must not turn a pending job into a failed result. */
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => void poll(), 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [base, selected, jobState]);
  const { update, ready } = useSpace();
  const visit = useRef('');
  const slug = roadmap?.project.slug;
  useEffect(() => {
    if (!slug || !ready || visit.current === slug) return;
    visit.current = slug;
    void update(slug, { visit: true }).catch(() => {
      visit.current = '';
    });
  }, [slug, ready]);
  const tasks = roadmap?.version.phases.flatMap((p) => p.tasks) ?? [];
  const totalVerified = tasks.filter((t) => t.verified).length;
  const receipt = roadmap?.completion ?? null;
  const receiptKey = receipt ? 'bnb:completion:' + receipt.badge.id + ':' + receipt.completedAt : null;
  useEffect(() => {
    if (!receiptKey || seenReceipt.current === receiptKey) return;
    seenReceipt.current = receiptKey;
    try {
      if (localStorage.getItem(receiptKey) === 'seen') return;
    } catch {
      /* Storage may be disabled; show once per workspace mount. */
    }
    setCelebration(true);
  }, [receiptKey]);
  function dismissCelebration() {
    if (receiptKey) {
      try {
        localStorage.setItem(receiptKey, 'seen');
      } catch {
        /* no storage */
      }
    }
    setCelebration(false);
  }
  function refreshVerified() {
    window.dispatchEvent(new Event('bnb-credits'));
    setRetry((n) => n + 1);
    api<Roadmap>(base)
      .then(setRoadmap)
      .catch(() => setRoadmapRetry((n) => n + 1));
  }
  const accessibleTasks = roadmap?.version.phases.filter((p) => p.unlocked).flatMap((p) => p.tasks) ?? [];
  const index = tasks.findIndex((t) => t.id === selected),
    accessibleIndex = accessibleTasks.findIndex((t) => t.id === selected);
  const current = detail?.id === selected ? detail : null;
  return (
    <>
      <a href="#mine" className="text-link">
        ← My projects
      </a>
      {roadmapError ? (
        <section className="panel" role="alert">
          <p>{roadmapError}</p>
          {roadmapError.toLowerCase().includes('subscription') && (
            <a className="primary" href="#subscriptions">
              Manage subscription →
            </a>
          )}
          <button onClick={() => setRoadmapRetry((n) => n + 1)}>Retry</button>
        </section>
      ) : !roadmap ? (
        <p role="status">Loading your project…</p>
      ) : (
        <>
          <div className="page-heading learning-heading">
            <div className="completion-heading">
              <h1>{roadmap.project.title}</h1>
              <SaveButton slug={roadmap.project.slug} />
              {receipt && (
                <span className="completion-status" role="status">
                  ✓ Completed
                </span>
              )}
            </div>
            <p>
              {roadmap.version.phases.length} phases · {totalVerified}/{tasks.length} verified · Curriculum{' '}
              {roadmap.version.number}
            </p>
          </div>
          {receipt && (
            <>
              <section className="completion-banner" aria-label="Project completion rewards">
                <CompletionReceipt receipt={receipt} totalTasks={tasks.length} />
                <div className="completion-actions">
                  <a className="primary" href="#redeem">
                    View rewards
                  </a>
                  <button type="button" onClick={() => setCelebration(true)}>
                    View achievement
                  </button>
                </div>
              </section>
              {celebration && (
                <CompletionDialog
                  receipt={receipt}
                  totalTasks={tasks.length}
                  onDismiss={dismissCelebration}
                />
              )}
            </>
          )}
          {!tasks.length ? (
            <section className="panel">
              <p>This curriculum does not contain tasks yet.</p>
            </section>
          ) : (
            <div className="learning-layout">
              <aside className="learning-outline" aria-label="Project phases">
                <h2>Project roadmap</h2>
                {roadmap.version.phases.map((p) => (
                  <div className="learning-phase" key={p.id}>
                    <h3>
                      {p.completed ? '✓ ' : !p.unlocked ? '🔒 ' : ''}Phase {p.position} · {p.title}
                    </h3>
                    {!p.unlocked && <small>Complete the previous phase to unlock.</small>}
                    {p.tasks.map((t) => (
                      <button
                        key={t.id}
                        className={'learning-task' + (selected === t.id ? ' selected' : '')}
                        aria-current={selected === t.id ? 'step' : undefined}
                        disabled={!p.unlocked}
                        onClick={() => setSelected(t.id)}
                      >
                        <span
                          aria-hidden="true"
                          className={'task-indicator' + (t.verified ? ' verified' : '')}
                        >
                          {t.verified ? '✓' : '○'}
                        </span>
                        <span>
                          {t.title}
                          {t.verified && <span className="sr-only"> (verified)</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
              </aside>
              <section className="learning-content" aria-label="Task instructions">
                {taskError ? (
                  <div role="alert">
                    <p>{taskError}</p>
                    {taskError.toLowerCase().includes('subscription') && (
                      <a className="text-link" href="#subscriptions">
                        Manage subscription →
                      </a>
                    )}
                    <button onClick={() => setRetry((n) => n + 1)}>Retry</button>
                  </div>
                ) : !current ? (
                  <p role="status">Loading task…</p>
                ) : (
                  <>
                    <div className="learning-task-header">
                      <small>
                        Phase {current.phase.position} · Task {index + 1} of {tasks.length}
                      </small>
                      <h2>{current.title}</h2>
                      <div className="tags">
                        <span>
                          {current.verificationStatus === 'VERIFIED' ? '✓ Verified' : 'Not verified'}
                        </span>
                        <span>+{current.xp} XP</span>
                        <span>
                          On project completion: {current.potentialCredits}{' '}
                          {current.potentialCredits === 1 ? 'credit' : 'credits'}
                        </span>
                      </div>
                    </div>
                    <div className="learning-instructions">
                      <h3>What to build</h3>
                      <p>{current.instructions}</p>
                    </div>
                    <details className="check-help">
                      <summary>How does verification work?</summary>
                      <p>
                        Build in VS Code and push to your public GitHub repository. Commit the BNB proof file
                        once. After pushing each task, click Verify task. BNB automatically identifies the
                        latest default-branch commit. Never commit secrets or node_modules.
                      </p>
                      <p>
                        Setup checks inspect committed files only. Runtime checks require a lockfile and run a
                        fresh install, build and server probe in isolation. A successful local run alone does
                        not award XP.
                      </p>
                      <p>
                        For React projects only,{' '}
                        <a className="text-link" href="/bnb-check.mjs" download>
                          download bnb-check.mjs
                        </a>{' '}
                        into the project folder. Start Vite, then run <code>node bnb-check.mjs 5173</code> in
                        a second terminal. Replace 5173 with your port. This checks local files and the Vite
                        response without uploading code.
                      </p>
                    </details>
                    <VerificationPanel
                      key={current.id}
                      task={current}
                      base={base}
                      onVerified={refreshVerified}
                    />
                    <div className="learning-navigation">
                      <button
                        disabled={accessibleIndex <= 0}
                        onClick={() => setSelected(accessibleTasks[accessibleIndex - 1].id)}
                      >
                        ← Previous task
                      </button>
                      {receipt && accessibleIndex === accessibleTasks.length - 1 ? (
                        <a className="primary" href="#dashboard">
                          Back to dashboard →
                        </a>
                      ) : (
                        <button
                          className="primary"
                          disabled={accessibleIndex < 0 || accessibleIndex === accessibleTasks.length - 1}
                          onClick={() => setSelected(accessibleTasks[accessibleIndex + 1].id)}
                        >
                          Next task →
                        </button>
                      )}
                    </div>
                  </>
                )}
                <ProjectNote slug={roadmap.project.slug} />
              </section>
              <AssistantPanel task={current?.title || roadmap.project.title} />
            </div>
          )}
        </>
      )}
    </>
  );
}
