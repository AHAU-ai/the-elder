import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';

// A separate purpose and cookie from account sessions. It records a browser's
// self-attestation, not a verified age, date of birth, account or identifier.
const lifetimeMs = 24 * 60 * 60 * 1000;
const purpose = 'elder:reading-adult-attestation:v1:';
const production = process.env.NODE_ENV === 'production';
export const ADULT_ACCESS_COOKIE = production ? '__Host-elder_adult' : 'elder_adult';
const options = { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' };
const headers = { 'Cache-Control': 'no-store' };

function signature(key: string, expires: string) {
  return createHmac('sha256', key).update(purpose + expires).digest();
}

export function adultAccessExpiry(req: NextRequest): number | null {
  const key = process.env.ELDER_SESSION_SECRET;
  const value = req.cookies.get(ADULT_ACCESS_COOKIE)?.value;
  if (!key || !value) return null;
  const parts = /^(\d{13})\.([a-f0-9]{64})$/.exec(value);
  if (!parts) return null;
  const [, expiry, mac] = parts;
  const expiresAt = Number(expiry);
  const now = Date.now();
  if (expiresAt <= now || expiresAt > now + lifetimeMs) return null;
  return timingSafeEqual(Buffer.from(mac, 'hex'), signature(key, expiry)) ? expiresAt : null;
}

export function recordAdultAccess(adult: boolean) {
  if (!adult) {
    const res = NextResponse.json({ expiresAt: null }, { headers });
    res.cookies.set(ADULT_ACCESS_COOKIE, '', { ...options, maxAge: 0 });
    return res;
  }
  const key = process.env.ELDER_SESSION_SECRET;
  if (!key) return NextResponse.json({ expiresAt: null }, { status: 503, headers });
  const expiresAt = Date.now() + lifetimeMs;
  const res = NextResponse.json({ expiresAt }, { headers });
  res.cookies.set(ADULT_ACCESS_COOKIE, `${expiresAt}.${signature(key, String(expiresAt)).toString('hex')}`, {
    ...options, maxAge: lifetimeMs / 1000,
  });
  return res;
}

export function adultAccessRequired() {
  return NextResponse.json({ code: 'age_confirmation_required',
    error: 'Confirm that you are 18 or older before requesting a reading.',
    ageCheckPath: '/', crisisHelpPath: '/crisis-help.html',
  }, { status: 403, headers });
}
