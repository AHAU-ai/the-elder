import type { NextRequest } from 'next/server';
import { getSessionUserId, setSessionCookie } from '@/lib/auth';
import { digest, openReading, readingKey, readingMAC, readingSaveEnabled } from '@/lib/privateReadingCrypto';
import { privateReadingDB } from '@/lib/privateReadingStore';
import { privateJson, readingRequestBody, sameReadingOrigin } from '@/lib/privateReadingRequest';
import { checkRateLimitDB } from '@/lib/rateLimitLedger';
import { getClientIP } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!readingSaveEnabled()) return privateJson({ error: 'unavailable' }, 404);
  if (!sameReadingOrigin(req)) return privateJson({ error: 'unavailable' }, 403);
  const body = await readingRequestBody(req);
  if (typeof body?.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token) ||
      typeof body.code !== 'string' || !/^\d{8}$/.test(body.code)) return privateJson({ error: 'invalid' }, 400);
  const hash = digest(body.token);
  const key = readingKey()!;
  try {
    const ip = readingMAC(key, 'rate-ip', getClientIP(req.headers));
    if (!(await checkRateLimitDB(`private-reading-claim-ip:${ip}`, 25)).allowed ||
        !(await checkRateLimitDB(`private-reading-claim:${hash}`, 8)).allowed) return privateJson({ error: 'try_later' }, 429);
    const db = privateReadingDB();
    const code = readingMAC(key, 'code', `${hash}:${body.code}`);
    const pending = await db.pending(hash, code);
    if (!pending) return privateJson({ error: 'invalid' }, 400);
    const result = await db.claim(pending.id, hash, code, openReading(key, `email:${pending.id}`, pending.email),
      openReading(key, `pending:${pending.id}`, pending.reading), key, getSessionUserId(req));
    if (!result) return privateJson({ error: 'account_or_expiry' }, 409);
    const response = privateJson({ ok: true, saved: result.saved });
    setSessionCookie(response, result.userId);
    return response;
  } catch {
    return privateJson({ error: 'unavailable' }, 503);
  }
}
