import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET, POST } from '../app/api/age-check/route';
import { adultAccessExpiry, ADULT_ACCESS_COOKIE } from '../lib/adultAccess';
import { signSession } from '../lib/auth';

const host = 'https://elder.example';
const request = (path = '/api/age-check', options?: RequestInit) => new NextRequest(host + path, options as ConstructorParameters<typeof NextRequest>[1]);
const answer = (body: unknown, origin = host, type = 'application/json') => POST(request('/api/age-check', {
  method: 'POST', headers: { origin, 'content-type': type }, body: JSON.stringify(body),
}));
const withCookie = (cookie: string) => request('/api/age-check', { headers: { cookie } });

test('age confirmation is first-party, affirmative, short-lived and stores no personal data', async () => {
  const env = { ...process.env };
  const realNow = Date.now;
  try {
    process.env.ELDER_SESSION_SECRET = 'test-only-attestation-secret';
    assert.equal(await GET(request()).json().then(d => d.expiresAt), null);
    assert.equal((await answer({ adult: true }, 'https://not-the-elder.example')).status, 403);
    const browser = await POST(request('/api/age-check', { method: 'POST', headers: {
      host: 'front.elder.example', origin: 'https://front.elder.example',
      'sec-fetch-site': 'same-origin', 'content-type': 'application/json',
    }, body: JSON.stringify({ adult: true }) }));
    assert.equal(browser.status, 200);
    const otherSite = await POST(request('/api/age-check', { method: 'POST', headers: {
      origin: host, 'sec-fetch-site': 'same-site', 'content-type': 'application/json',
    }, body: JSON.stringify({ adult: true }) }));
    assert.equal(otherSite.status, 403);

    assert.equal((await answer({ adult: true }, host, 'text/plain')).status, 415);
    assert.equal((await answer({ adult: 'true' })).status, 400);
    assert.equal((await answer({ adult: true, name: 'dummy' })).status, 400);
    const first = await answer({ adult: true });
    const set = first.headers.get('set-cookie')!;
    const cookie = set.split(';')[0];
    const { expiresAt } = await first.json();
    assert.match(set, /HttpOnly/i);
    assert.match(set, /SameSite=lax/i);
    assert.match(cookie, new RegExp(`^${ADULT_ACCESS_COOKIE}=\\d{13}\\.[a-f0-9]{64}$`));
    assert.equal(adultAccessExpiry(withCookie(cookie)), expiresAt);
    assert.equal(adultAccessExpiry(withCookie(cookie + 'f')), null);
    assert.equal(adultAccessExpiry(withCookie(`${ADULT_ACCESS_COOKIE}=${signSession(1)}`)), null);
    const declined = await answer({ adult: false });
    assert.equal((await declined.json()).expiresAt, null);
    assert.match(declined.headers.get('set-cookie')!, /Max-Age=0/i);
    Date.now = () => expiresAt;
    assert.equal(adultAccessExpiry(withCookie(cookie)), null);
    delete process.env.ELDER_SESSION_SECRET;
    assert.equal((await answer({ adult: true })).status, 503);
  } finally {
    Date.now = realNow;
    if (env.ELDER_SESSION_SECRET === undefined) delete process.env.ELDER_SESSION_SECRET;
    else process.env.ELDER_SESSION_SECRET = env.ELDER_SESSION_SECRET;
  }
});

test('guest and signed-in readings without confirmation cannot reach a model or DB; acute help stays open', async () => {
  const env = { ...process.env };
  const savedFetch = globalThis.fetch;
  try {
    process.env.DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:9/synthetic';
    process.env.ELDER_SESSION_SECRET = 'test-only-attestation-secret';
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => { assert.fail('Unexpected network during age gate'); };
    const { POST: divine } = await import('../app/api/divine/route');
    const { POST: threshold } = await import('../app/api/threshold/route');
    const read = (content: string, cookie?: string) => request('/api/divine', {
      method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ messages: [{ role: 'user', content }] }),
    });
    const ordinary = 'What can a quiet walk tell me about attention?';
    for (const cookie of [undefined, `elder_session=${signSession(1)}`, `${ADULT_ACCESS_COOKIE}=1`]) {
      const blocked = await divine(read(ordinary, cookie));
      assert.equal(blocked.status, 403);
      assert.equal((await blocked.json()).code, 'age_confirmation_required');
      assert.equal(blocked.headers.get('cache-control'), 'no-store');
    }
    assert.equal((await threshold(request('/api/threshold', { method: 'POST' }))).status, 403);
    const crisis = await divine(read('I don’t want to be here anymore.'));
    assert.equal(crisis.status, 200);
    assert.equal((await crisis.json()).crisisHelpPath, '/crisis-help.html');
  } finally {
    globalThis.fetch = savedFetch;
    for (const key of ['ELDER_SESSION_SECRET', 'DATABASE_URL', 'ANTHROPIC_API_KEY']) {
      if (env[key] === undefined) delete process.env[key]; else process.env[key] = env[key];
    }
  }
});
