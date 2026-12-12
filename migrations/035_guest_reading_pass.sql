-- Holds only server-generated HMAC keys and lease state. No IP, email, or text.
-- Expired, unfinished reservations can be retried; committed passes are
-- kept at least for the cookie lifetime. Define retirement before rollout.
CREATE TABLE IF NOT EXISTS guest_reading_pass (
  pass_key TEXT PRIMARY KEY,
  lease TEXT NOT NULL,
  reserved_until TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false
);
