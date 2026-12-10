import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { privateReadingDB } from '@/lib/privateReadingStore';
import { privateJson } from '@/lib/privateReadingRequest';

export const runtime = 'nodejs';
const hash = (str: string) => createHash('sha256').update(str).digest();
export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV === 'preview') return privateJson({ error: 'unavailable' }, 404);
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(hash(req.headers.get('authorization') ?? ''), hash(`Bearer ${secret}`))) {
    return privateJson({ error: 'unauthorized' }, 401);
  }
  if (!process.env.DATABASE_URL) return privateJson({ error: 'unavailable' }, 503);
  // Runs irrespective of the intake flag, including during rollback.
  try { return privateJson({ ok: true, removed: await privateReadingDB().purge() }); }
  catch { return privateJson({ error: 'unavailable' }, 503); }
}
