import { isSameOriginMutation } from '@/lib/requestOrigin';
import { NextResponse, type NextRequest } from 'next/server';
import { adultAccessExpiry, recordAdultAccess } from '@/lib/adultAccess';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };

export function GET(req: NextRequest) {
  return NextResponse.json({ expiresAt: adultAccessExpiry(req) }, { headers });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginMutation(req)) {
    return NextResponse.json({ error: 'This request must come from The Elder.' }, { status: 403, headers });
  }
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return NextResponse.json({ error: 'Invalid age confirmation.' }, { status: 415, headers });
  }
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !('adult' in body) || typeof body.adult !== 'boolean') {
    return NextResponse.json({ error: 'Invalid age confirmation.' }, { status: 400, headers });
  }
  return recordAdultAccess(body.adult);
}
