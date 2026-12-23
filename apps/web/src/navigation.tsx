import { useRef, useEffect, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  NotebookPen,
  ChartNoAxesColumn,
  Coins,
  Trophy,
  Settings,
  UserRound,
  ShoppingBag,
  LogOut,
  ShieldCheck,
  CircleHelp,
  Crown,
  Flame,
} from 'lucide-react';
import { Avatar } from './account';
import { useSpace } from './space';
import { titleCase } from './projects';

const tiles = [
  ['mine', 'Projects', BookOpen],
  ['saved', 'Saved', Bookmark],
  ['notes', 'Notes', NotebookPen],
  ['dashboard', 'Progress', ChartNoAxesColumn],
  ['redeem', 'Credits', Coins],
  ['rewards', 'Badges', Trophy],
] as const;
const menu = [
  ['profile', 'My profile', UserRound],
  ['subscriptions', 'Subscription & billing', Crown],
  ['orders', 'Redemption orders', ShoppingBag],
  ['settings', 'Settings', Settings],
  ['help', 'Help & support', CircleHelp],
  ['admin', 'Admin dashboard', ShieldCheck],
] as const;
export function AccountMenu({ logout }: { logout: () => void }) {
  const { account, member, progress } = useSpace();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    timer = useRef<number>(undefined),
    pinned = useRef(false);
  const clear = () => window.clearTimeout(timer.current);
  function close() {
    clear();
    setOpen(false);
    pinned.current = false;
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        close();
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('hashchange', close);
    return () => {
      clear();
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('hashchange', close);
    };
  }, [open]);
  if (!account) return null;
  return (
    <>
      <a
        className="flame"
        href="#dashboard"
        aria-label={'Learning streak ' + (progress?.activity.currentStreak ?? 0) + ' days'}
      >
        <Flame size={19} />
        {progress?.activity.currentStreak ?? '–'}
        <span>
          {progress?.activity.todayCount ? 'Streak extended today' : 'Verify a task to grow your streak'} ·
          UTC
        </span>
      </a>
      <div
        className="account-menu"
        ref={root}
        onMouseEnter={() => {
          clear();
          if (matchMedia('(hover:hover)').matches)
            timer.current = window.setTimeout(() => setOpen(true), 120);
        }}
        onMouseLeave={() => {
          clear();
          if (!pinned.current) timer.current = window.setTimeout(close, 220);
        }}
        onBlur={(e) => {
          if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) close();
        }}
      >
        <button
          className="avatar-btn"
          ref={trigger}
          aria-label="Profile menu"
          aria-expanded={open}
          onClick={() => {
            clear();
            if (pinned.current) close();
            else {
              pinned.current = true;
              setOpen(true);
            }
          }}
        >
          <Avatar account={account} />
        </button>
        {open && (
          <div
            className="menu-card"
            onClick={(e) => {
              if ((e.target as Element).closest('a,button')) close();
            }}
          >
            <a className="line who" href="#profile">
              <Avatar account={account} />
              <span>
                <strong>{account.name}</strong>
                <small>
                  @{account.username} · {member ? titleCase(member.plan) + ' plan' : 'My profile'}
                </small>
              </span>
            </a>
            <div className="menu-grid">
              {tiles.map(([id, label, Icon]) => (
                <a key={id} href={'#' + id}>
                  <Icon size={20} />
                  {label}
                </a>
              ))}
            </div>
            {menu.map(([id, label, Icon]) =>
              id === 'admin' && account.role !== 'ADMIN' ? null : (
                <a key={id} className="menu-link" href={'#' + id}>
                  <Icon size={16} />
                  {label}
                </a>
              ),
            )}
            <button className="menu-link" onClick={logout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        )}
      </div>
      <a className="upgrade line" href="#subscriptions">
        <Crown size={15} />
        {member?.plan === 'PRO' ? 'Pro' : 'Upgrade'}
      </a>
    </>
  );
}
