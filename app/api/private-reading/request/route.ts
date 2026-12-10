import { randomBytes, randomInt } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { digest, readingKey, readingMAC, readingSaveEnabled, readReceipt, validReadingText } from '@/lib/privateReadingCrypto';
import { privateReadingDB } from '@/lib/privateReadingStore';
import { canonicalReadingOrigin, privateJson, readingRequestBody, sameReadingOrigin } from '@/lib/privateReadingRequest';
import { checkRateLimitDB } from '@/lib/rateLimitLedger';
import { getClientIP } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const origin = canonicalReadingOrigin();
  if (!readingSaveEnabled() || !origin) return privateJson({ error: 'unavailable' }, 404);
  if (!sameReadingOrigin(req) || getSessionUserId(req)) return privateJson({ error: 'unavailable' }, 403);
  const body = await readingRequestBody(req);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!body || body.adult !== true || body.consent !== true || email.length > 200 ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || !validReadingText(body.text)) {
    return privateJson({ error: 'invalid' }, 400);
  }
  const key = readingKey()!;
  const text = body.text;
  const receipt = readReceipt(key, body.receipt, text);
  if (!receipt?.final || body.draft !== receipt.draft) return privateJson({ error: 'expired_reading' }, 400);
  try {
    // Fail closed. No raw recipient address stored in rate buckets. Quota caps
    // sit below provider quota; configure against shared headroom before launch.
    const ip = readingMAC(key, 'rate-ip', getClientIP(req.headers));
    const emailKey = readingMAC(key, 'rate-email', email);
    if (!(await checkRateLimitDB(`private-reading-request:${ip}`, 4)).allowed ||
        !(await checkRateLimitDB(`private-reading-email:${emailKey}`, 2)).allowed ||
        !(await checkRateLimitDB('private-reading-global', 25)).allowed) {
      return privateJson({ error: 'try_later' }, 429);
    }
    const token = randomBytes(32).toString('hex');
    const hash = digest(token);
    const code = String(randomInt(0, 1e8)).padStart(8, '0');
    const db = privateReadingDB();
    if (!await db.queue(receipt.id, hash, readingMAC(key, 'code', `${hash}:${code}`), email, text, key)) {
      return privateJson({ error: 'already_requested' }, 409);
    }
    // URL fragment stays out of the request URL and referrer. Disable provider
    // tracking on EMAIL_FROM’s Resend domain before enabling.
    const link = `${origin}/saved-reading/claim#${token}`;
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM, to: email, subject: 'Keep your reading',
        text: `A request was made to keep a reading. This link works for 24 hours: ${link}\n\nConfirmation requires the code from the original screen. If you didn't request this, you can ignore the message.`,
      }),
      signal: AbortSignal.timeout(8000),
    }).then(res => res.ok, () => false);
    if (!sent) {
      await db.discard(receipt.id, hash);
      return privateJson({ error: 'delivery_failed' }, 503);
    }
    return privateJson({ ok: true, code });
  } catch {
    return privateJson({ error: 'unavailable' }, 503);
  }
}
