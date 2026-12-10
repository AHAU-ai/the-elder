import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { openReading, sealReading } from './privateReadingCrypto';

export function privateReadingStore(sql: NeonQueryFunction<false, false>) {
  return {
    async queue(id: string, hash: string, code: string, email: string, text: string, key: Buffer) {
      const rows = await sql`
        INSERT INTO elder_pending_reading (reading_id, claim_hash, code_hash, sealed_email, sealed_reading)
        SELECT ${id}, ${hash}, ${code}, ${sealReading(key, `email:${id}`, email)}, ${sealReading(key, `pending:${id}`, text)}
        WHERE NOT EXISTS (SELECT 1 FROM elder_private_reading WHERE reading_id = ${id})
        ON CONFLICT (reading_id) DO NOTHING RETURNING reading_id
      `;
      return rows.length === 1;
    },
    async discard(id: string, hash: string) {
      await sql`DELETE FROM elder_pending_reading WHERE reading_id = ${id} AND claim_hash = ${hash}`;
    },
    async pending(hash: string, code: string) {
      const [row] = await sql`
        SELECT reading_id, sealed_email, sealed_reading FROM elder_pending_reading
        WHERE claim_hash = ${hash} AND code_hash = ${code} AND expires_at > now()
      `;
      return row ? { id: String(row.reading_id), email: String(row.sealed_email), reading: String(row.sealed_reading) } : null;
    },
    async claim(id: string, hash: string, code: string, email: string, text: string, key: Buffer, session: number | null) {
      // Re-check expiry and consume atomically. In a race only the winning
      // transaction may create/update the account or take the one reading slot.
      const [row] = await sql`
        WITH consumed AS (
          DELETE FROM elder_pending_reading
          WHERE reading_id = ${id} AND claim_hash = ${hash} AND code_hash = ${code} AND expires_at > now()
            AND (${session}::bigint IS NULL OR EXISTS (SELECT 1 FROM elder_user WHERE id = ${session} AND email = ${email}))
          RETURNING reading_id
        ), account AS (
          INSERT INTO elder_user (email) SELECT ${email} FROM consumed
          ON CONFLICT (email) DO UPDATE SET email = excluded.email
          RETURNING id
        ), saved AS (
          INSERT INTO elder_private_reading (user_id, reading_id, sealed_reading)
          SELECT id, ${id}, ${sealReading(key, `saved:${id}`, text)} FROM account
          ON CONFLICT (user_id) DO NOTHING RETURNING user_id
        )
        SELECT account.id, EXISTS (SELECT 1 FROM saved) AS saved FROM account
      `;
      return row ? { userId: Number(row.id), saved: row.saved === true } : null;
    },
    async get(userId: number, key: Buffer) {
      const [row] = await sql`SELECT reading_id, sealed_reading FROM elder_private_reading WHERE user_id = ${userId}`;
      return row ? openReading(key, `saved:${row.reading_id}`, String(row.sealed_reading)) : null;
    },
    async remove(userId: number) {
      await sql`DELETE FROM elder_private_reading WHERE user_id = ${userId}`;
    },
    async purge() {
      const rows = await sql`DELETE FROM elder_pending_reading WHERE expires_at <= now() RETURNING 1`;
      return rows.length;
    },
  };
}

export const privateReadingDB = () => privateReadingStore(neon(process.env.DATABASE_URL!));
