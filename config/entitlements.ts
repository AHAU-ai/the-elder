// config/entitlements.ts
// Tiered Membership catalog (specs/tiered-membership-spec.md).
//
// Pure constants only -- no DB access, no request context. lib/tierLedger.ts
// and lib/tierEntitlement.ts read these; nothing here should import either
// of them back, to keep the catalog independently testable.

export type Tier = 'seeker' | 'kept' | 'council';

export const TIER_RANK: Record<Tier, number> = {
  seeker: 0,
  kept: 1,
  council: 2,
};

export function meetsTier(tier: Tier, minimum: Tier): boolean {
  return TIER_RANK[tier] >= TIER_RANK[minimum];
}

// Seeker's daily primary-reading cap. Resets daily (reuses the same
// rate_limit_bucket mechanism as the anonymous IP cap in app/api/divine,
// migrations/019) -- see SEEKER_READING_RATE_LIMIT_KEY_PREFIX in
// lib/tierEntitlement.ts for the per-user key shape.
// DECIDED 2026-10-13: 2 per day (was 3 in code).
export const SEEKER_DAILY_READINGS = 2;

// Kept's caps.
export const KEPT_MAX_THRESHOLD_LETTERS = 20; // matches thresholdLetterLedger.ts's existing MAX_LETTERS_PER_USER
// DECIDED 2026-11-09: Council Mode pairings are capped per day: Seeker 1, Kept 5,
// Council unlimited. (Replaces the Seeker one-time taste and Kept 5/week.)
export const SEEKER_COUNCIL_PAIRINGS_PER_DAY = 1;
export const KEPT_COUNCIL_PAIRINGS_PER_DAY = 5;
export const KEPT_MARKER_APPEARANCE_FLOOR = 3; // marker must appear this many times before it surfaces

// Council has no cap on Threshold Letters (spec: "Higher/no cap"). null
// means unbounded to callers that branch on it explicitly rather than
// treating a numeric cap as universal.
export const COUNCIL_MAX_THRESHOLD_LETTERS: number | null = null;

// Pricing -- cents, to avoid float arithmetic on money anywhere in this
// codebase. Council's annual price is explicitly undecided (spec "Open
// item to leave configurable, not hardcoded") -- default is the
// project-owner's stated candidate midpoint, but every deploy should set
// COUNCIL_ANNUAL_PRICE_CENTS explicitly once a figure is chosen rather than
// relying on this fallback.
// DECIDED 2026-12-12: the single paid plan (Kept) is $10/mo and $120/yr. The
// Stripe price ids in STRIPE_PRICE_KEPT_* are the runtime source of truth;
// these constants are display/reference only.
export const KEPT_MONTHLY_PRICE_CENTS = 1000;
export const KEPT_ANNUAL_PRICE_CENTS = 12000;
// Council is $20/mo and $120/yr (live Stripe prices created 2026-11-09).
export const COUNCIL_MONTHLY_PRICE_CENTS = 2000;
export const COUNCIL_ANNUAL_PRICE_CENTS = parseInt(
  process.env.COUNCIL_ANNUAL_PRICE_CENTS || '12000',
  10
);
