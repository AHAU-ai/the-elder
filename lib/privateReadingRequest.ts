import { NextResponse, type NextRequest } from 'next/server';
import { MAX_READING_BYTES } from './privateReadingCrypto';

export const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
};
export const privateJson = (data: object, status = 200) => NextResponse.json(data, { status, headers: PRIVATE_HEADERS });

export function canonicalReadingOrigin(): string | null {
  try {
    const url = new URL(process.env.ELDER_PRIVATE_READING_ORIGIN ?? '');
    return url.protocol === 'https:' && url.origin === url.href.slice(0, -1) ? url.origin : null;
  } catch { return null; }
}

export const sameReadingOrigin = (req: NextRequest) => {
  const incoming = req.headers.get('origin');
  // Local work uses a disposable env; production never trusts arbitrary Hosts.
  return !!incoming && incoming === (canonicalReadingOrigin() ?? (process.env.NODE_ENV !== 'production' ? req.nextUrl.origin : null));
};

export async function readingRequestBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  if (!req.body || !req.headers.get('content-type')?.startsWith('application/json')) return null;
  const reader = req.body.getReader();
  const limit = MAX_READING_BYTES * 2 + 4096;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch { return null; }
}
