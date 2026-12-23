import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Flame, Target, Coins, CheckCircle2 } from 'lucide-react';
import { DailyActions, useWallet } from './daily';
import { useSpace, ProjectNote } from './space';
import { useCatalog, describe, titleCase } from './projects';
import { ProjectIcon } from './catalog';
import { ActivityHeatmap, LevelCard } from './progress';
import { api } from './api';
import { tierAllows } from './subscriptions';

function CheckCalendar() {
  const { wallet } = useWallet(),
    { checkins, progress } = useSpace();
  if (!wallet) return null;
  const day = new Date(wallet.day + 'T00:00:00Z');
  const days = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
  const first = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1)).getUTCDay();
  return (
    <div className="surface">
      <div className="line">
        <CalendarDays size={17} />
        <h3>{day.toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3>
      </div>
      <p>Daily check-ins · IST</p>
      <div className="calendar">
        {[...'SMTWTFS'].map((c, i) => (
          <small key={i}>{c}</small>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = wallet.day.slice(0, 8) + String(i + 1).padStart(2, '0'),
            done = checkins.includes(key) || (key === wallet.day && wallet.checkedIn);
          return (
            <span
              key={i}
              title={key + (done ? ' · Checked in' : '')}
              style={i ? {} : { gridColumnStart: first + 1 }}
              className={(done ? 'done ' : '') + (key === wallet.day ? 'today' : '')}
            >
              {i + 1}
            </span>
          );
        })}
      </div>
      <div className="line streak">
        <Flame size={18} />
        <b>{progress?.activity.currentStreak} day learning streak</b>
      </div>
      <small>Based on tasks verified each day in UTC.</small>
    </div>
  );
}
export function Dashboard() {
  const { account, progress: p, entries, preferences, member } = useSpace();
  const { wallet } = useWallet();
  const { items } = useCatalog();
  const [offer, setOffer] = useState<{ creditCost: number; stock: number }>();
  useEffect(() => {
    api<{ slug: string; creditCost: number; stock: number }[]>('/rewards')
      .then((r) => setOffer(r.find((x) => x.slug === 'plus-30-days')))
      .catch(() => {});
  }, []);
  if (!p || !account) return <p>Loading your dashboard…</p>;
  const visited = (slug: string) => entries.find((e) => e.project.slug === slug)?.visitedAt || '';
  const active = p.projects
    .filter((x) => !x.completed)
    .sort((a, b) => visited(b.slug).localeCompare(visited(a.slug)));
  const canOpen = (tier: string) => account.role === 'ADMIN' || tierAllows(member?.plan ?? 'FREE', tier);
  const next = active.find((x) => canOpen(x.accessTier));
  const suggested = items
    .filter((x) => !p.projects.some((y) => y.slug === x.slug) && canOpen(x.latestVersion.accessTier))
    .sort(
      (a, b) =>
        Number(describe(b.slug).category === preferences.interest) -
        Number(describe(a.slug).category === preferences.interest),
    );
  const thisWeek = p.activity.days.slice(-7).reduce((n, x) => n + x.count, 0);
  const credit = wallet?.balance ?? p.credits;
  return (
    <>
      <div className="line between page-heading">
        <div>
          <span className="kicker">MY DASHBOARD</span>
          <h1>Welcome, {account.name}.</h1>
        </div>
        <a className="text-link" href={account.role === 'ADMIN' ? '#admin' : '#subscriptions'}>
          {account.role === 'ADMIN'
            ? 'Admin testing access'
            : member
              ? titleCase(member.plan) +
                ' plan' +
                (member.expiresAt ? ' · Until ' + new Date(member.expiresAt).toLocaleDateString() : '')
              : 'My plan'}{' '}
          →
        </a>
      </div>
      <div className="dash">
        <div>
          <div className="continue">
            <div>
              <span className="kicker">
                {next ? 'CONTINUE LEARNING' : suggested.length ? 'YOUR NEXT BUILD' : 'EXPLORE'}
              </span>
              <h2>{next?.title ?? suggested[0]?.title ?? 'Project library'}</h2>
              <p>
                {next
                  ? next.nextTask || 'Continue where you left off'
                  : suggested[0]
                    ? describe(suggested[0].slug).overview
                    : 'Find another project to build.'}
              </p>
              <a
                className="primary"
                href={
                  next
                    ? '#learning/' + next.enrollmentId
                    : suggested[0]
                      ? '#projects/' + suggested[0].slug
                      : '#projects'
                }
              >
                {next ? 'Resume project' : 'Explore projects'} <ArrowRight size={16} />
              </a>
            </div>
            {next && (
              <strong>
                {next.verifiedTasks}/{next.totalTasks}
                <small>verified</small>
              </strong>
            )}
          </div>
          <DailyActions />
          <div className="dash-stats">
            {[
              ['Verified XP', p.xp],
              ['Tasks verified', p.verifiedTasks],
              ['Projects done', p.completedProjects],
              ['Credits', credit],
            ].map(([name, n]) => (
              <div key={name}>
                <strong>{n}</strong>
                <small>{name}</small>
              </div>
            ))}
          </div>
          <LevelCard progress={p} />
          <div className="surface">
            <div className="line between">
              <h3>{active.length ? 'In progress' : 'Recommended projects'}</h3>
              <a className="text-link" href={active.length ? '#mine' : '#projects'}>
                View all →
              </a>
            </div>
            {(active.length ? active : suggested).slice(0, 3).map((x) => (
              <a
                key={x.slug}
                className="line mini-row"
                href={
                  'enrollmentId' in x
                    ? canOpen(x.accessTier)
                      ? '#learning/' + x.enrollmentId
                      : '#subscriptions'
                    : '#projects/' + x.slug
                }
              >
                <ProjectIcon slug={x.slug} />
                <div>
                  <b>{x.title}</b>
                  <small>
                    {'verifiedTasks' in x
                      ? x.verifiedTasks +
                        ' / ' +
                        x.totalTasks +
                        ' verified' +
                        (canOpen(x.accessTier) ? '' : ' · ' + titleCase(x.accessTier) + ' pass required')
                      : describe(x.slug).category}
                  </small>
                </div>
                <ArrowRight size={16} />
              </a>
            ))}
            {!active.length && !suggested.length && <p>Browse the library to review completed work.</p>}
          </div>
          <ActivityHeatmap activity={p.activity} />
        </div>
        <div>
          <CheckCalendar />
          <div className="surface">
            <a href="#settings/preferences" className="line">
              <Target size={18} />
              <b>Weekly goal</b>
              <span>→</span>
            </a>
            <p>
              {thisWeek} of {preferences.weeklyGoal} tasks · Last 7 days
            </p>
            <progress value={thisWeek} max={preferences.weeklyGoal} />
          </div>
          {offer && (
            <a className="surface" href="#redeem">
              <b className="line">
                <Coins size={17} /> 30 days of Plus
              </b>
              <p>
                {credit} / {offer.creditCost} credits
              </p>
              <progress max={offer.creditCost} value={credit} />
              <small>
                {!offer.stock
                  ? 'Out of stock'
                  : credit >= offer.creditCost
                    ? 'Ready to redeem →'
                    : offer.creditCost - credit + ' credits to go'}
              </small>
            </a>
          )}
          <div className="surface">
            <h3>Recent achievements</h3>
            {p.achievements
              .filter((x) => x.unlocked)
              .slice(-3)
              .reverse()
              .map((x) => (
                <p className="line" key={x.id}>
                  <CheckCircle2 size={16} />
                  {x.title}
                </p>
              ))}
            {!p.verifiedTasks && <p>Verify your first task to unlock a badge.</p>}
            <a href="#rewards" className="text-link">
              View achievements →
            </a>
          </div>
          <div className="surface">
            <h3>Latest projects</h3>
            {items
              .filter((i) => i.latestVersion.publishedAt)
              .sort(
                (a, b) => Date.parse(b.latestVersion.publishedAt!) - Date.parse(a.latestVersion.publishedAt!),
              )
              .slice(0, 2)
              .map((x) => (
                <a className="mini-row line" key={x.slug} href={'#projects/' + x.slug}>
                  {x.title} →
                </a>
              ))}
            <a className="text-link" href="#projects">
              Browse library →
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
export function Notes() {
  const { entries, progress } = useSpace();
  const [term, setTerm] = useState('');
  const options = new Map([
    ...entries.filter((e) => e.note || e.saved).map((e) => [e.project.slug, e.project.title] as const),
    ...(progress?.projects ?? []).map((p) => [p.slug, p.title] as const),
  ]);
  const visible = [...options].filter(([s, t]) =>
    (t + ' ' + (entries.find((e) => e.project.slug === s)?.note || ''))
      .toLowerCase()
      .includes(term.toLowerCase()),
  );
  return (
    <>
      <div className="page-heading">
        <h1>My notes</h1>
        <p>Private notes for saved and enrolled projects.</p>
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Find a project or note"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      {!visible.length && (
        <p>
          {term ? 'No matching notes.' : 'Save or start a project to add your first note.'}{' '}
          <a className="text-link" href="#projects">
            Browse projects →
          </a>
        </p>
      )}
      <div className="notes-grid">
        {visible.map(([slug, title]) => (
          <section key={slug} className="surface">
            <a href={'#projects/' + slug} className="line">
              <ProjectIcon slug={slug} />
              <b>{title}</b>
            </a>
            <ProjectNote slug={slug} expanded />
          </section>
        ))}
      </div>
    </>
  );
}
