-- Your World: full reading text stays in visit_record; journal release
-- cascades to the World card, image and any motif anchored to that card.
BEGIN;
CREATE TABLE IF NOT EXISTS your_world_setting (
  user_id bigint PRIMARY KEY REFERENCES elder_user(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  images boolean NOT NULL DEFAULT false CHECK (NOT images OR enabled),
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE IF NOT EXISTS your_world_card (
  visit_id uuid PRIMARY KEY REFERENCES visit_record(id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES elder_user(id) ON DELETE CASCADE,
  revision uuid NOT NULL,
  symbol_id uuid,
  motif text CHECK (motif IN ('lantern', 'river', 'stone', 'door', 'seed', 'path')),
  scene smallint NOT NULL DEFAULT 0 CHECK (scene BETWEEN 0 AND 2),
  reflection text CHECK (char_length(reflection) <= 600),
  image_state text NOT NULL CHECK (image_state IN ('none', 'pending', 'attempted', 'ready', 'unavailable')),
  claimed_at timestamptz,
  image_bytes bytea CHECK (octet_length(image_bytes) BETWEEN 1 AND 2500000),
  image_mime text CHECK (image_mime IN ('image/png', 'image/jpeg')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((image_state = 'ready') = (image_bytes IS NOT NULL AND image_mime IS NOT NULL)),
  CHECK ((image_bytes IS NULL) = (image_mime IS NULL))
);
CREATE INDEX IF NOT EXISTS your_world_cards_owner ON your_world_card (user_id, created_at DESC, visit_id);
CREATE INDEX IF NOT EXISTS your_world_cards_queue ON your_world_card (created_at, visit_id) WHERE image_state = 'pending';

-- One current motif per lineage. Other retained cards do not disappear
-- when its anchor is removed; only future recall stops.
CREATE TABLE IF NOT EXISTS your_world_symbol (
  user_id bigint NOT NULL REFERENCES elder_user(id) ON DELETE CASCADE,
  lineage_key text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  source_visit_id uuid NOT NULL REFERENCES your_world_card(visit_id) ON DELETE CASCADE,
  motif text NOT NULL CHECK (motif IN ('lantern', 'river', 'stone', 'door', 'seed', 'path')),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 48),
  PRIMARY KEY (user_id, lineage_key)
);

-- A reserved slot still counts after timeouts, errors, or worker death.
CREATE TABLE IF NOT EXISTS your_world_image_budget (
  day date PRIMARY KEY,
  attempts integer NOT NULL CHECK (attempts > 0)
);

-- No tester or manual-tier override. No live Stripe request on these paths.
CREATE OR REPLACE FUNCTION your_world_paid(member_id bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM elder_user u JOIN elder_billing b ON b.user_id = u.id
    WHERE u.id = member_id AND u.tier IN ('kept', 'council')
      AND u.tier_expires_at > now() AND b.plan_tier = u.tier
      AND b.stripe_subscription_id IS NOT NULL
      AND b.stripe_status IN ('active', 'trialing') AND b.current_period_end > now()
  );
$$;
COMMIT;
