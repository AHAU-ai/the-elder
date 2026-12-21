# Environment Variables

Copy .env.example to .env.local and fill in values.

| Variable | Required | Description |
|---|---|---|
| ANTHROPIC_API_KEY | Yes | Anthropic API key. Set in Vercel and GitHub Actions secrets. |
| DATABASE_URL | If logging or saved myths | Altar record persistence, plus saved-myth accounts (§ below). Omit to disable both. |
| ELDER_LOG_WEBHOOK | Optional | Webhook for anomaly alerts. |
| ALERT_WEBHOOK_URL | Optional | Slack-compatible incoming webhook (JSON `{text}`) pinged when the model is unreachable (billing/auth/outage). One ping per failure kind per 15 min per server instance; Sentry (`SENTRY_DSN`) is the durable alert, this is the push. See `lib/upstreamAlert.ts`. |
| LLM_PROVIDER | Optional | Defaults to anthropic. |
| MAX_TOKENS | Optional | Generation output cap for `/api/divine`. Defaults to 1200 (in `app/api/divine/route.ts`, not the model config). A reading that hits it is cut off mid-sentence and logged as `generation_truncated`. Raising it needs `GENERATION_TIMEOUT_MS` (36s) and `maxDuration` (95s) reviewed together: at current speeds ~1200 tokens already takes 29-34s for the longest voices. |
| RATE_LIMIT_PER_DAY | Optional | Daily divination limit. |
| RESEND_API_KEY | If saved myths | Sends magic-link sign-in emails via Resend. |
| EMAIL_FROM | If saved myths | Verified sender address for magic-link emails. |
| ELDER_SESSION_SECRET | If saved myths | HMAC secret signing the session cookie. |
| FIGURE_CONTINUITY_ENABLED | No (default off) | Figure Continuity (docs/figure-continuity-spec.md): lets a returning seeker continue as their confirmed figure and pair people in their life with that myth's characters. **Governance action, not an engineering one**: do not set without the pre-flip checklist in docs/figure-continuity-build-plan.md. All three of this, `MARKER_CONFIRMATION_READY` and `FIGURE_CONTINUITY_RELEASE_VERIFIED` must be exactly `true`. |
| FIGURE_CONTINUITY_RELEASE_VERIFIED | No (default off) | Third Figure Continuity gate: set only after the pairing release and removal paths (spec G12) are verified end to end on a deployment. |
| MYTH_FIRST_ENABLED | No (default off) | Myth-first Readings (docs/myth-first-spec.md): a new seeker's first Reading is told as the myth, then the figure, then their own story; returning seekers keep the story-first Reading. **Governance action, not an engineering one**: do not set without the pre-flip checklist in the spec (MF-8), and set it for a single test account first. Must be exactly `true`. |
| MYTH_FIRST_ALL_SEEKERS | No (default off) | Stage 2 of the myth-first rollout (decision D10, testers first). With `MYTH_FIRST_ENABLED` on, only tester accounts get myth-first until this is also `true`. **Governance action**, set after the stage 1 review in MF-8. Must be exactly `true`. |
| ELDER_LETTER_STOP_SECRET | Recommended | HMAC secret for the one-click stop link in letter emails. Falls back to `ELDER_SESSION_SECRET`. Those links are opened months later (400-day TTL): rotating this secret invalidates every stop link already sent, so set it once and do not rotate casually. |
| STRIPE_SECRET_KEY | For billing | Stripe API key (a restricted key is better). Test and live modes use different keys. See docs/stripe-billing-model.md. |
| STRIPE_WEBHOOK_SECRET | For billing | Signing secret (`whsec_...`) of the Stripe webhook endpoint pointing at `/api/webhooks/stripe`. Test and live endpoints have different secrets. Without it the webhook returns 503 so Stripe retries. |
| STRIPE_PRICE_KEPT_MONTHLY / STRIPE_PRICE_KEPT_ANNUAL / STRIPE_PRICE_COUNCIL_MONTHLY / STRIPE_PRICE_COUNCIL_ANNUAL | For billing | Stripe price ids for the four plans. Ids differ between test and live mode. A subscription on any other price changes nothing and logs `[stripe/unknown-price]`. |
| STRIPE_CHECKOUT_ENABLED | No (default off) | Must be exactly `true` for `/api/stripe/checkout` to start a checkout. Leave off until the pre-charge fixes in docs/stripe-billing-model.md (build order step 1) have shipped. |
| COUNCIL_PURCHASABLE | No (default off) | Must be exactly `true` for checkout to sell Council; Council has no feature behind it yet. |
| BILLING_SLACK_DAYS | Optional | Days added after the paid period end before access freezes (default 3, range 0-14). Covers webhook delay; not an advertised grace period. |
| STRIPE_PORTAL_CONFIGURATION | Optional | Stripe Customer Portal configuration id (`bpc_...`). Unset uses the account's default configuration. |
| THRESHOLD_RATE_LIMIT_PER_DAY | Optional | Daily per-IP ceiling for the pre-sign-in threshold route (default 60, in `app/api/threshold/route.ts`). |
| LOG_RATE_LIMIT_PER_DAY | Optional | Daily per-IP ceiling for the telemetry/anomaly log route (default 500, in `app/api/log/route.ts`). |
| NEXT_PUBLIC_ELDER_PRESENCE | Optional | Set to `0` to disable the ambient Elder-presence layer (`app/components/ElderPresence.tsx`); on when unset. |
| ELDER_TRAJECTORY_ENABLED | No (default off) | Feature gate for the Elder Trajectory for returning seekers (`config/returning-features.ts`). The trajectory activates only when this, `MARKER_CONFIRMATION_READY` and `CEILING_RATIFIED` are all exactly `true`. |
| CEILING_RATIFIED | No (default off) | Appendix B governance gate for the Elder Trajectory (`config/returning-features.ts`). |
| ELDER_CARRY_ENABLED | No (default off) | Feature gate for the carry register; requires every trajectory gate plus this flag, all exactly `true` (`config/returning-features.ts`). |

## Saved-myth accounts

Optional, offered only after a reading (`SaveMythPrompt`) — the app stays anonymous and frictionless without it. Requires `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, and `ELDER_SESSION_SECRET` all set; if any are missing, sign-in and myth persistence silently no-op rather than erroring (see `lib/auth.ts`, `lib/mythLedger.ts`). Run `DATABASE_URL=<url> node scripts/migrate-phase2-myth-accounts.mjs` once to create the tables.

### Reading invitation and public policies

`ELDER_SESSION_SECRET` also signs the 18+ self-attestation in the first-reading invitation. The reading routes fail closed without the configured secret, apart from the existing local acute-crisis response and independent crisis-help page. The cookie has a separate purpose from account sessions, is scoped to this host, expires within 24 hours, and carries no date of birth or account ID. Confirm the secret and normal cookie origin on both the intended public host and the isolated preview before release. Never substitute a sample value in production.

Set `ELDER_POLICY_EFFECTIVE_DATE` to the actual date the approved Privacy and Terms pages go live (`YYYY-MM-DD`). Do not guess the publication date or enable checkout as part of this release.

Before publishing this copy, confirm the sharing safeguards on the release build: downloading and native image sharing do not create a server link; only the separate explicit link action does; the Journal can remove links (including older ones); a different signed-in account cannot remove them; and re-opening the removed URL cannot recover the card or its reactions. The existing share-response FK in migration 005 must be present with its cascade. This branch adds no migration.
