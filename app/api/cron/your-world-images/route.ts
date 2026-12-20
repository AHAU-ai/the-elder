import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { imageWorkerConfig } from '@/lib/yourWorld/config';
import { worldStore } from '@/lib/yourWorld/store';
import { generateWorldImage } from '@/lib/yourWorld/worker';

export const runtime = 'nodejs';
export const maxDuration = 60;
const headers = { 'Cache-Control': 'private, no-store' };

// Not in vercel.json. No scheduler or provider requests until separately enabled.
export async function POST(req: NextRequest) {
  const config = imageWorkerConfig();
  if (!config) return new NextResponse(null, { status: 404, headers });
  const actual = Buffer.from(req.headers.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${config.secret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return new NextResponse(null, { status: 401, headers });
  }
  try {
    const store = worldStore();
    const job = await store.claim(config.limit);
    if (!job) return NextResponse.json({ claimed: 0 }, { headers });
    const image = await generateWorldImage(job, config).catch(() => null);
    await store.finish(job.visitId, image);
    return NextResponse.json({ claimed: 1 }, { headers });
  } catch {
    // No raw error, URL, content, or provider response in logs.
    return NextResponse.json({ error: 'worker_unavailable' }, { status: 503, headers });
  }
}
