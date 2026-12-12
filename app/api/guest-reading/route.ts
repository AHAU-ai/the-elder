import { NextRequest } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { guestPassId, guestPassStatus, guestPreviewEnabled, guestReply, issueGuestPass } from '@/lib/guestPreview';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  if (!guestPreviewEnabled() || getSessionUserId(req)) return NextResponse.json({ active: false }, { headers });
  try {
    if (!process.env.DATABASE_URL || !process.env.ANTHROPIC_API_KEY) return guestReply('unavailable', 503);
    const key = guestPassId(req);
    if (key) return guestReply(await guestPassStatus(key));
    // First-party cookie setup does not allocate DB rows or call a model.
    const res = guestReply('available');
    issueGuestPass(res);
    return res;
  } catch {
    return guestReply('unavailable', 503);
  }
}
