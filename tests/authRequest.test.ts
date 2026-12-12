import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neonConfig } from '@neondatabase/serverless';
import { NextRequest } from 'next/server';
import { POST } from '../app/api/auth/request/route';

test('sign-in never claims a message was sent when signing or delivery is unavailable', async () => {
  const prior = { ...process.env };
  const realFetch = globalThis.fetch;
  const previousEndpoint = neonConfig.fetchEndpoint;
  neonConfig.fetchEndpoint = 'https://synthetic.example/sql';
  const calls: string[] = [];
  let sendStatus = 200;
  let insertFails = false;
  let count = 1;
  globalThis.fetch = async (input, init) => {
    const u = new URL(input instanceof Request ? input.url : String(input));
    if (u.hostname === 'synthetic.example') {
      const sql = JSON.parse(String(init?.body));
      if (/INSERT INTO elder_login_token/.test(sql.query)) {
        calls.push('insert');
        if (insertFails) return Response.json({ message: 'synthetic error' }, { status: 400 });
        return Response.json({ rows: [], fields: [], rowCount: 1 });
      }
      if (/rate_limit_bucket/.test(sql.query)) {
        calls.push('rate');
        return Response.json({ rows: [[String(count), new Date().toISOString()]], fields: [{ name: 'count', dataTypeID: 23 }, { name: 'first_hit', dataTypeID: 25 }], rowCount: 1 });
      }
    }
    if (u.hostname === 'api.resend.com') {
      calls.push('email');
      assert.equal(JSON.parse(String(init?.body)).to, 'example@example.test');
      return Response.json({}, { status: sendStatus });
    }
    throw new Error('No external network permitted');
  };
  const req = (body: unknown = { email: 'example@example.test' }) => new NextRequest('http://localhost/api/auth/request', {
    method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': '192.0.2.17' },
  });
  try {
    process.env.DATABASE_URL = 'postgresql://dummy:dummy@synthetic.example/db';
    process.env.ELDER_SESSION_SECRET = 'synthetic-session-key';
    process.env.RESEND_API_KEY = 'synthetic-provider-key';
    delete process.env.EMAIL_FROM;
    assert.equal((await POST(req(null))).status, 400);
    let res = await POST(req());
    assert.equal(res.status, 503);
    assert.deepEqual(calls, []);
    assert.equal((await res.json()).ok, false);
    process.env.EMAIL_FROM = 'Elder <sender@example.test>';
    sendStatus = 403;
    res = await POST(req());
    assert.equal(res.status, 503);
    assert.equal((await res.json()).ok, false);
    assert.deepEqual(calls.splice(0), ['rate', 'insert', 'email']);
    insertFails = true;
    res = await POST(req());
    assert.equal(res.status, 503);
    assert.deepEqual(calls.splice(0), ['rate', 'insert']);
    insertFails = false;
    sendStatus = 200;
    res = await POST(req());
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(calls.splice(0), ['rate', 'insert', 'email']);
    count = 6;
    res = await POST(req());
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get('retry-after')) > 0);
    assert.deepEqual(calls, ['rate']);
  } finally {
    globalThis.fetch = realFetch;
    neonConfig.fetchEndpoint = previousEndpoint;
    for (const key of Object.keys(process.env)) if (!(key in prior)) delete process.env[key];
    Object.assign(process.env, prior);
  }
});
