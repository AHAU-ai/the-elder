import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { imageWorkerConfig, yourWorldEnabled } from '@/lib/yourWorld/config';
import { isMotif, isVisitId, privateText } from '@/lib/yourWorld/model';
import { worldStore } from '@/lib/yourWorld/store';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const notFound = () => reply({ error: 'not_found' }, 404);
const badRequest = () => reply({ error: 'bad_request' }, 400);

export async function GET(req: NextRequest) {
  if (!yourWorldEnabled()) return notFound();
  const user = getSessionUserId(req);
  if (!user) return reply({ error: 'not_signed_in' }, 401);
  try {
    const store = worldStore();
    const id = req.nextUrl.searchParams.get('image');
    if (id !== null) {
      if (!isVisitId(id)) return notFound();
      const image = await store.picture(user, id);
      if (!image) return notFound();
      return new NextResponse(new Uint8Array(image.bytes), { headers: { ...headers, 'Content-Type': image.mime,
        'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'same-origin' } });
    }
    const raw = req.nextUrl.searchParams.get('page') || '0';
    if (!/^\d{1,2}$/.test(raw) || Number(raw) > 50) return badRequest();
    return reply(await store.load(user, Number(raw), !!imageWorkerConfig()));
  } catch {
    return reply({ error: 'world_unavailable' }, 503);
  }
}

async function actionBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let source = '';
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      source += decoder.decode(part.value, { stream: true });
    }
    const body = JSON.parse(source + decoder.decode());
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: NextRequest) {
  if (!yourWorldEnabled()) return notFound();
  const user = getSessionUserId(req);
  if (!user) return reply({ error: 'not_signed_in' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin ||
      req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return badRequest();
  const body = await actionBody(req);
  if (!body) return badRequest();
  const store = worldStore();
  let ok = false;
  try {
    switch (body.action) {
      case 'settings':
        if (typeof body.enabled !== 'boolean' || typeof body.images !== 'boolean' || (body.images && !body.enabled)) return badRequest();
        ok = await store.settings(user, { enabled: body.enabled, images: body.images }, !!imageWorkerConfig());
        break;
      case 'keep': {
        const label = privateText(body.label, 48);
        if (!isVisitId(body.id) || !isMotif(body.motif) || !label) return badRequest();
        ok = await store.keep(user, body.id, body.motif, label);
        break;
      }
      case 'rename': {
        const label = privateText(body.label, 48);
        if (!isVisitId(body.id) || !label) return badRequest();
        ok = await store.rename(user, body.id, label);
        break;
      }
      case 'release':
        if (!isVisitId(body.id)) return badRequest();
        ok = await store.release(user, body.id);
        break;
      case 'reflect': {
        const note = privateText(body.note, 600, true);
        if (!isVisitId(body.id) || note === null) return badRequest();
        ok = await store.reflect(user, body.id, note);
        break;
      }
      case 'remove':
        if (!isVisitId(body.id)) return badRequest();
        ok = await store.remove(user, body.id);
        break;
      default:
        return badRequest();
    }
    return ok ? reply({ saved: true }) : reply({ error: 'change_not_available' }, 409);
  } catch {
    return reply({ error: 'change_not_saved' }, 503);
  }
}
