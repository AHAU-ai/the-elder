-- Keep one open Checkout creation lane per already-linked customer/account.
ALTER TABLE elder_billing
  ADD COLUMN IF NOT EXISTS checkout_key TEXT,
  ADD COLUMN IF NOT EXISTS checkout_price TEXT,
  ADD COLUMN IF NOT EXISTS checkout_deadline TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS checkout_url TEXT;
