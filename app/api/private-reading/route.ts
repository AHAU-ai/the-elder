import type { NextRequest } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { readingKey } from '@/lib/privateReadingCrypto';
import { privateReadingDB } from '@/lib/privateReadingStore';
import { privateJson, sameReadingOrigin } from '@/lib/privateReadingRequest';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV === 'preview') return privateJson({ error: 'unavailable' }, 404);
  const userId = getSessionUserId(req);
  if (!userId) return privateJson({ error: 'sign_in' }, 401);
  const key = readingKey();
  if (!key || !process.env.DATABASE_URL) return privateJson({ error: 'unavailable' }, 503);
  try { return privateJson({ text: await privateReadingDB().get(userId, key) }); }
  catch { return privateJson({ error: 'unavailable' }, 503); }
}

// The intake kill switch never prevents an owner from deleting their reading.
export async function DELETE(req: NextRequest) {
  if (!sameReadingOrigin(req)) return privateJson({ error: 'unavailable' }, 403);
  if (process.env.VERCEL_ENV === 'preview') return privateJson({ error: 'unavailable' }, 404);
  const userId = getSessionUserId(req);
  if (!userId) return privateJson({ error: 'sign_in' }, 401);
  if (!process.env.DATABASE_URL) return privateJson({ error: 'unavailable' }, 503);
  try { await privateReadingDB().remove(userId); return privateJson({ ok: true }); }
  catch { return privateJson({ error: 'unavailable' }, 503); }
}
