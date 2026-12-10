import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const MAX_READING_BYTES = 24 * 1024;
export const RECEIPT_MS = 60 * 60 * 1000;
const hex32 = /^[a-f0-9]{64}$/;
const idFormat = /^[a-f0-9]{32}$/;
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export function readingKey(): Buffer | null {
  const key = process.env.ELDER_PRIVATE_READING_KEY ?? '';
  return hex32.test(key) ? Buffer.from(key, 'hex') : null;
}

export function readingSaveEnabled(): boolean {
  return process.env.VERCEL_ENV !== 'preview' && process.env.ELDER_PRIVATE_READING_ENABLED === 'true' && !!readingKey() &&
    !!process.env.DATABASE_URL && !!process.env.ELDER_SESSION_SECRET && !!process.env.CRON_SECRET &&
    !!process.env.ELDER_PRIVATE_READING_ORIGIN && !!process.env.EMAIL_FROM && !!process.env.RESEND_API_KEY;
}

export function readingMAC(key: Buffer, purpose: string, value: string): string {
  return createHmac('sha256', key).update(`elder-private-reading:v1:${purpose}\0`).update(value).digest('hex');
}

type Receipt = { id: string; draft: string; iat: number; count: number; final: boolean; hash: string; voice: string };
export function mintReceipt(key: Buffer, fields: Omit<Receipt, 'hash'>, text: string): string | null {
  if (!idFormat.test(fields.draft) || !validReadingText(text)) return null;
  const payload = Buffer.from(JSON.stringify({ ...fields, hash: digest(text) })).toString('base64url');
  return `${payload}.${readingMAC(key, 'receipt', payload)}`;
}

export function readReceipt(key: Buffer, token: unknown, text: string, now = Date.now()): Receipt | null {
  if (typeof token !== 'string' || token.length > 1024 || !validReadingText(text)) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !hex32.test(parts[1])) return null;
  const [payload, sig] = parts;
  if (!timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(readingMAC(key, 'receipt', payload), 'hex'))) return null;
  try {
    const value: Receipt = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!idFormat.test(value.id) || !idFormat.test(value.draft) || typeof value.voice !== 'string' ||
        !Number.isSafeInteger(value.iat) || value.iat > now || now - value.iat >= RECEIPT_MS ||
        ![1, 2, 3].includes(value.count) || typeof value.final !== 'boolean' || value.hash !== digest(text)) return null;
    return value;
  } catch {
    return null;
  }
}

export const newReadingId = () => randomBytes(16).toString('hex');
export function validReadingText(s: unknown): s is string {
  return typeof s === 'string' && !!s.trim() && Buffer.byteLength(s, 'utf8') <= MAX_READING_BYTES;
}

export function sealReading(key: Buffer, context: string, plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('hex'), cipher.getAuthTag().toString('hex'), ciphertext.toString('base64url')].join('.');
}

export function openReading(key: Buffer, context: string, sealed: string): string {
  const [version, iv, tag, ciphertext] = sealed.split('.');
  if (version !== 'v1' || !/^[a-f0-9]{24}$/.test(iv) || !/^[a-f0-9]{32}$/.test(tag) || !ciphertext) throw new Error('Invalid reading envelope');
  const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([cipher.update(Buffer.from(ciphertext, 'base64url')), cipher.final()]).toString('utf8');
}
