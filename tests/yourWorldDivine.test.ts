import { withAdultCookie } from './support/affirmAdult';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { neonConfig } from '@neondatabase/serverless';
import Anthropic from '@anthropic-ai/sdk';
import { NextRequest } from 'next/server';
import { signSession } from '../lib/auth';
import { WELFARE_JUDGE_SYSTEM } from '../lib/welfareGate';
import { MORE_TOKEN } from '../lib/segmentedDelivery';
import { worldStore } from '../lib/yourWorld/store';

test('real reading route: consented same-lineage recall, no change to crisis or Guardian outcomes', async () => {
  const env = { ...process.env };
  const fetch = globalThis.fetch;
  const endpoint = neonConfig.fetchEndpoint;
  const realCreate = Anthropic.Messages.prototype.create;
  const db = new PGlite();
  const queries: string[] = [];
  const systems: string[] = [];
  let tier = 'ordinary';
  let guard = true;
  const prose = 'The lantern that had stood in the window now comes with you down the path. What would one next step be?';
  let reading = prose;
  let ip = 0;
  try {
    for (const key of ['ELDER_YOUR_WORLD', 'ELDER_YOUR_WORLD_IMAGES', 'ELDER_GUEST_PREVIEW_ENABLED', 'VOYAGE_API_KEY',
      'YOUR_WORLD_WORKER_SECRET', 'MYTH_FIRST_ENABLED', 'FIGURE_CONTINUITY_ENABLED', 'SENTRY_DSN', 'NEXT_PUBLIC_SENTRY_DSN']) delete process.env[key];
    Object.assign(process.env, { DATABASE_URL: 'postgresql://fixture:fixture@synthetic.example/elder', ANTHROPIC_API_KEY: 'mock-not-used',
      ELDER_CORPUS_VERSION: 'offline-fixture', ELDER_SESSION_SECRET: 'fixture-secret', ELDER_TELEMETRY_DISABLED: 'true' });
    neonConfig.fetchEndpoint = 'https://synthetic.example/sql';
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      assert.equal(url.href, 'https://synthetic.example/sql', 'no external transport');
      const body = JSON.parse(String(init?.body));
      queries.push(body.query);
      const result = await db.query(body.query, body.params, { rowMode: 'array' });
      return Response.json({ rows: (result.rows as unknown[][]).map(row => row.map((v, i) => [114, 3802].includes(result.fields[i].dataTypeID) && v !== null ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 't' : 'f') :
        v instanceof Date ? v.toISOString().replace('T', ' ').replace('Z', '+00') : v ?? null)), fields: result.fields });
    };
    Anthropic.Messages.prototype.create = async function (params: any) {
      const system = String(params.system || '');
      let output = reading;
      if (system === WELFARE_JUDGE_SYSTEM) output = JSON.stringify({ tier, signals: [] });
      else if (system.includes('{"passed": true}')) output = guard ? '{"passed": true}' :
        '{"passed": false, "violations": [{"category": "LINEAGE_BREACH", "detail": "synthetic decline"}]}';
      else if (params.max_tokens === 300) output = '{}';
      else systems.push(system);
      return { id: 'msg_test', type: 'message', role: 'assistant', model: params.model,
        content: [{ type: 'text', text: output }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } };
    } as typeof realCreate;
    await db.exec(`CREATE TABLE elder_user (id bigint PRIMARY KEY, tier text, tier_expires_at timestamptz,
      seeker_deepen_used boolean DEFAULT false, seeker_council_used boolean DEFAULT false, is_tester boolean DEFAULT false);
      CREATE TABLE visit_record (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id bigint NOT NULL REFERENCES elder_user(id) ON DELETE CASCADE,
        chain_id uuid NOT NULL, visit_mode text NOT NULL, lineage_key text NOT NULL, myth_title text, archetype text, depth int NOT NULL,
        offering text, elder_response text NOT NULL, markers jsonb, markers_confirmed jsonb, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE altar_record (user_id bigint, lineage text, signal text, created_at timestamptz);
      CREATE TABLE consent_grant (id bigint, tradition text, voice_key text, holder_name text, version text, status text, granted_at timestamptz);
      CREATE TABLE marker_trajectory (id bigint, marker_type text, marker_value text, pending_stage text, user_id bigint,
        depth_stage_updated_at timestamptz, last_seen timestamptz);
      CREATE TABLE myth_archetype (id bigint, lineage_key text, archetype_name text, summary text, people_circumstances text,
        reading_count int, depth_stage text, updated_at timestamptz, user_id bigint);
      INSERT INTO elder_user (id,tier,tier_expires_at) VALUES (1,'kept',now()+interval '10 days');`);
    for (const migration of ['019_rate_limit_bucket.sql', '031_stripe_billing.sql', '037_your_world.sql']) {
      await db.exec(await readFile(`migrations/${migration}`, 'utf8'));
    }
    await db.exec(`INSERT INTO elder_billing (user_id,stripe_customer_id,stripe_subscription_id,plan_tier,stripe_status,current_period_end)
      VALUES (1,'fixture-customer','fixture-subscription','kept','active',now()+interval '10 days')`);
    const { POST } = await import('../app/api/divine/route');
    const call = async (input: Record<string, unknown> = {}) => {
      queries.length = 0;
      systems.length = 0;
      const response = await POST(new NextRequest('http://localhost/api/divine', { method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': `192.0.2.${++ip}`, cookie: withAdultCookie(`elder_session=${signSession(1)}`) },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'I am considering a change of work next spring.' }],
          lineageKey: 'norse', mode: 'reading', ...input }),
      }));
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return { data, worldQueries: queries.filter(q => q.includes('your_world')), systems: [...systems] };
    };
    const off = await call();
    assert.equal(off.data.text, prose);
    assert.equal(off.worldQueries.length, 0);
    assert.equal(off.data.yourWorldSaved, undefined);
    const store = worldStore();
    process.env.ELDER_YOUR_WORLD = 'true';
    assert.equal(await store.settings(1, { enabled: true, images: false }, false), true);
    const initial = await call({ mode: 'council' });
    assert.equal(initial.data.yourWorldSaved, true, 'first CouncilTabs exchange can be a completed reading');
    assert.doesNotMatch(initial.systems[0], /YOUR WORLD:/);
    assert.equal(await store.keep(1, initial.data.visitId, 'lantern', 'Private label must not be in system'), true);
    assert.equal(await store.reflect(1, initial.data.visitId, 'Private note must not be in system'), true);
    const recalled = await call();
    assert.equal(recalled.data.yourWorldSaved, true);
    assert.match(recalled.systems[0], /YOUR WORLD:.*lantern/);
    assert.doesNotMatch(recalled.systems[0], /Private (label|note) must not/);
    const differentLineage = await call({ lineageKey: 'greek' });
    assert.equal(differentLineage.data.yourWorldSaved, true);
    assert.doesNotMatch(differentLineage.systems[0], /YOUR WORLD:/);
    const thread = await call({ mode: 'council', messages: [{ role: 'user', content: 'I am considering a new job.' },
      { role: 'assistant', content: prose }, { role: 'user', content: 'What about next year?' }] });
    assert.equal(thread.worldQueries.length, 0);
    assert.equal((await call({ sessionMode: 'classroom' })).worldQueries.length, 0);
    reading = `${prose}\n${MORE_TOKEN}`;
    const partial = await call({ lineageKey: 'norse', segmented: true, segment: 0 });
    assert.equal(partial.data.moreToCome, true);
    assert.equal(partial.data.yourWorldSaved, undefined);
    reading = prose;
    tier = 'distress';
    const distress = await call();
    assert.equal(distress.worldQueries.length, 0);
    assert.equal(distress.data.yourWorldSaved, undefined);
    tier = 'crisis';
    const crisis = await call();
    assert.equal(crisis.systems.length, 0);
    assert.equal(crisis.worldQueries.length, 0);
    assert.equal(crisis.data.crisisHelpPath, '/crisis-help.html');
    tier = 'ordinary';
    guard = false;
    const declined = await call();
    assert.equal(declined.data.ceilingCategory, 'guardian_rejected');
    assert.equal(declined.data.yourWorldSaved, undefined);
    assert.equal((await store.load(1, 0, false)).cards.length, 3);
  } finally {
    Anthropic.Messages.prototype.create = realCreate;
    globalThis.fetch = fetch;
    neonConfig.fetchEndpoint = endpoint;
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    await db.close();
  }
});
