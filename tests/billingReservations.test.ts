import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { neonConfig } from '@neondatabase/serverless';

// No remote endpoint is ever accessed. Set to an installed local PGlite ESM module.
test('the linked billing account can reserve only one checkout and only one live subscription', async () => {
  const path = process.env.ELDER_TEST_PGLITE_MODULE;
  assert.ok(path);
  const { PGlite } = await import(path);
  const db = new PGlite();
  const old = process.env.DATABASE_URL;
  const endpoint = neonConfig.fetchEndpoint;
  const fetch = globalThis.fetch;
  process.env.DATABASE_URL = 'postgresql://dummy:dummy@synthetic.example/test';
  neonConfig.fetchEndpoint = 'https://synthetic.example/sql';
  globalThis.fetch = async (input, init) => {
    assert.equal(new URL(input instanceof Request ? input.url : String(input)).hostname, 'synthetic.example');
    const p = JSON.parse(String(init?.body));
    const out = await db.query(p.query, p.params, { rowMode: 'array' });
    return Response.json({ rows: out.rows.map((r: unknown[]) => r.map(v => typeof v === 'boolean' ? (v ? 't' : 'f') : v instanceof Date ? v.toISOString() : v)), fields: out.fields });
  };
  try {
    await db.exec("CREATE TABLE elder_user (id BIGINT PRIMARY KEY, tier TEXT DEFAULT 'seeker', tier_expires_at TIMESTAMPTZ); INSERT INTO elder_user(id) VALUES (1), (2);");
    for (const migration of ['031_stripe_billing.sql', '036_billing_checkout_reservation.sql']) await db.exec(await readFile(`migrations/${migration}`, 'utf8'));
    const { pgBillingStore, ensureBillingCustomer, reserveCheckout, recordCheckoutUrl } = await import('../lib/billingStore');
    await ensureBillingCustomer(1, 'cus_sample');
    const pair = await Promise.all([reserveCheckout(1, 'cus_sample', 'price_month'), reserveCheckout(1, 'cus_sample', 'price_year')]);
    assert.ok(pair[0] && pair[1]);
    assert.equal(pair[0].key, pair[1].key);
    assert.equal(pair[0].price, pair[1].price);
    assert.ok(pair[0].expires.getTime() - Date.now() > 44 * 60000);
    await recordCheckoutUrl(1, pair[0].key, 'https://example.test/unpayable-local-fixture');
    assert.equal((await reserveCheckout(1, 'cus_sample', pair[0].price))?.url, 'https://example.test/unpayable-local-fixture');
    const expiresAt = new Date('2030-01-01T00:00:00Z');
    const linked = { userId: 1, stripeCustomerId: 'cus_sample', stripeSubscriptionId: 'sub_1', planTier: 'kept' as const,
      billingInterval: 'year' as const, stripeStatus: 'active', cancelAtPeriodEnd: false, currentPeriodEnd: expiresAt };
    assert.equal(await pgBillingStore.applySubscription({ ...linked, userId: 2 }, { kind:'grant', tier:'kept', expiresAt }), false);
    const outcomes = await Promise.all([pgBillingStore.applySubscription(linked, { kind:'grant', tier:'kept', expiresAt }),
      pgBillingStore.applySubscription({ ...linked, stripeSubscriptionId:'sub_2', planTier:'council' }, { kind:'grant', tier:'council', expiresAt })]);
    assert.deepEqual(outcomes.sort(), [false, true]);
    const owner = (await db.query('SELECT tier FROM elder_user WHERE id = 1')).rows[0];
    assert.equal(owner.tier, (await pgBillingStore.getBillingByCustomer('cus_sample'))?.planTier);
    assert.equal(await reserveCheckout(1, 'cus_sample', 'price_year'), null);
  } finally {
    globalThis.fetch = fetch;
    neonConfig.fetchEndpoint = endpoint;
    if (old === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = old;
    await db.close();
  }
});
