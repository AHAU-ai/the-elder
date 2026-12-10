-- Explicit Seeker opt-in only. Does not modify visit records, journal or billing.
BEGIN;
CREATE TABLE IF NOT EXISTS elder_pending_reading (
  reading_id text PRIMARY KEY CHECK (reading_id ~ '^[a-f0-9]{32}$'),
  claim_hash text NOT NULL UNIQUE,
  code_hash text NOT NULL,
  sealed_email text NOT NULL,
  sealed_reading text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX IF NOT EXISTS elder_pending_reading_expiry_idx ON elder_pending_reading (expires_at);

CREATE TABLE IF NOT EXISTS elder_private_reading (
  user_id bigint PRIMARY KEY REFERENCES elder_user(id) ON DELETE CASCADE,
  reading_id text NOT NULL UNIQUE CHECK (reading_id ~ '^[a-f0-9]{32}$'),
  sealed_reading text NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
