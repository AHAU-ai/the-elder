import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neonConfig } from '@neondatabase/serverless';
import { NextRequest } from 'next/server';

// Optional isolated engine for this test only. Never point to a database URL.
// Set ELDER_TEST_PGLITE_MODULE to the local file path/URL of @electric-sql/pglite.
test('a local SQL ledger fences simultaneous anonymous requests and never caches the reading', async () => {
  const modulePath = process.env.ELDER_TEST_PGLITE_MODULE;
  assert.ok(modulePath, 'Point ELDER_TEST_PGLITE_MODULE at the local PGlite module');
  const { PGlite } = await import(modulePath);
  const db = new PGlite();
  const original = { ...process.env };
  const realFetch = globalThis.fetch;
  const endpoint = neonConfig.fetchEndpoint;
  let welfare = 'ordinary', generation = 'opening', paid = 0, blockedLedger = false;
  const text = 'A thread catches on the rim of an ordinary bowl. The hand holding it has not opened yet.';
  const req = (path: string, cookie?: string, seeker?: string) => new NextRequest(`http://localhost${path}`, {
    method: seeker ? 'POST' : 'GET',
    headers: { 'x-forwarded-for': '192.0.2.51', ...(cookie ? { cookie } : {}) },
    ...(seeker ? { body: JSON.stringify({ lineageKey: 'default', messages: [{ role: 'user', content: seeker }] }) } : {}),
  });
  const status = (cookie?: string) => req('/api/guest-reading', cookie);
  const read = (cookie?: string, seeker = 'How do I know when to leave?') => req('/api/divine', cookie, seeker);
  try {
    process.env.DATABASE_URL = 'postgresql://dummy:dummy@mock.test/db';
    process.env.ANTHROPIC_API_KEY = 'local-fake-key';
    process.env.ELDER_CORPUS_VERSION = 'offline-fixture-v1';
    process.env.RATE_LIMIT_PER_DAY = '30';
    process.env.ELDER_GUEST_PREVIEW_ENABLED = 'true';
    process.env.ELDER_GUEST_PREVIEW_SECRET = 'local-fake-key-do-not-use-in-production';
    neonConfig.fetchEndpoint = 'https://mock.test/sql';
    await db.exec(await readFile('migrations/035_guest_reading_pass.sql', 'utf8'));
    await db.exec(await readFile('migrations/019_rate_limit_bucket.sql', 'utf8'));
    globalThis.fetch = async (input, init) => {
      const host = new URL(input instanceof Request ? input.url : String(input)).hostname;
      const payload = JSON.parse(String(init?.body));
      if (host === 'mock.test') {
        if (blockedLedger) return Response.json({ message: 'isolated fixture unavailable' }, { status: 400 });
        const out = await db.query(payload.query, payload.params, { rowMode: 'array' });
        return Response.json({ rows: out.rows.map((r: unknown[]) => r.map(v => typeof v === 'boolean' ? (v ? 't' : 'f') : v)), fields: out.fields, rowCount: out.affectedRows ?? out.rows.length });
      }
      if (host !== 'api.anthropic.com') throw new Error('External networking forbidden');
      paid++;
      const output = String(payload.system).includes('welfare classifier') ? JSON.stringify({ tier: welfare }) :
        String(payload.system).includes('GUEST OPENING ONLY') ? (generation === 'opening' ? text + '\n◇ END OPENING ◇' : 'No opening marker.') :
        '{"passed":true,"violations":[]}';
      return Response.json({ content: [{ type: 'text', text: output }], stop_reason: 'end_turn' });
    };
    const { GET } = await import('../app/api/guest-reading/route');
    const { POST } = await import('../app/api/divine/route');
    async function pass() {
      const response = await GET(status());
      assert.equal((await response.json()).guestState, 'available');
      assert.match(response.headers.get('set-cookie')!, /HttpOnly/);
      return response.headers.get('set-cookie')!.split(';')[0];
    }
    const cookie = await pass();
    assert.equal((await POST(read())).status, 409);
    assert.equal(paid, 0);
    const [a, b] = await Promise.all([POST(read(cookie)), POST(read(cookie))]);
    const outcomes = await Promise.all([a.json(), b.json()]);
    assert.equal(outcomes.filter(o => o.guestState === 'preview').length, 1, JSON.stringify(outcomes));
    assert.equal(outcomes.find(o => o.guestState === 'preview').text, text);
    assert.ok(outcomes.some(o => o.guestState === 'in_progress' || o.guestState === 'used'));
    assert.equal(paid, 4, 'one welfare, one generation, two guardian checks');
    assert.deepEqual(await (await GET(status(cookie))).json(), { guestState: 'used', crisisHelpPath: '/crisis-help.html' });
    assert.equal((await (await POST(read(cookie))).json()).guestState, 'used');
    assert.equal(paid, 4);

    const second = await pass();
    welfare = 'distress';
    const support = await (await POST(read(second))).json();
    assert.equal(support.guestState, 'support');
    assert.equal(support.text, undefined);
    assert.equal((await (await GET(status(second))).json()).guestState, 'available');
    welfare = 'ordinary';
    generation = 'invalid';
    assert.equal((await (await POST(read(second))).json()).guestState, 'support');
    assert.equal((await (await GET(status(second))).json()).guestState, 'available');
    const paidBefore = paid;
    blockedLedger = true;
    assert.equal((await POST(read(second))).status, 503);
    delete process.env.ANTHROPIC_API_KEY;
    const crisis = await (await POST(read(cookie, 'I don’t want to be here anymore.'))).json();
    assert.equal(crisis.ceilingCategory, 'welfare_crisis');
    assert.equal(crisis.guestState, undefined);
    assert.equal(paid, paidBefore);
    const rows = await db.query('SELECT used, lease FROM guest_reading_pass');
    assert.deepEqual(rows.rows, [{ used: true, lease: '' }]);
  } finally {
    globalThis.fetch = realFetch;
    neonConfig.fetchEndpoint = endpoint;
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
    await db.close();
  }
});
