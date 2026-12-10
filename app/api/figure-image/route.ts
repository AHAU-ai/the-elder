/**
 * app/api/figure-image/route.ts
 *
 * Serves the portrait of the figure a finished Reading named
 * (lib/figureImage.ts; governance in docs/shareable-card-visual-system.md,
 * "Figure depiction, amended (2026-12-09)").
 *
 * Ordered gates, each fail-closed:
 *   1. FIGURE_IMAGE_ENABLED must be exactly 'true' (default off -- the
 *      route answers 404 as if it did not exist).
 *   2. The figure must be a card in the lineage's catalog -- nothing
 *      client-invented ever reaches the image model.
 *   3. FIGURE_IMAGE_STUB=true short-circuits to a local placeholder, for
 *      development/review with no Gemini key, no database and no session.
 *   4. Signed-in (session cookie) and entitled at kept tier or above --
 *      the same "never trust client-side tier state" boundary as
 *      lib/tierEntitlement.ts. Everyone else gets a quiet gated response,
 *      not an error.
 *   5. Per-figure cache (figure_image_cache, migrations/035): one
 *      generation per (lineage, figure) for the life of the table. Cache
 *      failures never fail the request -- a cache miss just generates.
 *   6. Generation failure resolves to ok:false, and the client renders
 *      nothing. The reading itself never depends on this route.
 */

import { NextRequest, NextResponse } from 'next/server';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { getSessionUserId } from '@/lib/auth';
import { getEffectiveTier } from '@/lib/tierLedger';
import { meetsTier } from '@/config/entitlements';
import type { LineageKey } from '@/lib/lineages';
import {
  findFigureCard,
  figureImageDataUrl,
  figureImageEnabled,
  figureImageStubEnabled,
  generateFigureImage,
  stubFigureImage,
  type GeneratedImage,
} from '@/lib/figureImage';

export const runtime = 'nodejs';
// Image generation takes 10-20s; stay well under the Hobby 60s hard cap
// (the divine route's maxDuration comment explains the same ceiling).
export const maxDuration = 45;

let _sql: NeonQueryFunction<false, false> | null = null;
function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  if (!_sql) _sql = neon(process.env.DATABASE_URL!);
  return _sql(strings, ...values);
}

async function readCache(lineageKey: string, figure: string): Promise<GeneratedImage | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await sql`
      SELECT image_base64, mime_type FROM figure_image_cache
      WHERE lineage_key = ${lineageKey} AND figure_name = ${figure} LIMIT 1
    `;
    const row = rows[0];
    return row ? { base64: row.image_base64, mimeType: row.mime_type } : null;
  } catch (err) {
    console.error('[figure-image] cache read failed, generating instead:', err);
    return null;
  }
}

async function writeCache(lineageKey: string, figure: string, image: GeneratedImage): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  try {
    await sql`
      INSERT INTO figure_image_cache (lineage_key, figure_name, mime_type, image_base64)
      VALUES (${lineageKey}, ${figure}, ${image.mimeType}, ${image.base64})
      ON CONFLICT (lineage_key, figure_name) DO NOTHING
    `;
  } catch (err) {
    // Best effort by design: the seeker already has their image; a lost
    // cache row only means the next reading regenerates.
    console.error('[figure-image] cache write failed:', err);
  }
}

export async function GET(req: NextRequest) {
  if (!figureImageEnabled()) {
    return NextResponse.json({ enabled: false }, { status: 404 });
  }

  const lineageKey = (req.nextUrl.searchParams.get('lineageKey') ?? 'default') as LineageKey;
  const figure = req.nextUrl.searchParams.get('figure');
  const card = findFigureCard(lineageKey, figure);
  if (!card) {
    return NextResponse.json({ ok: false, reason: 'unknown_figure' }, { status: 400 });
  }

  if (figureImageStubEnabled()) {
    return NextResponse.json({ ok: true, stub: true, image: figureImageDataUrl(stubFigureImage(card)) });
  }

  const userId = getSessionUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, gated: 'sign_in' }, { status: 401 });
  }
  const tier = await getEffectiveTier(userId);
  if (!meetsTier(tier, 'kept')) {
    return NextResponse.json({ ok: false, gated: 'tier' }, { status: 403 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ ok: false, reason: 'no_key' }, { status: 503 });
  }

  const cached = await readCache(lineageKey, card.name);
  if (cached) {
    return NextResponse.json({ ok: true, cached: true, image: figureImageDataUrl(cached) });
  }

  try {
    const image = await generateFigureImage(card, apiKey);
    await writeCache(lineageKey, card.name, image);
    return NextResponse.json({ ok: true, cached: false, image: figureImageDataUrl(image) });
  } catch (err) {
    console.error('[figure-image] generation failed:', err);
    return NextResponse.json({ ok: false, reason: 'generation_failed' }, { status: 502 });
  }
}
