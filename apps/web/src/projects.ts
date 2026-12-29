import {
  PanelsTopLeft,
  Atom,
  ListChecks,
  NotebookPen,
  ShoppingBag,
  ChartNoAxesCombined,
  MessagesSquare,
  Clapperboard,
  Columns3,
  CalendarDays,
  Blocks,
  type LucideIcon,
} from 'lucide-react';
import { api } from './api';
import { useState, useEffect } from 'react';
export type Project = {
  slug: string;
  title: string;
  module: { title: string };
  latestVersion: {
    number: number;
    guide?: {overview:string;outcome:string;skills:string[];prerequisites:string}|null;
    fullyVerifiable: boolean;
    publishedAt?: string;
    xp: number;
    credits: number;
    difficulty: string;
    accessTier: string;
    phases: { title: string; position: number; _count: { tasks: number } }[];
  };
};
type Detail = [string, string[], string, LucideIcon, string, string];
const react = ['React', 'JavaScript', 'CSS'];
const catalog: Record<string, Detail> = {
  portfolio: [
    'Frontend',
    ['HTML', 'CSS'],
    'Create a responsive portfolio with a bio, two featured projects and working contact links.',
    PanelsTopLeft,
    'coral',
    'Semantic markup, layout and responsive design',
  ],
  'react-starter': [
    'Frontend',
    react,
    'Build an interactive counter with an upper limit and a reset control.',
    Atom,
    'blue',
    'State, components and click handlers',
  ],
  todo: [
    'Productivity',
    react,
    'Build a task list with completion toggles and a live count of remaining work.',
    ListChecks,
    'mint',
    'Immutable updates and form events',
  ],
  notes: [
    'Productivity',
    [...react, 'localStorage'],
    'Create a searchable notebook that remembers your edits after a reload.',
    NotebookPen,
    'amber',
    'Controlled inputs, filtering and persistence',
  ],
  insights: [
    'Data analytics',
    react,
    'Turn sales records into a dashboard with period filters, revenue trends and totals.',
    ChartNoAxesCombined,
    'blue',
    'Aggregation, currency and empty states',
  ],
  store: [
    'Commerce',
    react,
    'Create a storefront and a cart with stock checks and accurate totals in rupees.',
    ShoppingBag,
    'coral',
    'Cart state, inventory rules and currency',
  ],
  chat: [
    'Communication',
    [...react, 'BroadcastChannel'],
    'Build a conversation that stays in sync across two browser tabs.',
    MessagesSquare,
    'violet',
    'Event handling and cross-tab messages',
  ],
  stream: [
    'Media',
    [...react, 'localStorage'],
    'Build a video catalog with playback, search and a saved watchlist.',
    Clapperboard,
    'blue',
    'Media state and watch history',
  ],
  board: [
    'Productivity',
    react,
    'Build a three-column sprint board with accessible task controls.',
    Columns3,
    'violet',
    'Capacity limits and task transitions',
  ],
  stay: [
    'Commerce',
    react,
    'Build a booking calendar with availability checks and a price breakdown.',
    CalendarDays,
    'mint',
    'Date ranges and pricing rules',
  ],
};
export function describe(slug: string, module = 'Development') {
  const [category, skills, overview, Icon, tone, outcome] = Object.hasOwn(catalog, slug)
    ? catalog[slug]
    : ([
        module,
        [module],
        'Work through the guided phases and check your implementation.',
        Blocks,
        'blue',
        module + ' fundamentals',
      ] as Detail);
  return { category, skills, overview, Icon, tone, outcome };
}
export const paths = [
  {
    name: 'Frontend foundations',
    summary: 'From your first page to interactive React apps.',
    slugs: ['portfolio', 'react-starter', 'todo', 'notes'],
    tone: 'forest',
  },
  {
    name: 'Commerce & analytics',
    summary: 'Work with sales, inventory and dates.',
    slugs: ['insights', 'store', 'stay'],
    tone: 'indigo',
  },
  {
    name: 'Interactive applications',
    summary: 'Build interfaces that respond to live events.',
    slugs: ['notes', 'chat', 'stream', 'board'],
    tone: 'ocean',
  },
];
export const order = [...new Set(paths.flatMap((p) => p.slugs))];
export const titleCase = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase();
export function useCatalog() {
  const [items, setItems] = useState<Project[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true,
      busy = false;
    async function load() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const p = await api<Project[]>('/projects');
        if (live) {
          setItems(p);
          setError('');
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Cannot load projects.');
      } finally {
        busy = false;
        if (live) setLoading(false);
      }
    }
    void load();
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', load);
    const id = setInterval(load, 60000);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [attempt]);
  return { items, loading, error, retry: () => setAttempt((x) => x + 1) };
}
