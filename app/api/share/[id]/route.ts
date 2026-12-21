import { NextRequest, NextResponse } from 'next/server';
import { getShareCard, getShareResponseCounts, incrementShareOpenCount, removeOwnedShare, SHARE_ID_PATTERN } from '@/lib/shareLedger';
import { getSessionUserId } from '@/lib/auth';
import { isSameOriginMutation } from '@/lib/requestOrigin';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ card: null }, { status: 404, headers });
  }

  try {
    const { id } = await params;
    if (!SHARE_ID_PATTERN.test(id)) return NextResponse.json({ card: null }, { status: 404, headers });
    const card = await getShareCard(id);
    if (!card) return NextResponse.json({ card: null }, { status: 404, headers });

    // Fire-and-forget, same posture as the rest of this fail-closed ledger:
    // a reach-tracking miss must never delay or break loading the card
    // itself, so this isn't awaited before the response is built.
    incrementShareOpenCount(card.id).catch(() => {});

    const responseCounts = await getShareResponseCounts(card.id);
    return NextResponse.json({
      card: {
        line: card.line,
        marker: card.marker,
        voiceKey: card.voiceKey,
        dedicatedTo: card.dedicatedTo,
        responseCounts,
        // provenanceMetadata()'s shape (src/resilience/provenance.ts) or
        // null for cards kept before migrations/017 or without a stamp
        // available. Exposed on the data layer for this shared artifact;
        // /share/[id]'s page doesn't currently render it -- whether/how to
        // surface it visibly is a separate UI decision from making it
        // actually traceable.
        provenance: card.provenance,
      },
    }, { headers });
  } catch (err) {
    console.error('[share/id] Failed to load share card:', err);
    return NextResponse.json({ card: null }, { status: 500, headers });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(req)) return NextResponse.json({ ok: false }, { status: 403, headers });
  const userId = getSessionUserId(req);
  if (!userId) return NextResponse.json({ ok: false }, { status: 401, headers });
  if (!process.env.DATABASE_URL) return NextResponse.json({ ok: false }, { status: 503, headers });
  const { id } = await params;
  if (!SHARE_ID_PATTERN.test(id)) return NextResponse.json({ ok: false }, { status: 404, headers });
  try {
    if (!await removeOwnedShare(userId, id)) return NextResponse.json({ ok: false }, { status: 404, headers });
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
