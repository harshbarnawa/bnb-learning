import test from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { sendAction, consume, providerIdentity } from '../../apps/api/src/identity.ts';
import { plans, applyProviderLink } from '../../apps/api/src/payments.ts';
test('verified provider email, expiring single-use confirmation and reset session revocation', async () => {
  const db = new PrismaClient(),
    original = global.fetch;
  try {
    const username = 'identity_' + Date.now();
    const user = await db.user.create({
      data: {
        username,
        email: username + '@example.com',
        sessions: { create: { id: username, expiresAt: new Date(Date.now() + 300000) } },
      },
    });
    const captured = [];
    process.env.RESEND_API_KEY = 'fixture';
    process.env.EMAIL_FROM = 'test@example.com';
    global.fetch = async (url, init) => {
      if (url.includes('resend.com')) {
        captured.push(JSON.parse(init.body).text.split('/').at(-1).split('\n')[0]);
        return Response.json({ id: 'fixture' });
      }
      if (url.includes('emails'))
        return Response.json([{ email: user.email, verified: true, primary: true }]);
      return Response.json({ id: 12, sub: 'test', email: user.email, email_verified: false });
    };
    assert.equal((await providerIdentity('github', 'fixture')).subject, '12');
    await assert.rejects(providerIdentity('google', 'fixture'));
    assert.equal(await sendAction(db, user, 'verify'), true);
    assert.equal(await consume(db, captured[0], 'reset', 'invalid'), false);
    assert.equal(await consume(db, captured[0], 'verify'), true);
    assert.equal(await consume(db, captured[0], 'verify'), false);
    await sendAction(db, user, 'reset');
    await db.emailAction.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
    assert.equal(await consume(db, captured[1], 'reset', 'unused'), false);
    await sendAction(db, user, 'reset');
    assert.equal(await consume(db, captured[2], 'reset', 'fixture-hash'), true);
    assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
  } finally {
    global.fetch = original;
    await db.$disconnect();
  }
});
test('30-day pricing, provider amount mismatch and duplicate paid events', async () => {
  const db = new PrismaClient();
  try {
    assert.deepEqual(
      plans().map((p) => p.amount),
      [0, 19900, 39900],
    );
    const username = 'pay_' + Date.now();
    const user = await db.user.create({ data: { username, email: username + '@example.com' } });
    const row = await db.paymentCheckout.create({
      data: {
        userId: user.id,
        plan: 'PLUS',
        mode: 'TEST',
        amount: 19900,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const link = {
      reference_id: row.id,
      id: 'plink_12345',
      currency: 'INR',
      status: 'paid',
      amount: 19900,
      amount_paid: 19900,
      short_url: 'https://rzp.io/test',
    };
    await assert.rejects(applyProviderLink(db, row.id, 'TEST', { ...link, amount: 100 }));
    await applyProviderLink(db, row.id, 'TEST', link);
    await applyProviderLink(db, row.id, 'TEST', link);
    assert.equal(await db.subscriptionGrant.count({ where: { userId: user.id } }), 1);
  } finally {
    await db.$disconnect();
  }
});

test('OAuth rejects mismatched state, creates one learner and returns to the same identity', async () => {
  const { default: express } = await import('express');
  const { identity } = await import('../../apps/api/src/identity.ts');
  const db = new PrismaClient(),
    app = express(),
    sessions = [],
    request = global.fetch;
  process.env.GOOGLE_CLIENT_ID = 'fixture';
  process.env.GOOGLE_CLIENT_SECRET = 'fixture';
  identity(
    app,
    db,
    (_req, _res, next) => next(),
    async () => null,
    async (_req, _res, id) => {
      sessions.push(id);
    },
    async () => '',
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth/google/';
  const sub = 'test-' + Date.now();
  try {
    global.fetch = async (url) =>
      Response.json(
        url.includes('/token')
          ? { access_token: 'fake' }
          : { email: sub + '@example.com', sub, email_verified: true },
      );
    for (const invalid of [true, false, false]) {
      const start = await request(base + 'start', { redirect: 'manual' });
      const params = new URL(start.headers.get('location')).searchParams;
      assert.equal(params.get('code_challenge_method'), 'S256');
      const cookie = start.headers.get('set-cookie').split(';')[0];
      const result = await request(
        base + 'callback?code=fixture&state=' + (invalid ? 'bad' : params.get('state')),
        { headers: { cookie }, redirect: 'manual' },
      );
      assert.equal(new URL(result.headers.get('location')).hash, invalid ? '#login-error' : '#dashboard');
      if (invalid) assert.equal(sessions.length, 0);
    }
    assert.equal(sessions.length, 2);
    assert.equal(sessions[0], sessions[1]);
  } finally {
    global.fetch = request;
    server.close();
    await db.$disconnect();
  }
});
