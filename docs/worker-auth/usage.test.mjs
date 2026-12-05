/* Run with: node --test docs/worker-auth/usage.test.mjs
   Runs the real SQL from usage.sql on SQLite (what D1 is), through a small
   adapter with D1's prepare().bind().run() shape. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { DatabaseSync } from 'node:sqlite';

import { recordUsage, usageDay, usageKind } from './usage.js';

const SCHEMA = readFileSync(new URL('./usage.sql', import.meta.url), 'utf8');
const NOW = Date.UTC(2026, 11, 5, 23, 59); // 2026-12-05, a minute before midnight UTC

/** In-memory SQLite with the D1 calls usage.js makes. */
const fakeD1 = () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  return {
    sqlite,
    rows: () => sqlite.prepare('SELECT day, uid, kind, count FROM ai_usage ORDER BY day, uid, kind').all().map((r) => ({ ...r })),
    prepare: (sql) => ({
      bind: (...args) => ({ run: async () => sqlite.prepare(sql).run(...args) }),
    }),
  };
};

const post = (path, body) =>
  new Request(`https://worker.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('usageKind', () => {
  it('names the endpoints with their own path', async () => {
    assert.equal(await usageKind(post('/api/listening/transcribe', {})), 'listening_transcribe');
    assert.equal(await usageKind(post('/api/speech/azure-token', {})), 'azure_speech_token');
  });

  it("uses a prompt request's task", async () => {
    assert.equal(await usageKind(post('/', { prompt: 'x', task: 'story_generation' })), 'story_generation');
  });

  it('calls a prompt without a task analysis_default, like the router does', async () => {
    assert.equal(await usageKind(post('/', { prompt: 'x' })), 'analysis_default');
    assert.equal(await usageKind(post('/', { prompt: 'x', task: '  ' })), 'analysis_default');
  });

  it('does not store whatever a client puts in task', async () => {
    assert.equal(await usageKind(post('/', { prompt: 'x', task: 'DROP TABLE; --' })), 'other');
    assert.equal(await usageKind(post('/', { prompt: 'x', task: 'a'.repeat(41) })), 'other');
    assert.equal(await usageKind(post('/', { prompt: 'x', task: 7 })), 'analysis_default');
  });

  it('calls a body that is not JSON unreadable', async () => {
    assert.equal(await usageKind(post('/', 'not json')), 'unreadable');
  });

  it('leaves the body for the endpoint', async () => {
    const request = post('/', { prompt: 'hello', task: 'essay_hints' });
    await usageKind(request);
    assert.deepEqual(await request.json(), { prompt: 'hello', task: 'essay_hints' });
  });
});

describe('recordUsage', () => {
  let db;
  beforeEach(() => {
    db = fakeD1();
  });
  const record = (uid, kind, extra = {}) => recordUsage(db, { uid, kind, now: NOW, random: () => 0.5, ...extra });

  it('adds one per request to the day, person and kind', async () => {
    await record('u1', 'story_generation');
    await record('u1', 'story_generation');
    await record('u1', 'essay_hints');
    await record('u2', 'story_generation');
    assert.deepEqual(db.rows(), [
      { day: '2026-12-05', uid: 'u1', kind: 'essay_hints', count: 1 },
      { day: '2026-12-05', uid: 'u1', kind: 'story_generation', count: 2 },
      { day: '2026-12-05', uid: 'u2', kind: 'story_generation', count: 1 },
    ]);
  });

  it("counts a request without a sign-in as '-'", async () => {
    await record(null, 'speaking_conversation');
    await record(undefined, 'speaking_conversation');
    assert.deepEqual(db.rows(), [{ day: '2026-12-05', uid: '-', kind: 'speaking_conversation', count: 2 }]);
  });

  it('starts a new row at midnight UTC', async () => {
    await record('u1', 'essay_hints');
    await record('u1', 'essay_hints', { now: NOW + 2 * 60_000 });
    assert.deepEqual(
      db.rows().map((r) => [r.day, r.count]),
      [
        ['2026-12-05', 1],
        ['2026-12-06', 1],
      ],
    );
  });

  it('now and then drops rows older than 120 days, and only those', async () => {
    const day = 86_400_000;
    await record('u1', 'old', { now: NOW - 121 * day });
    await record('u1', 'kept', { now: NOW - 120 * day });
    await record('u1', 'today', { random: () => 0 }); // the cleanup draw
    assert.deepEqual(
      db.rows().map((r) => r.kind),
      ['kept', 'today'],
    );
  });

  it('does not clean up on most requests', async () => {
    await record('u1', 'old', { now: NOW - 200 * 86_400_000 });
    await record('u1', 'today', { random: () => 0.01 }); // 0.01 ≥ 1/200
    assert.equal(db.rows().length, 2);
  });

  it('dates in UTC', () => {
    assert.equal(usageDay(Date.UTC(2026, 0, 1, 0, 0)), '2026-01-01');
    assert.equal(usageDay(Date.UTC(2025, 11, 31, 23, 59)), '2025-12-31');
  });
});
