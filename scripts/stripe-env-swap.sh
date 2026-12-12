#!/usr/bin/env bash
# This helper no longer writes billing settings. Legacy price IDs were for
# different offers and must never be reused for Seeker or Adept.
set -euo pipefail
cat <<'NOTE'
This helper does not change Stripe or Vercel settings.
See docs/stripe-go-live.md for the verified-price checklist.
Do not enable checkout until the exact price, portal, and release checks pass.
NOTE
exit 1
