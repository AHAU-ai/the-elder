import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';
import { signSession } from '../lib/auth';
import { worldStore } from '../lib/yourWorld/store';
import { imagePrompt, isMotif, recallPrompt } from '../lib/yourWorld/model';
import { generateWorldImage } from '../lib/yourWorld/worker';
import { imageWorkerConfig } from '../lib/yourWorld/config';
import * as route from '../app/api/your-world/route';
import { POST as runWorker } from '../app/api/cron/your-world-images/route';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/uRcAAAAASUVORK5CYII=', 'base64');

// Real database engine, only in process. Never reads DATABASE_URL.
test('only consenting paid owners accrue cards, with lineage-bound recall and releasable private data', async () => {
  const db = new PGlite();
  const world = worldStore(async (text, values) => (await db.query(text, values)).rows as Record<string, unknown>[]);
  try {
    await db.exec(`CREATE TABLE elder_user (id bigint PRIMARY KEY, tier text, tier_expires_at timestamptz, is_tester boolean NOT NULL DEFAULT false);
      CREATE TABLE visit_record (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id bigint NOT NULL REFERENCES elder_user(id) ON DELETE CASCADE,
        lineage_key text NOT NULL, myth_title text, elder_response text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
      INSERT INTO elder_user (id,tier,tier_expires_at,is_tester) VALUES
        (1,'kept',now()+interval '10 days',false),(2,'council',now()+interval '10 days',false),
        (3,'council',NULL,true),(4,'kept',now()+interval '10 days',false);`);
    for (const path of ['031_stripe_billing.sql', '037_your_world.sql', '037_your_world.sql']) await db.exec(await readFile(`migrations/${path}`, 'utf8'));
    await db.exec(`INSERT INTO elder_billing (user_id,stripe_customer_id,stripe_subscription_id,plan_tier,stripe_status,current_period_end)
      VALUES (1,'c1','s1','kept','active',now()+interval '10 days'),(2,'c2','s2','council','trialing',now()+interval '10 days'),
      (4,'c4','s4','kept','past_due',now()+interval '10 days')`);
    const visit = async (owner: number, lineage = 'norse') => String((await db.query(
      `INSERT INTO visit_record (user_id,lineage_key,myth_title,elder_response) VALUES ($1,$2,'A small light','Private synthetic reading') RETURNING id`,
      [owner, lineage])).rows[0]['id']);
    const old = await visit(1);
    assert.equal(await world.context(1, 'norse'), null);
    assert.equal((await world.load(1, 0, true)).cards.length, 0);
    assert.equal(await world.settings(3, { enabled: true, images: true }, true), false, 'tester is not a paid subscriber');
    assert.equal(await world.settings(4, { enabled: true, images: false }, true), false, 'past due is not active');
    assert.equal(await world.settings(1, { enabled: true, images: true }, false), false, 'no provider config');
    assert.equal(await world.settings(1, { enabled: true, images: false }, true), true);
    const initial = await world.context(1, 'norse');
    assert.ok(initial);
    assert.equal(await world.keep(1, old, 'stone', 'Old relic'), false, 'no retrospective import');
    const first = await visit(1);
    assert.equal(await world.record(1, first, initial, true), true);
    assert.equal(await world.record(1, first, initial, true), false, 'one card per visit');
    assert.equal((await world.load(1, 0, true)).cards[0].image, 'none');
    assert.equal(await world.claim(2), null, 'no illustrations before separate opt-in');
    assert.equal(await world.keep(2, first, 'river', 'Cross account'), false);
    assert.equal(await world.keep(1, first, 'lantern', 'Private name'), true);
    assert.equal(await world.keep(1, first, 'door', 'Silent replacement'), false);
    const [symbol] = (await world.load(1, 0, true)).symbols;
    assert.equal((await world.context(1, 'maya'))?.motif, null, 'no cross-lineage recall');
    assert.equal(await world.rename(2, symbol.id, 'Cross account'), false);
    assert.equal(await world.rename(1, symbol.id, 'Private renamed light'), true);
    assert.equal((await world.context(1, 'norse'))?.symbolId, symbol.id);
    assert.equal(await world.release(2, symbol.id), false);
    assert.equal(await world.reflect(2, first, 'Cross account'), false);
    assert.equal(await world.reflect(1, first, 'There is room to wait.'), true);
    assert.equal((await world.load(1, 0, true)).cards[0].reflection, 'There is room to wait.');
    assert.equal(await world.settings(1, { enabled: true, images: true }, true), true);
    assert.equal(await world.record(1, await visit(1), initial, true), false, 'old revision cannot enqueue');
    const recall = await world.context(1, 'norse');
    assert.ok(recall);
    assert.equal(recall.motif, 'lantern');
    assert.ok(!JSON.stringify(recall).includes('Private renamed light'));
    const other = await visit(2);
    assert.equal(await world.record(1, other, recall, true), false);
    const second = await visit(1);
    assert.equal(await world.record(1, second, recall, true), true);
    const third = await visit(1);
    assert.equal(await world.record(1, third, recall, true), true);
    assert.equal((await world.load(2, 0, true)).cards.length, 0);
    const claims = (await Promise.all([world.claim(1), world.claim(1)])).filter(Boolean);
    assert.equal(claims.length, 1, 'explicit global limit is not exceeded');
    assert.equal(claims[0].motif, 'lantern');
    assert.ok(claims[0].scene > 0, 'same motif, different image setting');
    const claimedId = claims[0].visitId;
    await world.finish(claimedId, { bytes: png, mime: 'image/png' });
    assert.deepEqual((await world.picture(1, claimedId))?.bytes, png);
    assert.equal(await world.picture(2, claimedId), null);
    assert.equal(await world.remove(2, claimedId), false);
    const job = await world.claim(2);
    assert.ok(job && job.visitId !== claimedId);
    assert.equal(await world.settings(1, { enabled: false, images: false }, true), true);
    assert.equal(await world.context(1, 'norse'), null);
    assert.equal(await world.settings(1, { enabled: true, images: true }, true), true);
    await world.finish(job.visitId, { bytes: png, mime: 'image/png' });
    assert.equal(await world.picture(1, job.visitId), null, 'a completed request cannot save after consent is withdrawn');
    assert.equal(await world.claim(5), null, 'never retries attempted or ready jobs');
    await db.exec("UPDATE elder_billing SET stripe_status = 'past_due' WHERE user_id = 1");
    assert.equal(await world.context(1, 'norse'), null, 'lapsed members do not get recall');
    assert.equal(await world.settings(1, { enabled: true, images: false }, false), true, 'lapsed members can still turn images off');
    assert.equal((await world.load(1, 0, true)).cards.length, 3, 'lapse never hides history');
    assert.equal(await world.release(1, symbol.id), true);
    assert.equal((await world.load(1, 0, true)).symbols.length, 0);
    assert.ok(await world.picture(1, claimedId), 'releasing a motif does not rewrite historical images');
    await db.query('DELETE FROM visit_record WHERE id = $1', [claimedId]);
    assert.equal(await world.picture(1, claimedId), null, 'Journal release cascades to the private image');
    assert.equal(await world.remove(1, first), true);
    assert.equal((await db.query('SELECT id FROM visit_record WHERE id = $1', [first])).rows.length, 1, 'World card removal leaves Journal alone');
  } finally { await db.close(); }
});

