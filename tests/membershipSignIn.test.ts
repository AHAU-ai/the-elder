import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neonConfig } from '@neondatabase/serverless';
import { NextRequest } from 'next/server';
import { GET } from '../app/api/auth/verify/route';

test('a member sign-in link returns to the selected membership page with a session', async () => {
  const env = { ...process.env };
  const network = globalThis.fetch;
  const ep = neonConfig.fetchEndpoint;
  const calls: string[] = [];
  neonConfig.fetchEndpoint = 'https://synthetic.example/sql';
  process.env.DATABASE_URL = 'postgresql://dummy:dummy@synthetic.example/test';
  process.env.ELDER_SESSION_SECRET = 'fixture-signing-secret';
  globalThis.fetch = async (input, init) => {
    assert.equal(new URL(input instanceof Request ? input.url : String(input)).hostname, 'synthetic.example');
    const p = JSON.parse(String(init?.body));
    if (/UPDATE elder_login_token/.test(p.query)) {
      calls.push('consume');
      const rows = p.params[0] === 'sample-link' ? [['fake@example.test']] : [];
      return Response.json({rows, fields:[{name:'email',dataTypeID:25}]});
    }
    if (/INSERT INTO elder_user/.test(p.query)) {
      calls.push('account');
      return Response.json({rows:[['42']],fields:[{name:'id',dataTypeID:20}]});
    }
    throw new Error('No other calls expected');
  };
  try {
    let result = await GET(new NextRequest('http://localhost/api/auth/verify?token=sample-link&next=membership'));
    assert.equal(result.headers.get('location'), 'http://localhost/membership');
    assert.match(result.headers.get('set-cookie')!, /elder_session=.*HttpOnly/i);
    assert.deepEqual(calls.splice(0), ['consume','account']);
    result = await GET(new NextRequest('http://localhost/api/auth/verify?token=expired&next=membership'));
    assert.equal(result.headers.get('location'), 'http://localhost/membership?authError=1');
    assert.equal(result.headers.get('set-cookie'), null);
    assert.deepEqual(calls, ['consume']);
  } finally {
    globalThis.fetch = network;
    neonConfig.fetchEndpoint = ep;
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
  }
});
