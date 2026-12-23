import type { Express, Request } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getLearningProgress } from './progress.ts';
import rateLimit from 'express-rate-limit';

const limits = {
  bio: 300,
  college: 100,
  location: 80,
  github: 200,
  linkedin: 200,
  website: 250,
  interest: 64,
};
const switches = ['isPublic', 'showActivity', 'notifyProjects', 'notifyDaily', 'notifyCredits', 'grid'];
function urlOK(value: string, field: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (field === 'github' || field === 'linkedin')
      return url.hostname.replace(/^www\./, '') === (field === 'github' ? 'github.com' : 'linkedin.com');
    return true;
  } catch {
    return false;
  }
}
export function settingsPatch(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) return null;
  const values: Record<string, string | boolean | number> = {};
  for (const [k, v] of Object.entries(body)) {
    if (Object.hasOwn(limits, k)) {
      if (typeof v !== 'string' || v.length > limits[k as keyof typeof limits]) return null;
      if (['website', 'github', 'linkedin'].includes(k) && !urlOK(v.trim(), k)) return null;
      values[k] = v.trim();
    } else if (switches.includes(k) && typeof v === 'boolean') values[k] = v;
    else if (k === 'weeklyGoal' && Number.isInteger(v) && v >= 1 && v <= 50) values[k] = v;
    else return null;
  }
  return values;
}
const entrySelect = {
  saved: true,
  note: true,
  featured: true,
  visitedAt: true,
  project: { select: { slug: true, title: true } },
} as const;
export function learnerSpace(
  app: Express,
  db: PrismaClient,
  current: (r: Request) => Promise<{ id: string } | null>,
) {
  app.use('/api/v1/space', async (req, res, next) => {
    const user = await current(req);
    if (!user) return res.status(401).json({ error: { message: 'Sign in to continue.' } });
    res.locals.learner = user.id;
    next();
  });
  app.get('/api/v1/space', async (_req, res) => {
    const userId: string = res.locals.learner;
    const [preferences, entries, checkins, identities, password] = await db.$transaction([
      db.learnerSettings.findUnique({ where: { userId } }),
      db.projectEntry.findMany({ where: { userId }, select: entrySelect }),
      db.creditEvent.findMany({
        where: { userId, sourceKey: { startsWith: 'daily:checkin:' } },
        orderBy: { createdAt: 'desc' },
        take: 35,
        select: { sourceKey: true },
      }),
      db.identity.findMany({ where: { userId }, select: { provider: true } }),
      db.user.count({ where: { id: userId, passwordHash: { not: null } } }),
    ]);
    res.json({
      data: {
        preferences,
        entries,
        checkins: checkins.map((c) => c.sourceKey.slice(-10)),
        providers: identities.map((i) => i.provider),
        hasPassword: !!password,
      },
    });
  });
  app.patch('/api/v1/space/preferences', async (req, res) => {
    const userId: string = res.locals.learner;
    const patch = settingsPatch(req.body);
    if (!patch)
      return res
        .status(400)
        .json({ error: { message: 'Check field lengths and use valid HTTPS links for your profiles.' } });
    const data = await db.learnerSettings.upsert({
      where: { userId },
      create: { userId, ...patch },
      update: patch,
    });
    res.json({ data });
  });
  app.patch('/api/v1/space/projects/:slug', async (req, res) => {
    const userId: string = res.locals.learner;
    const { saved, note, featured, visit } = req.body ?? {};
    const data: { saved?: boolean; note?: string; featured?: boolean; visitedAt?: Date } = {};
    if (typeof saved === 'boolean') data.saved = saved;
    if (typeof note === 'string' && note.length <= 6000) data.note = note;
    if (typeof featured === 'boolean') data.featured = featured;
    if (visit === true) data.visitedAt = new Date();
    if (!Object.keys(data).length || Object.keys(req.body).length !== Object.keys(data).length)
      return res
        .status(400)
        .json({ error: { message: 'Check your project update. Notes can contain up to 6,000 characters.' } });
    const project = await db.project.findFirst({
      where: {
        slug: req.params.slug,
        OR: [{ latestVersion: { is: { state: 'PUBLISHED' } } }, { enrollments: { some: { userId } } }],
      },
      select: { id: true },
    });
    if (!project) return res.status(404).json({ error: { message: 'Project unavailable.' } });
    if (
      featured &&
      !(await getLearningProgress(db, userId)).projects.some((p) => p.slug === req.params.slug && p.completed)
    )
      return res.status(400).json({ error: { message: 'Only completed projects can be featured.' } });
    const pair = { userId, projectId: project.id };
    const entry = await db.projectEntry.upsert({
      where: { userId_projectId: pair },
      create: { ...pair, ...data },
      update: data,
      select: entrySelect,
    });
    res.json({ data: entry });
  });
  // A public response is an explicit allowlist. Never serialize the full dashboard or account.
  app.get('/api/v1/people/:username', rateLimit({ windowMs: 60000, limit: 90 }), async (req, res) => {
    const user = await db.user.findUnique({
      where: { username: String(req.params.username) },
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
        preferences: true,
        library: { where: { featured: true }, select: { project: { select: { slug: true } } } },
      },
    });
    if (!user?.preferences?.isPublic)
      return res.status(404).json({ error: { message: 'This profile is private or unavailable.' } });
    const { bio, college, location, github, linkedin, website, showActivity } = user.preferences;
    const p = await getLearningProgress(db, user.id);
    const projects = p.projects
      .filter((x) => x.completed)
      .map((x) => ({
        slug: x.slug,
        title: x.title,
        difficulty: x.difficulty,
        featured: user.library.some((l) => l.project.slug === x.slug),
      }));
    res.json({
      data: {
        name: user.name,
        username: user.username,
        avatarUrl: user.avatarUrl,
        bio,
        college,
        location,
        github,
        linkedin,
        website,
        projects,
        xp: p.xp,
        level: p.level,
        verifiedTasks: p.verifiedTasks,
        activity: showActivity ? p.activity : null,
      },
    });
  });
}
