-- Per-figure portrait cache for live Reading figure images.
--
-- app/api/figure-image generates a portrait of the archetype a finished
-- Reading names (lib/figureImage.ts; governance in
-- docs/shareable-card-visual-system.md, "Figure depiction, amended
-- (2026-12-09)"). Generation costs real money per call and takes 10-20s,
-- and a figure is one of ~60 catalog cards -- so portraits are generated
-- once per (lineage, figure) and reused for every later reading that lands
-- on the same figure, never generated per reading.
--
-- The route treats this table as best effort: a read failure generates,
-- a write failure just means the next reading regenerates. Nothing here
-- blocks a reading.
CREATE TABLE IF NOT EXISTS figure_image_cache (
  lineage_key TEXT NOT NULL,
  figure_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/png',
  image_base64 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (lineage_key, figure_name)
);
