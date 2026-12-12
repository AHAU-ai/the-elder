import { randomUUID } from 'node:crypto';
/**
 * billingStore.ts — Neon persistence for elder_billing and stripe_event
 * (migrations/031_stripe_billing.sql). Unlike tierLedger's fail-closed
 * setters, everything here THROWS on a database error: the webhook turns a
 * throw into a 500 so Stripe retries, and an infrastructure failure never
 * looks like a processed payment.
 */
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { EntitlementDecision } from './billingEntitlement';
import type { Interval, PaidTier } from '@/config/billing';

let _sql: NeonQueryFunction<false, false> | null = null;
function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  if (!_sql) _sql = neon(process.env.DATABASE_URL!);
  return _sql(strings, ...values);
}

export interface BillingRow {
  userId: number;
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  planTier: PaidTier | null;
  billingInterval: Interval | null;
  stripeStatus: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
}

export interface BillingUpsert {
  userId: number;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  planTier: PaidTier;
  billingInterval: Interval;
  stripeStatus: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date;
}

/** The persistence surface stripeSync needs; an in-memory fake implements it in tests. */
export interface BillingStore {
  getBillingByCustomer(customerId: string): Promise<BillingRow | null>;
  applySubscription(row: BillingUpsert, decision: EntitlementDecision): Promise<boolean>;
}

function toRow(r: Record<string, unknown>): BillingRow {
  return {
    userId: Number(r.user_id),
    stripeCustomerId: String(r.stripe_customer_id),
    stripeSubscriptionId: (r.stripe_subscription_id as string | null) ?? null,
    planTier: (r.plan_tier as PaidTier | null) ?? null,
    billingInterval: (r.billing_interval as Interval | null) ?? null,
    stripeStatus: (r.stripe_status as string | null) ?? null,
    cancelAtPeriodEnd: r.cancel_at_period_end === true,
    currentPeriodEnd: r.current_period_end ? new Date(r.current_period_end as string) : null,
  };
}

export async function getBillingByUser(userId: number): Promise<BillingRow | null> {
  const rows = await sql`SELECT * FROM elder_billing WHERE user_id = ${userId} LIMIT 1`;
  return rows[0] ? toRow(rows[0]) : null;
}

/** Create the customer link before checkout so retries reuse one Customer. Returns the stored row. */
export async function ensureBillingCustomer(userId: number, customerId: string): Promise<BillingRow> {
  await sql`
    INSERT INTO elder_billing (user_id, stripe_customer_id)
    VALUES (${userId}, ${customerId})
    ON CONFLICT (user_id) DO NOTHING
  `;
  const row = await getBillingByUser(userId);
  if (!row) throw new Error(`ensureBillingCustomer: no row for user ${userId}`);
  return row;
}

export const pgBillingStore: BillingStore = {
  async getBillingByCustomer(customerId) {
    const rows = await sql`SELECT * FROM elder_billing WHERE stripe_customer_id = ${customerId} LIMIT 1`;
    return rows[0] ? toRow(rows[0]) : null;
  },
  async applySubscription(b, decision) {
    const writeTier = decision.kind === 'grant' || decision.kind === 'expire';
    const tier = writeTier ? decision.tier : null;
    const expires = writeTier ? decision.expiresAt.toISOString() : null;
    // Ownership, the subscription race and the entitlement change are one
    // statement. A competing subscription cannot win a stale read then
    // update elder_user after another live subscription has claimed the row.
    const [result] = await sql`
      WITH accepted AS (
        UPDATE elder_billing SET
          stripe_subscription_id = ${b.stripeSubscriptionId}, plan_tier = ${b.planTier},
          billing_interval = ${b.billingInterval}, stripe_status = ${b.stripeStatus},
          cancel_at_period_end = ${b.cancelAtPeriodEnd}, current_period_end = ${b.currentPeriodEnd.toISOString()},
          updated_at = now()
        WHERE user_id = ${b.userId} AND stripe_customer_id = ${b.stripeCustomerId}
          AND (stripe_subscription_id IS NULL OR stripe_subscription_id = ${b.stripeSubscriptionId}
            OR stripe_status IS NULL OR stripe_status IN ('canceled', 'incomplete_expired'))
        RETURNING user_id
      ), entitlement AS (
        UPDATE elder_user AS u SET tier = ${tier}, tier_expires_at = ${expires}
        FROM accepted WHERE u.id = accepted.user_id AND ${writeTier}
        RETURNING u.id
      )
      SELECT EXISTS (SELECT 1 FROM accepted) AS applied
    `;
    return result?.applied === true;
  },
};

/** Webhook event bookkeeping. Returns true when this event still needs processing. */
export async function claimStripeEvent(id: string, type: string): Promise<boolean> {
  const inserted = await sql`
    INSERT INTO stripe_event (id, type) VALUES (${id}, ${type})
    ON CONFLICT (id) DO NOTHING RETURNING id
  `;
  if (inserted.length > 0) return true;
  const rows = await sql`SELECT processed_at FROM stripe_event WHERE id = ${id} LIMIT 1`;
  return !rows[0]?.processed_at; // unprocessed row: an earlier attempt died, retry it
}

export async function markStripeEventProcessed(id: string): Promise<void> {
  await sql`UPDATE stripe_event SET processed_at = now() WHERE id = ${id}`;
}

export async function pruneStripeEvents(olderThanDays = 30): Promise<void> {
  await sql`DELETE FROM stripe_event WHERE received_at < now() - (${olderThanDays} * interval '1 day')`;
}

/** Reserve across both intervals, not just one plan. Can be reused, never superseded before expiry. */
export async function reserveCheckout(userId: number, customerId: string, price: string) {
  const key = randomUUID();
  const [r] = await sql`
    UPDATE elder_billing SET
      checkout_key = CASE WHEN checkout_deadline > now() THEN checkout_key ELSE ${key} END,
      checkout_price = CASE WHEN checkout_deadline > now() THEN checkout_price ELSE ${price} END,
      checkout_url = CASE WHEN checkout_deadline > now() THEN checkout_url ELSE NULL END,
      checkout_deadline = CASE WHEN checkout_deadline > now() THEN checkout_deadline ELSE date_trunc('second', now()) + interval '45 minutes' END
    WHERE user_id = ${userId} AND stripe_customer_id = ${customerId}
    AND (stripe_status IS NULL OR stripe_status IN ('canceled', 'incomplete_expired'))
    RETURNING checkout_key, checkout_price, checkout_deadline::text AS checkout_deadline, checkout_url
  `;
  return r ? { key: String(r.checkout_key), price: String(r.checkout_price), expires: new Date(String(r.checkout_deadline)), url: r.checkout_url as string | null } : null;
}
export async function recordCheckoutUrl(userId: number, key: string, url: string) {
  await sql`UPDATE elder_billing SET checkout_url = ${url} WHERE user_id = ${userId} AND checkout_key = ${key}`;
}
