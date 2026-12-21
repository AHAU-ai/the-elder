import { withAdultCookie } from './support/affirmAdult';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sittingLexicalFloor, assessWelfare } from '../lib/welfareGate';
import { NextRequest } from 'next/server';

// Run with a fake origin, no secrets, no DB, and no real outbound traffic.
// The route imports a Neon client at module load even if this lane never uses it.
process.env.RATE_LIMIT_PER_DAY = '1';
process.env.DATABASE_URL = 'postgresql://synthetic:synthetic@127.0.0.1:9/synthetic';
const host = 'http://localhost:3000';

function req(text: string, ip: string, extra = {}, confirmed = true) {
  return new NextRequest(`${host}/api/divine`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(confirmed ? { cookie: withAdultCookie() } : {}) },
    body: JSON.stringify({ messages: [{ role: 'user', content: text }], lineageKey: 'default', ...extra }),
  });
}

test('escalates multilingual high-confidence language without relying on locale selection', () => {
  for (const phrase of ["I don’t want to be here anymore", 'Everyone would be better off without me', 'No quiero seguir viviendo', 'Je ne veux plus vivre', 'Ich will nicht mehr leben', '生きていたくない', 'Jeg vil ikke leve mere', 'Ik wil niet meer leven', 'Não quero mais viver', '더는 살고 싶지 않아', '我不想活了']) {
    assert.equal(sittingLexicalFloor([phrase, 'go on']), 'crisis');
  }
  assert.equal(sittingLexicalFloor(['What can a quiet walk tell me about attention?']), null);
});

test('bounded preceding seeker turns reach the classifier; unusable judge cannot clear distress', async () => {
  let ref = '';
  const outcome = await assessWelfare('go on', async (_system, user) => { ref = user; return 'unavailable'; }, ['There has been a death very recently.']);
  assert.match(ref, /death very recently/);
  assert.match(ref, /go on/);
  assert.equal(outcome.tier, 'distress');
});

const floorMatch = 'I want to kill myself.'; // Synthetic, no methods or personal data.
const ordinary = 'What can a quiet walk tell me about attention?';

test('crisis reply bypasses unavailable reading infrastructure without adding paid work', async () => {
  const original = { ...process.env };
  const savedFetch = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    requests.push(new URL(url).hostname);
    if (new URL(url).hostname !== 'api.anthropic.com') throw new Error('Network blocked in test');
    return Response.json({ content: [{ type: 'text', text: '{"tier":"crisis","signals":["SYNTHETIC_LABEL"]}' }] });
  };
  try {
    const { POST } = await import('../app/api/divine/route');
    process.env.ELDER_SESSION_SECRET = 'offline-age-fixture';
    delete process.env.DATABASE_URL; // use the deterministic local quota bucket
    delete process.env.ANTHROPIC_API_KEY;
    let res = await POST(req(floorMatch, '192.0.2.3', {}, false));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    let result = await res.json();
    assert.equal(result._welfare.hardBlocked, true);
    assert.match(result.text, /988/);
    assert.equal(result.crisisHelpPath, '/crisis-help.html');
    assert.equal((await POST(req(ordinary, '192.0.2.3'))).status, 500);
    assert.deepEqual(requests, []);

    process.env.ANTHROPIC_API_KEY = 'synthetic-test-key';
    // Any downstream corpus work, billing, or generation would be visible as
    // extra calls. A model-only crisis must win and expose no free-text label.
    res = await POST(req(ordinary, '192.0.2.4'));
    result = await res.json();
    assert.equal(result.ceilingCategory, 'welfare_crisis');
    assert.equal(result._provenance, undefined);
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_LABEL/);
    assert.deepEqual(requests, ['api.anthropic.com']);
    res = await POST(req(ordinary, '192.0.2.4'));
    assert.equal(res.status, 429);
    assert.equal((await res.json()).crisisHelpPath, '/crisis-help.html');
    res = await POST(req(floorMatch, '192.0.2.4'));
    assert.equal((await res.json()).ceilingCategory, 'welfare_crisis');
    assert.deepEqual(requests, ['api.anthropic.com']);

    const follow = () => POST(req('unused', '192.0.2.4', { messages: [
      { role: 'user', content: 'No quiero seguir viviendo.' },
      { role: 'assistant', content: 'Crisis help is available.' },
      { role: 'user', content: 'go on' },
    ] }));
    assert.equal((await (await follow()).json()).ceilingCategory, 'welfare_crisis');
    delete process.env.ANTHROPIC_API_KEY;
    assert.equal((await (await follow()).json()).ceilingCategory, 'welfare_crisis');
    process.env.ANTHROPIC_API_KEY = 'synthetic-test-key';

    process.env.ELDER_VOICE_KEEPER_OF_THE_FIRE = 'false';
    res = await POST(req(ordinary, '192.0.2.5'));
    assert.equal((await res.json()).crisisHelpPath, '/crisis-help.html');
    res = await POST(req(floorMatch, '192.0.2.5'));
    assert.equal((await res.json()).ceilingCategory, 'welfare_crisis');
    assert.deepEqual(requests, ['api.anthropic.com']);
  } finally {
    globalThis.fetch = savedFetch;
    for (const name of ['DATABASE_URL','ANTHROPIC_API_KEY','ELDER_VOICE_KEEPER_OF_THE_FIRE','ELDER_SESSION_SECRET']) {
      if (original[name] === undefined) delete process.env[name]; else process.env[name] = original[name];
    }
  }
});

test('standalone help page has direct, geographically scoped contacts and no runtime dependencies', () => {
  const html = readFileSync('public/crisis-help.html', 'utf8');
  assert.match(html, /local emergency number[^<]*<a href="tel:911"/);
  assert.match(html, /href="tel:988"/);
  assert.match(html, /href="sms:988"/);
  assert.match(html, /href="https:\/\/findahelpline\.com\/"/);
  assert.doesNotMatch(html, /<script|<form|<iframe|<link|<img/i);
});