test('the image worker sends a generic photorealistic scene, once, and accepts only bounded raster results', async () => {
  assert.equal(isMotif('__proto__'), false);
  assert.equal(recallPrompt(null), '');
  assert.match(recallPrompt('lantern'), /let the image return once/);
  assert.notEqual(imagePrompt('lantern', 1), imagePrompt('lantern', 2));
  const config = { model: 'gemini-2.5-flash-image', key: 'mock-key' };
  const job = { visitId: 'never-sent-to-provider', motif: 'lantern' as const, scene: 2 };
  const fixture = (mime: string, bytes = png) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: mime, data: bytes.toString('base64') } }] } }] });
  let calls = 0;
  const image = await generateWorldImage(job, config, async (input, init) => {
    calls++;
    assert.equal(new URL(String(input)).hostname, 'generativelanguage.googleapis.com');
    assert.equal(new URL(String(input)).search, '');
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.method, 'POST');
    const body = String(init?.body);
    assert.match(body, /photorealistic.*lantern/);
    assert.doesNotMatch(body, /never-sent-to-provider|mock-key|lineage|reflection/);
    return Response.json(fixture('image/png'));
  });
  assert.equal(calls, 1);
  assert.deepEqual(image, { mime: 'image/png', bytes: png });
  assert.equal(await generateWorldImage(job, config, async () => Response.json(fixture('image/svg+xml'))), null);
  assert.equal(await generateWorldImage(job, config, async () => Response.json(fixture('image/png', Buffer.alloc(20, 'a')))), null);
  assert.equal(await generateWorldImage(job, config, async () => new Response('x'.repeat(3_400_000))), null);
  assert.equal(await generateWorldImage(job, config, async () => Response.json({ candidates: [{ ...fixture('image/png').candidates[0], finishReason: 'SAFETY' }] })), null);
});

test('disabled routes do not touch DB; signed sessions and same-origin mutation are required before DB access', async () => {
  const env = { ...process.env };
  const req = 'http://localhost:3000/api/your-world';
  try {
    delete process.env.ELDER_YOUR_WORLD;
    delete process.env.DATABASE_URL;
    assert.equal((await route.GET(new NextRequest(req))).status, 404);
    assert.equal((await runWorker(new NextRequest(req))).status, 404);
    process.env.ELDER_YOUR_WORLD = 'true';
    process.env.ELDER_SESSION_SECRET = 'local-fixture-key';
    assert.equal((await route.GET(new NextRequest(req))).status, 401);
    const cookie = `elder_session=${signSession(1)}`;
    assert.equal((await route.GET(new NextRequest(req + '?image=invalid', { headers: { cookie } }))).status, 404);
    for (const origin of ['https://example.test', 'null']) {
      const result = await route.POST(new NextRequest(req, { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: '{}' }));
      assert.equal(result.status, 400);
    }
    const tooLarge = await route.POST(new NextRequest(req, { method: 'POST', headers: { cookie, origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: 'x'.repeat(4097) }));
    assert.equal(tooLarge.status, 400);
    Object.assign(process.env, { ELDER_YOUR_WORLD_IMAGES: 'true', YOUR_WORLD_WORKER_SECRET: 'offline-example-worker-secret-long-enough',
      YOUR_WORLD_GEMINI_KEY: 'fixture-key', YOUR_WORLD_DAILY_IMAGE_LIMIT: '1', YOUR_WORLD_IMAGE_MODEL: 'gemini-2.5-flash-image' });
    assert.ok(imageWorkerConfig());
    assert.equal((await runWorker(new NextRequest(req))).status, 401);
    process.env.YOUR_WORLD_DAILY_IMAGE_LIMIT = '0';
    assert.equal(imageWorkerConfig(), null);
  } finally { process.env = env; }
});
