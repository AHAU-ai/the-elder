# Stripe membership launch checklist

Checkout stays off until the owner approves launch after the checks below. Do not reuse legacy $8/month or $50/year price IDs. The old environment-swap helper no longer writes settings or enables checkout.

| Vercel variable | What to verify in Stripe | Preview | Production |
| --- | --- | --- | --- |
| `STRIPE_PRICE_KEPT_MONTHLY` | Seeker, active recurring USD $10.00 every month | Verified sandbox price ID | Verified live price ID (not yet recorded) |
| `STRIPE_PRICE_KEPT_ANNUAL` | Adept, active recurring USD $120.00 every year | Verified sandbox price ID | Verified live price ID (not yet recorded) |
| `STRIPE_SECRET_KEY` | Correct Stripe account and mode | Sandbox only | Live only |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for that environment's endpoint | Preview endpoint only | Production endpoint only |
| `STRIPE_CHECKOUT_ENABLED` | New purchase gate | Approved isolated sandbox only | Off until explicitly approved |
| `COUNCIL_PURCHASABLE` | Council is not a launch offer | Off | Off |

1. In the correct Stripe account and mode, confirm both active price objects, including currency, amount and billing interval. Supply only the two live price IDs for the configuration review; never share API keys or signing secrets in chat. Sandbox IDs do not work in live mode.
2. Verify the deployed database binding before applying schema. Confirm migration 031 and any relevant release migrations, including 036 for checkout reservations. Keep Preview isolated from production data. Verify account sign-in and the return path.
3. Verify signed webhook delivery and reconciliation in the isolated environment. Exercise purchase, renewal, decline, repeat checkout, cancellation, and managing an existing subscription with purchases paused. Do not run a live payment without explicit approval for it.
4. Confirm live Stripe activation, the intended portal's cancellation settings, the live webhook, reconcile cron configuration, and the exact production-scoped price mapping. Keep buying disabled. Review and approve the privacy notice, terms, support contact, cancellation timing, tax, and refunds before turning checkout on.
5. Release only through the protected PR process. Verify the approved deployment with sales paused. Any later switch-on is a separate change. If purchase access is paused again, existing members must retain the manage/cancel entry point; don't remove its billing configuration as part of the pause.
