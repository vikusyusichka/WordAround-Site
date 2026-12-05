/* Run with: node --test docs/worker-auth/auth.test.mjs
   Signs real RS256 tokens with a throwaway key, so the signature path is
   exercised end to end (Node's WebCrypto = the Workers runtime's). */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import {
  __resetJwksCache,
  __resetRateLimit,
  corsHeaders,
  verifyFirebaseIdToken,
  withAuth,
} from './auth.js';

const PROJECT = 'demo-project';
const NOW = 1_800_000_000_000;
const nowSec = NOW / 1000;

const { privateKey, publicKey } = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
);
const publicJwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' };

let jwksFetches = 0;
const deps = {
  now: () => NOW,
  fetchJwks: async () => {
    jwksFetches += 1;
    return { jwks: { keys: [publicJwk] }, maxAgeSeconds: 3600 };
  },
};

const b64url = (bytes) =>
  Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

const sign = async (payloadOverrides = {}, headerOverrides = {}) => {
  const header = enc({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...headerOverrides });
  const payload = enc({
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: PROJECT,
    sub: 'user-123',
    iat: nowSec - 60,
    exp: nowSec + 3600,
    auth_time: nowSec - 120,
    ...payloadOverrides,
  });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
};

const app = { fetch: async () => new Response(JSON.stringify({ text: 'ok' }), { headers: { 'Access-Control-Allow-Origin': '*' } }) };
const req = (headers = {}, method = 'POST') => new Request('https://worker.test/', { method, headers });

beforeEach(() => {
  __resetJwksCache();
  __resetRateLimit();
  jwksFetches = 0;
});

describe('verifyFirebaseIdToken', () => {
  it('accepts a valid token and returns the uid', async () => {
    assert.equal(await verifyFirebaseIdToken(await sign(), PROJECT, deps), 'user-123');
  });

  it('caches Google keys between requests', async () => {
    await verifyFirebaseIdToken(await sign(), PROJECT, deps);
    await verifyFirebaseIdToken(await sign(), PROJECT, deps);
    assert.equal(jwksFetches, 1);
  });

  const rejects = {
    'an expired token': () => sign({ exp: nowSec - 3600 }),
    'another project': () => sign({ aud: 'other' }),
    'a wrong issuer': () => sign({ iss: 'https://evil.test' }),
    'an empty subject': () => sign({ sub: '' }),
    'a future iat': () => sign({ iat: nowSec + 3600 }),
    'an unknown key': () => sign({}, { kid: 'nope' }),
    'alg none': () => sign({}, { alg: 'none' }),
  };
  for (const [name, make] of Object.entries(rejects)) {
    it(`rejects ${name}`, async () => {
      await assert.rejects(verifyFirebaseIdToken(await make(), PROJECT, deps));
    });
  }

  it('rejects a tampered payload', async () => {
    const [h, , s] = (await sign()).split('.');
    const forged = `${h}.${enc({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: 'admin', iat: nowSec, exp: nowSec + 60 })}.${s}`;
    await assert.rejects(verifyFirebaseIdToken(forged, PROJECT, deps), /bad signature/);
  });
});

describe('withAuth', () => {
  const env = (extra = {}) => ({ FIREBASE_PROJECT_ID: PROJECT, ...extra });

  it('AUTH_MODE off changes nothing but CORS headers', async () => {
    const res = await withAuth(app, deps).fetch(req(), env());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Headers'), 'Content-Type, Authorization');
  });

  it('optional: lets a request without a token through', async () => {
    const res = await withAuth(app, deps).fetch(req(), env({ AUTH_MODE: 'optional' }));
    assert.equal(res.status, 200);
  });

  it('optional: rejects a bad token', async () => {
    const res = await withAuth(app, deps).fetch(req({ Authorization: 'Bearer x.y.z' }), env({ AUTH_MODE: 'optional' }));
    assert.equal(res.status, 401);
  });

  it('required: rejects a missing token, accepts a valid one', async () => {
    const w = withAuth(app, deps);
    assert.equal((await w.fetch(req(), env({ AUTH_MODE: 'required' }))).status, 401);
    const ok = await w.fetch(req({ Authorization: `Bearer ${await sign()}` }), env({ AUTH_MODE: 'required' }));
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { text: 'ok' });
  });

  it('rate-limits per uid with the fallback counter', async () => {
    const w = withAuth(app, deps);
    const e = env({ AUTH_MODE: 'required', RATE_LIMIT_PER_MINUTE: '2' });
    const token = await sign();
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await w.fetch(req({ Authorization: `Bearer ${token}` }), e)).status);
    assert.deepEqual(statuses, [200, 200, 429]);
  });

  it('does not rate-limit requests without a sign-in (iOS today, a class on one network)', async () => {
    const w = withAuth(app, deps);
    const e = env({ AUTH_MODE: 'optional', RATE_LIMIT_PER_MINUTE: '2' });
    const statuses = [];
    for (let i = 0; i < 5; i += 1) statuses.push((await w.fetch(req(), e)).status);
    assert.deepEqual(statuses, [200, 200, 200, 200, 200]);
  });

  it('AUTH_MODE off ignores a token entirely, so a bad one costs nothing', async () => {
    const res = await withAuth(app, deps).fetch(req({ Authorization: 'Bearer x.y.z' }), env());
    assert.equal(res.status, 200);
    assert.equal(jwksFetches, 0);
  });

  it('uses the AI_LIMITER binding when present, keyed by uid', async () => {
    const keys = [];
    const e = env({ AUTH_MODE: 'required', AI_LIMITER: { limit: async ({ key }) => (keys.push(key), { success: false }) } });
    const res = await withAuth(app, deps).fetch(req({ Authorization: `Bearer ${await sign()}` }), e);
    assert.equal(res.status, 429);
    assert.deepEqual(keys, ['uid:user-123']);
  });

  it('answers preflight itself', async () => {
    const res = await withAuth(app, deps).fetch(req({}, 'OPTIONS'), env());
    assert.equal(res.status, 204);
  });
});

