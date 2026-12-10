/**
 * figureImage.ts
 *
 * Live portraits of the mythic figure a Reading lands on, generated at
 * request time by Gemini image generation (the "Nano Banana" model the
 * marker-landscape script already uses) and cached per figure.
 *
 * Governance: figure depiction was prohibited repo-wide until the project
 * owner amended the visual policy on 2026-12-09 for ALL lineages -- see
 * docs/shareable-card-visual-system.md, "Figure depiction, amended
 * (2026-12-09)". That amendment is why this module may exist at all; the
 * feature still ships dark behind FIGURE_IMAGE_ENABLED (default off) until
 * the owner reviews sample portraits per lineage.
 *
 * Design constraints (parent spec, same session):
 *   - Flag off by default: FIGURE_IMAGE_ENABLED must be exactly 'true'.
 *   - Paid-tier only: the route, not this module, gates on tier >= kept.
 *   - Per-figure cache: one generation per (lineage, figure), stored in
 *     figure_image_cache (migrations/035), never per reading.
 *   - Async after the reading: the client fetches only after the reveal
 *     completes; a slow or failed generation never touches the reading.
 *   - Fallback on failure: any error here resolves to "no image", never
 *     a broken reading screen.
 *   - No key needed to build: FIGURE_IMAGE_STUB=true returns a local
 *     placeholder portrait so the flow is demoable with no Gemini billing.
 *
 * The prompt is built from the archetype card's own fields (name, role,
 * existential field) -- never from free client text, and never naming a
 * tradition-bearer. The palette inherits the marker-landscape style so the
 * portrait sits in the same visual field as the shareable card.
 */

import { LINEAGE_ARCHETYPES, type ArchetypeCard } from './archetypes';
import type { LineageKey } from './lineages';

export const FIGURE_IMAGE_FLAG = 'FIGURE_IMAGE_ENABLED';
export const FIGURE_IMAGE_STUB_FLAG = 'FIGURE_IMAGE_STUB';

const GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';

/** The flag must be exactly 'true' -- same posture as MYTH_FIRST_ENABLED. */
export function figureImageEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env[FIGURE_IMAGE_FLAG] === 'true';
}

/**
 * Local-preview stub: returns a generated-on-the-fly placeholder portrait
 * with no Gemini call, no tier gate and no database. For development and
 * review only -- never set in production.
 */
export function figureImageStubEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env[FIGURE_IMAGE_STUB_FLAG] === 'true';
}

/**
 * The figure must be a real card in the lineage's own catalog. This is what
 * stands between the image model and arbitrary client-supplied text: the
 * prompt below is assembled from curated card fields only.
 */
export function findFigureCard(lineageKey: LineageKey, figure: unknown): ArchetypeCard | null {
  if (typeof figure !== 'string' || figure.length === 0 || figure.length > 120) return null;
  const catalog = LINEAGE_ARCHETYPES[lineageKey] ?? LINEAGE_ARCHETYPES.default;
  return catalog.archetypes.find((a) => a.name === figure) ?? null;
}

/**
 * Same obsidian / ember-gold field as the marker landscapes
 * (scripts/generate-marker-landscapes.mjs), so the portrait and the card
 * belong to one visual system.
 */
const PORTRAIT_STYLE = `Painterly, moody digital matte painting. Palette: near-black
obsidian, warm gold and ember light, deep bronze shadow -- no other hues.
Cinematic, single dramatic light source, soft atmospheric haze, fine film
grain. Portrait orientation. No text, no logos, no watermark, no border.`;

/**
 * Build the generation prompt from the card's curated fields. The figure is
 * rendered as a symbolic presence, not a portrait of any real person, and
 * no deity, culture or tradition-bearer is named to the model: the
 * archetype carries the meaning, the palette carries the mood.
 */
export function figureImagePrompt(card: ArchetypeCard): string {
  return `${PORTRAIT_STYLE}

A single mythic figure: ${card.name} -- ${card.role}.
Their realm: ${card.existentialField}.
Show one solitary figure emerging from darkness into warm ember light,
mythic and symbolic rather than realistic, face partly lit, still and
dignified, seen from a respectful distance. No ritual objects, no text,
no symbols of any real-world religion.`;
}

export interface GeneratedImage {
  base64: string;
  mimeType: string;
}

/**
 * One image-model call, mirroring scripts/generate-marker-landscapes.mjs.
 * Throws on any failure; the route turns that into "no image".
 */
export async function generateFigureImage(
  card: ArchetypeCard,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GeneratedImage> {
  const res = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_IMAGE_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: figureImagePrompt(card) }] }] }),
    },
  );
  if (!res.ok) {
    throw new Error(`figure image: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find(
    (p: { inlineData?: { data?: string; mimeType?: string } }) => p.inlineData,
  );
  if (!part?.inlineData?.data) {
    throw new Error(`figure image: no image returned -- ${JSON.stringify(data).slice(0, 400)}`);
  }
  return { base64: part.inlineData.data, mimeType: part.inlineData.mimeType ?? 'image/png' };
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * The local-preview placeholder: an ember-lit silhouette card with the
 * figure's name, unmistakably a stand-in (it says so on its face) so a
 * stub screenshot can never be mistaken for a real portrait.
 */
export function stubFigureImage(card: ArchetypeCard): GeneratedImage {
  const name = escapeXml(card.name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1152" viewBox="0 0 768 1152">
  <defs>
    <radialGradient id="ember" cx="50%" cy="42%" r="65%">
      <stop offset="0%" stop-color="#d4a843" stop-opacity="0.85"/>
      <stop offset="35%" stop-color="#8a5a28" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#0a0806" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="768" height="1152" fill="#0a0806"/>
  <ellipse cx="384" cy="480" rx="330" ry="430" fill="url(#ember)"/>
  <path d="M384 300 a130 130 0 1 1 -0.01 0 Z" fill="#0a0806" opacity="0.55"/>
  <path d="M384 430 c-120 0 -190 90 -200 260 l-14 220 c90 40 338 40 428 0 l-14 -220 c-10 -170 -80 -260 -200 -260 Z" fill="#0a0806" opacity="0.6"/>
  <text x="384" y="505" text-anchor="middle" font-family="Georgia, serif" font-size="72" fill="#e8b45c">&#10529;</text>
  <text x="384" y="1005" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="34" fill="#c4b89a">${name}</text>
  <text x="384" y="1055" text-anchor="middle" font-family="Arial, sans-serif" letter-spacing="6" font-size="16" fill="#8a6428">PORTRAIT PREVIEW -- STUB</text>
</svg>`;
  return { base64: Buffer.from(svg, 'utf8').toString('base64'), mimeType: 'image/svg+xml' };
}

export function figureImageDataUrl(image: GeneratedImage): string {
  return `data:${image.mimeType};base64,${image.base64}`;
}
