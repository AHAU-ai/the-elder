import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { NextRequest, NextResponse } from 'next/server';

const COOKIE = 'elder_guest_pass';
const YEAR = 365 * 24 * 60 * 60;
const PATH = '/crisis-help.html';
export const guestPreviewEnabled = () => process.env.ELDER_GUEST_PREVIEW_ENABLED === 'true';
export type GuestState = 'available' | 'in_progress' | 'used' | 'unavailable';

function useSecret() {
  const key = process.env.ELDER_GUEST_PREVIEW_SECRET;
  if (!key || key.length < 32) throw new Error('Guest pass unavailable');
  return key;
}
function digest(domain: string, id: string) {
  return createHmac('sha256', useSecret()).update(`${domain}:${id}`).digest('hex');
}
export function guestPassId(req: NextRequest): string | null {
  const value = req.cookies.get(COOKIE)?.value;
  if (!value || !/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(value)) return null;
  const [id, mac] = value.split('.');
  if (!timingSafeEqual(Buffer.from(mac, 'hex'), Buffer.from(digest('cookie', id), 'hex'))) return null;
  return digest('ledger', id);
}
export function issueGuestPass(res: NextResponse) {
  const id = randomBytes(24).toString('hex');
  res.cookies.set(COOKIE, `${id}.${digest('cookie', id)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: YEAR,
  });
}
function sql() {
  if (!process.env.DATABASE_URL) throw new Error('Guest pass ledger unavailable');
  return neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(3500) } });
}
export async function guestPassStatus(key: string): Promise<GuestState> {
  const run = sql();
  const [row] = await run`SELECT used, reserved_until > now() AS active FROM guest_reading_pass WHERE pass_key = ${key}`;
  return row?.used ? 'used' : row?.active ? 'in_progress' : 'available';
}
export async function reserveGuestPass(key: string) {
  const lease = randomBytes(24).toString('hex');
  const run = sql();
  // Lease > divine maxDuration (95s). Completion is fenced by the lease and
  // happens before the partial is returned. A stale request can't publish.
  const rows = await run`INSERT INTO guest_reading_pass(pass_key, lease, reserved_until)
    VALUES (${key}, ${lease}, now() + interval '3 minutes')
    ON CONFLICT (pass_key) DO UPDATE SET lease = excluded.lease, reserved_until = excluded.reserved_until
    WHERE NOT guest_reading_pass.used AND guest_reading_pass.reserved_until <= now()
    RETURNING pass_key`;
  return rows.length === 1 ? lease : null;
}
export async function finishGuestPass(key: string, lease: string) {
  const run = sql();
  const rows = await run`UPDATE guest_reading_pass SET used = true, lease = '', reserved_until = now()
    WHERE pass_key = ${key} AND lease = ${lease} AND NOT used AND reserved_until > now() RETURNING pass_key`;
  return rows.length === 1;
}
export async function releaseGuestPass(key: string, lease: string) {
  const run = sql();
  await run`DELETE FROM guest_reading_pass WHERE pass_key = ${key} AND lease = ${lease} AND NOT used`;
}
export function guestReply(guestState: GuestState | 'preview' | 'support', status = 200, text?: string) {
  return NextResponse.json({ guestState, ...(text ? { text } : {}), crisisHelpPath: PATH }, {
    status, headers: { 'Cache-Control': 'no-store' },
  });
}