describe('corsHeaders with ALLOWED_ORIGINS', () => {
  const env = { ALLOWED_ORIGINS: 'https://wordaround-site.pages.dev, https://*.wordaround-site.pages.dev, http://localhost:*' };
  const withOrigin = (origin) => new Request('https://worker.test/', { method: 'POST', headers: origin ? { Origin: origin } : {} });

  it('echoes an allowed origin', () => {
    assert.equal(
      corsHeaders(withOrigin('https://wordaround-site.pages.dev'), env)['Access-Control-Allow-Origin'],
      'https://wordaround-site.pages.dev',
    );
  });
  it('allows localhost on any port, and only localhost', () => {
    assert.equal(corsHeaders(withOrigin('http://localhost:5174'), env)['Access-Control-Allow-Origin'], 'http://localhost:5174');
    assert.ok(corsHeaders(withOrigin('http://localhost:4173'), env));
    assert.equal(corsHeaders(withOrigin('http://localhost.evil.test:5173'), env), null);
    assert.equal(corsHeaders(withOrigin('http://localhost:5173.evil.test'), env), null);
    assert.equal(corsHeaders(withOrigin('https://localhost:5173'), env), null);
  });
  it('allows Pages preview subdomains', () => {
    assert.ok(corsHeaders(withOrigin('https://abc123.wordaround-site.pages.dev'), env));
  });
  it('refuses other origins', () => {
    assert.equal(corsHeaders(withOrigin('https://evil.test'), env), null);
    assert.equal(corsHeaders(withOrigin('https://wordaround-site.pages.dev.evil.test'), env), null);
  });
  it('leaves requests without an Origin (iOS) alone', () => {
    assert.ok(corsHeaders(withOrigin(null), env));
  });
});

describe('withAuth usage counting (USAGE_DB)', () => {
  /* Records what would be written; `fail` makes every write throw. */
  const fakeDb = ({ fail = false } = {}) => {
    const writes = [];
    return {
      writes,
      prepare: (sql) => ({
        bind: (...args) => ({
          run: async () => {
            if (fail) throw new Error('D1 is down');
            writes.push({ sql: sql.split(' ')[0], args });
          },
        }),
      }),
    };
  };
  const ctx = () => {
    const pending = [];
    return { pending, waitUntil: (p) => pending.push(p) };
  };
  const body = (task) => JSON.stringify({ prompt: 'hi', task });
  const post = (headers = {}, task = 'essay_hints') =>
    new Request('https://worker.test/', { method: 'POST', headers, body: body(task) });
  const respondWith = (status) => ({ fetch: async () => new Response('{}', { status }) });
  const inserts = (db) => db.writes.filter((w) => w.sql === 'INSERT');

  it('counts a successful request after the response, under the signed-in uid', async () => {
    const db = fakeDb();
    const c = ctx();
    const res = await withAuth(app, deps).fetch(
      post({ Authorization: `Bearer ${await sign()}` }, 'story_generation'),
      { FIREBASE_PROJECT_ID: PROJECT, AUTH_MODE: 'optional', USAGE_DB: db },
      c,
    );
    assert.equal(res.status, 200);
    assert.equal(c.pending.length, 1);
    await Promise.all(c.pending);
    assert.deepEqual(inserts(db)[0].args, [new Date(NOW).toISOString().slice(0, 10), 'user-123', 'story_generation']);
  });

  it("counts a request without a sign-in as '-'", async () => {
    const db = fakeDb();
    await withAuth(app, deps).fetch(post(), { AUTH_MODE: 'optional', USAGE_DB: db });
    assert.equal(inserts(db)[0].args[1], '-');
  });

  it('the endpoint still reads the whole body', async () => {
    let seen;
    const echo = { fetch: async (request) => ((seen = await request.json()), new Response('{}')) };
    await withAuth(echo, deps).fetch(post({}, 'essay_hints'), { USAGE_DB: fakeDb() });
    assert.deepEqual(seen, { prompt: 'hi', task: 'essay_hints' });
  });

  for (const status of [400, 401, 429, 500, 503]) {
    it(`does not count an endpoint answer of ${status}`, async () => {
      const db = fakeDb();
      await withAuth(respondWith(status), deps).fetch(post(), { USAGE_DB: db });
      assert.equal(db.writes.length, 0);
    });
  }

  it('does not count refused requests: preflight, bad token, wrong origin', async () => {
    const db = fakeDb();
    const w = withAuth(app, deps);
    await w.fetch(req({}, 'OPTIONS'), { USAGE_DB: db });
    await w.fetch(post({ Authorization: 'Bearer x.y.z' }), { FIREBASE_PROJECT_ID: PROJECT, AUTH_MODE: 'optional', USAGE_DB: db });
    await w.fetch(post({ Origin: 'https://evil.test' }), { ALLOWED_ORIGINS: 'https://ok.test', USAGE_DB: db });
    assert.equal(db.writes.length, 0);
  });

  it('a failing D1 never touches the answer', async () => {
    const c = ctx();
    const res = await withAuth(app, deps).fetch(post(), { USAGE_DB: fakeDb({ fail: true }) }, c);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { text: 'ok' });
    await assert.doesNotReject(Promise.all(c.pending));
  });

  it('without the binding reads nothing and writes nothing', async () => {
    const request = post();
    const res = await withAuth({ fetch: async (r) => new Response(JSON.stringify(await r.json())) }, deps).fetch(request, {});
    assert.equal(res.status, 200);
  });
});
