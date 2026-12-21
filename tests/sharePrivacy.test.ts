import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { neonConfig } from '@neondatabase/serverless';
import { NextRequest } from 'next/server';
import { signSession } from '../lib/auth';

const origin = 'https://elder.example';
const req = (path: string, method = 'GET', user?: number, body?: unknown, from = origin) => new NextRequest(origin + path, {
  method, headers: { origin: from, ...(user !== undefined ? { cookie: `elder_session=${signSession(user)}` } : {}),
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});
const card = { line: 'A light on the window.', marker: 'pattern', voiceKey: 'volva', dedicatedTo: 'a friend' };

test('hosted link needs explicit confirmation; removal is owner-only and revokes card and reactions', async () => {
  const db = new PGlite();
  const old = { ...process.env };
  const realFetch = globalThis.fetch;
  const endpoint = neonConfig.fetchEndpoint;
  try {
    process.env.DATABASE_URL = 'postgresql://fixture:fixture@synthetic.example/elder';
    process.env.ELDER_SESSION_SECRET = 'isolated-share-test-secret';
    neonConfig.fetchEndpoint = 'https://synthetic.example/sql';
    await db.exec('CREATE TABLE elder_user (id bigint PRIMARY KEY);');
    for (const migration of ['005_myth_reading_and_shares.sql', '017_share_card_provenance.sql', '025_referral_attribution.sql']) {
      await db.exec((await readFile(`migrations/${migration}`, 'utf8')).replace(/^CREATE EXTENSION IF NOT EXISTS "pgcrypto";.*$/m, ''));
    }
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), 'https://synthetic.example/sql', 'no external transport');
      const body = JSON.parse(String(init?.body));
      const out = await db.query(body.query, body.params, { rowMode: 'array' });
      return Response.json({ rows: (out.rows as unknown[][]).map(row => row.map(v => v instanceof Date ? v.toISOString() : v)), fields: out.fields });
    };
    const { POST: create } = await import('../app/api/share/route');
    const { GET: read, DELETE: remove } = await import('../app/api/share/[id]/route');
    const { GET: mine } = await import('../app/api/share/mine/route');
    const { POST: react } = await import('../app/api/share/[id]/respond/route');
    const path = '/api/share';
    assert.equal((await create(req(path, 'POST', 1, card))).status, 400);
    assert.equal((await create(req(path, 'POST', 1, { ...card, publishLink: true }, 'https://other.example'))).status, 403);
    assert.equal((await create(req(path, 'POST', undefined, { ...card, publishLink: true }))).status, 401);
    const created = await create(req(path, 'POST', 1, { ...card, publishLink: true }));
    assert.equal(created.status, 200);
    const { id } = await created.json();
    const context = { params: Promise.resolve({ id }) };
    const item = `${path}/${id}`;
    const publicView = await read(req(item), context);
    assert.equal(publicView.headers.get('cache-control'), 'no-store');
    assert.equal((await publicView.json()).card.dedicatedTo, card.dedicatedTo);
    assert.equal((await react(req(`${item}/respond`, 'POST', undefined, { marker: 'pattern' }), context)).status, 200);
    assert.equal((await remove(req(item, 'DELETE', undefined), context)).status, 401);
    assert.equal((await remove(req(item, 'DELETE', 1, undefined, 'https://other.example'), context)).status, 403);
    assert.equal((await remove(req(item, 'DELETE', 2), context)).status, 404);
    assert.equal((await (await read(req(item), context)).json()).card.responseCounts.pattern, 1);
    assert.equal((await remove(req(item, 'DELETE', 1), context)).status, 200);
    assert.equal((await read(req(item), context)).status, 404);
    assert.equal((await react(req(`${item}/respond`, 'POST', undefined, { marker: 'pattern' }), context)).status, 404);
    assert.deepEqual((await db.query('SELECT * FROM share_response')).rows, []);
    assert.equal((await (await mine(req(`${path}/mine`, 'GET', 1))).json()).shares.length, 0);

    // Every older share remains reachable in the owner UI, even if the last
    // row in the previous page was removed before requesting the next page.
    await db.exec(`INSERT INTO share_card (owner_user_id,line,marker,voice_key)
      SELECT 1, 'fixture', 'pattern', 'volva' FROM generate_series(1, 20);
      INSERT INTO share_card (owner_user_id,line,marker,voice_key,created_at)
      VALUES (1, 'oldest fixture','pattern','volva',now()-interval '1 day'),
             (2, 'other owner','pattern','volva',now()-interval '1 day');`);
    const page = await (await mine(req(`${path}/mine`, 'GET', 1))).json();
    assert.equal(page.shares.length, 20);
    assert.ok(page.older);
    const end = { params: Promise.resolve({ id: page.older.id }) };
    assert.equal((await remove(req(`${path}/${page.older.id}`, 'DELETE', 1), end)).status, 200);
    const qs = new URLSearchParams({ beforeId: page.older.id, beforeTime: page.older.time });
    const older = await (await mine(req(`${path}/mine?${qs}`, 'GET', 1))).json();
    assert.deepEqual(older.shares.map((row: { line: string }) => row.line), ['oldest fixture']);
    assert.equal(older.older, null);
  } finally {
    neonConfig.fetchEndpoint = endpoint;
    globalThis.fetch = realFetch;
    for (const key of ['DATABASE_URL','ELDER_SESSION_SECRET']) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
    }
    await db.close();
  }
});
