import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { Express, Request, Response, RequestHandler } from 'express';
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const site = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
const production = process.env.NODE_ENV === 'production';
const enabled = !production || site.startsWith('https://');
const mail = () => enabled && !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const providers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
  },
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    profile: 'https://api.github.com/user',
    scope: 'read:user user:email',
  },
};
type Provider = keyof typeof providers;
function config(name: string) {
  if (!enabled || (name !== 'google' && name !== 'github')) return;
  const client_id = process.env[name.toUpperCase() + '_CLIENT_ID'],
    client_secret = process.env[name.toUpperCase() + '_CLIENT_SECRET'];
  if (client_id && client_secret)
    return {
      name,
      client_id,
      client_secret,
      redirect_uri: site + '/api/v1/auth/' + name + '/callback',
    } as const;
}
async function getJson(url: string, options: RequestInit) {
  const res = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw Error('Provider unavailable');
  return res.json();
}
export async function providerIdentity(name: Provider, token: string) {
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/json',
    'User-Agent': 'BNB-Learning',
  };
  const p = await getJson(providers[name].profile, { headers });
  let email = name === 'google' && p.email_verified === true ? p.email : null;
  if (name === 'github') {
    const emails = await getJson('https://api.github.com/user/emails', { headers });
    email = emails.find(
      (x: { primary: boolean; verified: boolean }) => x.primary === true && x.verified === true,
    )?.email;
  }
  const subject = name === 'google' ? p.sub : Number.isSafeInteger(p.id) ? String(p.id) : null;
  if (
    typeof subject !== 'string' ||
    !subject ||
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^\S+@\S+\.\S+$/.test(email)
  )
    throw Error('Verified address required');
  return { subject, email: email.toLowerCase(), name: String(p.name || p.login || 'Learner').slice(0, 80) };
}
type User = { id: string; email: string; emailVerifiedAt: Date | null };
export async function sendAction(db: PrismaClient, user: User, kind: 'verify' | 'reset') {
  if (!mail()) return false;
  const token = secret(),
    data = { digest: digest(token), expiresAt: new Date(Date.now() + 30 * 60000) };
  await db.emailAction.upsert({
    where: { userId_kind: { userId: user.id, kind } },
    create: { userId: user.id, kind, ...data },
    update: data,
  });
  const subject = kind === 'verify' ? 'Confirm your BNB Learning email' : 'Reset your BNB Learning password';
  try {
    await getJson('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [user.email],
        subject,
        text:
          subject +
          ' within 30 minutes:\n' +
          site +
          '/#' +
          kind +
          '/' +
          token +
          '\nIf you did not request this, ignore this email.',
      }),
    });
    return true;
  } catch {
    await db.emailAction.deleteMany({ where: { digest: data.digest } });
    return false;
  }
}
export async function consume(
  db: PrismaClient,
  token: string,
  kind: 'verify' | 'reset',
  passwordHash?: string,
) {
  if (kind === 'reset' && !passwordHash) return false;
  return db.$transaction(async (tx) => {
    const where = { digest: digest(token), kind, expiresAt: { gt: new Date() } };
    const row = await tx.emailAction.findFirst({ where });
    if (!row || (await tx.emailAction.deleteMany({ where })).count !== 1) return false;
    await tx.user.update({
      where: { id: row.userId },
      data: { emailVerifiedAt: new Date(), ...(kind === 'reset' ? { passwordHash } : {}) },
    });
    if (kind === 'reset') await tx.session.deleteMany({ where: { userId: row.userId } });
    return true;
  });
}
export function identity(
  app: Express,
  db: PrismaClient,
  limit: RequestHandler,
  current: (r: Request) => Promise<User | null>,
  session: (r: Request, s: Response, id: string) => Promise<void>,
  hash: (password: string) => Promise<string>,
) {
  const cookie = production ? '__Host-bnb_oauth' : 'bnb_oauth';
  const opts = { httpOnly: true, secure: production, path: '/', sameSite: 'lax' as const };
  app.get('/api/v1/auth/options', (_, res) =>
    res.json({ data: { google: !!config('google'), github: !!config('github'), email: mail() } }),
  );
  app.get('/api/v1/auth/:provider/start', limit, (req, res) => {
    const c = config(String(req.params.provider));
    if (!c) return res.sendStatus(503);
    const state = secret(),
      verifier = secret(),
      p = providers[c.name];
    res.cookie(cookie, c.name + '.' + state + '.' + verifier, { ...opts, maxAge: 600000 });
    const query = new URLSearchParams({
      client_id: c.client_id,
      redirect_uri: c.redirect_uri,
      scope: p.scope,
      response_type: 'code',
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    });
    return res.redirect(p.authorize + '?' + query);
  });
  app.get('/api/v1/auth/:provider/callback', limit, async (req, res) => {
    const c = config(String(req.params.provider)),
      { state, code } = req.query;
    const [name, expected, verifier] = (
      req.headers.cookie
        ?.split(';')
        .map((x) => x.trim())
        .find((x) => x.startsWith(cookie + '='))
        ?.slice(cookie.length + 1) ?? ''
    ).split('.');
    res.clearCookie(cookie, opts);
    res.set('Referrer-Policy', 'no-referrer');
    const failed = () => res.redirect(site + '/#login-error');
    if (!c || name !== c.name || !expected || state !== expected || !verifier || typeof code !== 'string')
      return failed();
    try {
      const token = await getJson(providers[c.name].token, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams({
          code,
          client_id: c.client_id,
          client_secret: c.client_secret,
          redirect_uri: c.redirect_uri,
          code_verifier: verifier,
          grant_type: 'authorization_code',
        }),
      });
      if (!token.access_token) return failed();
      const profile = await providerIdentity(c.name, token.access_token);
      const key = { provider: c.name, subject: profile.subject };
      let id = (await db.identity.findUnique({ where: { provider_subject: key } }))?.userId;
      if (!id) {
        // Never silently link a pre-existing password account by matching email.
        if (await db.user.findUnique({ where: { email: profile.email } }))
          return res.redirect(site + '/#login-existing');
        const user = await db.user.create({
          data: {
            email: profile.email,
            name: profile.name,
            username: 'bnb_' + secret().slice(0, 12),
            emailVerifiedAt: new Date(),
            identities: { create: key },
          },
        });
        id = user.id;
      }
      await session(req, res, id);
      return res.redirect(site + '/#dashboard');
    } catch {
      return failed();
    }
  });
  app.post('/api/v1/auth/resend', limit, async (req, res) => {
    const user = await current(req);
    if (!user) return res.sendStatus(401);
    if (!user.emailVerifiedAt && !(await sendAction(db, user, 'verify')))
      return res.status(503).json({ error: { message: 'Email delivery unavailable. Try again later.' } });
    return res.sendStatus(204);
  });
  app.post('/api/v1/auth/forgot', limit, async (req, res) => {
    const email = req.body?.email;
    if (!mail()) return res.sendStatus(503);
    if (typeof email === 'string' && email.length <= 254) {
      const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
      if (user?.passwordHash) void sendAction(db, user, 'reset').catch(() => {});
    }
    return res.sendStatus(204);
  });
  for (const kind of ['reset', 'verify'] as const)
    app.post('/api/v1/auth/' + kind, limit, async (req, res) => {
      const { token, password } = req.body ?? {};
      if (
        typeof token !== 'string' ||
        !/^[a-f0-9]{64}$/.test(token) ||
        (kind === 'reset' && (typeof password !== 'string' || password.length < 12 || password.length > 128))
      )
        return res.sendStatus(400);
      if (!(await consume(db, token, kind, kind === 'reset' ? await hash(password) : undefined)))
        return res
          .status(400)
          .json({ error: { message: 'Link expired or already used. Request a new link.' } });
      return res.sendStatus(204);
    });
}
