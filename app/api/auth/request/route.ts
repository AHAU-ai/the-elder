import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { randomBytes } from 'crypto';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { magicLinkSenderConfigured, sendMagicLink } from '@/lib/email';

export const runtime = 'nodejs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_TTL_MS = 15 * 60 * 1000;

const NO_STORE = { 'Cache-Control': 'no-store' };

// Neither path checks if an account exists. Confirm provider acceptance,
// not inbox delivery. Report service failures without vendor internals.
function unavailable() {
  return NextResponse.json({ ok: false, error: 'Sign-in email is temporarily unavailable.' }, {
    status: 503, headers: NO_STORE,
  });
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown; next?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON in request body.' }, { status: 400 });
  }

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_RE.test(email) || email.length > 200) {
    return NextResponse.json({ error: 'That does not look like an email address.' }, { status: 400 });
  }

  // Check infrastructure before consuming quota or creating a login token.
  if (!process.env.DATABASE_URL || !process.env.ELDER_SESSION_SECRET || !magicLinkSenderConfigured()) {
    console.error('[auth/request] Sign-in prerequisites are not configured.');
    return unavailable();
  }

  const ip = getClientIP(req.headers);
  const rl = await checkRateLimit(`auth:${ip}`, 5);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many sign-in requests. Try again later.' }, {
      status: 429, headers: { ...NO_STORE, 'Retry-After': String(Math.max(1, Math.ceil(rl.resetIn / 1000))) },
    });
  }

  try {
    const sql = neon(process.env.DATABASE_URL);
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

    await sql`
      INSERT INTO elder_login_token (token, email, expires_at)
      VALUES (${token}, ${email}, ${expiresAt})
    `;

    const origin = req.nextUrl.origin;
    const link = `${origin}/api/auth/verify?token=${token}${body?.next === 'membership' ? '&next=membership' : ''}`;
    if (!await sendMagicLink(email, link)) return unavailable();
    return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE });
  } catch {
    console.error('[auth/request] Could not create or send login token.');
    return unavailable();
  }
}
