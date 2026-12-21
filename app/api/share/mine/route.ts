import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { getUserShares, SHARE_ID_PATTERN } from '@/lib/shareLedger';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };
const databaseTime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?[+-]\d{2}(?::\d{2})?$/;

export async function GET(req: NextRequest) {
  const userId = getSessionUserId(req);
  if (!userId || !process.env.DATABASE_URL) return NextResponse.json({ shares: [], older: null }, { headers });
  const time = req.nextUrl.searchParams.get('beforeTime');
  const id = req.nextUrl.searchParams.get('beforeId');
  const before = time && id && databaseTime.test(time) && SHARE_ID_PATTERN.test(id) ? { time, id } : undefined;
  if ((time || id) && !before) return NextResponse.json({ shares: [], older: null }, { status: 400, headers });

  try {
    return NextResponse.json(await getUserShares(userId, before), { headers });
  } catch {
    return NextResponse.json({ shares: [], older: null }, { status: 503, headers });
  }
}
