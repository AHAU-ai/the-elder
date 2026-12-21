import { neon } from '@neondatabase/serverless';
import { isMotif, type Motif, type Settings, type World, type WorldCard, type WorldSymbol } from './model';

// Injected query function also runs the exact SQL in an isolated PGlite test.
export type Rows = (text: string, values: unknown[]) => Promise<Record<string, unknown>[]>;
const pageSize = 8;
type Context = { revision: string; motif: Motif | null; symbolId: string | null };
export type ImageJob = { visitId: string; motif: Motif | null; scene: number };
export type Picture = { bytes: Buffer; mime: 'image/jpeg' | 'image/png' };

export function worldStore(query?: Rows, timeout = 7_000) {
  query ??= (text, values) => neon(process.env.DATABASE_URL!).query(text, values,
    { fetchOptions: { signal: AbortSignal.timeout(timeout) } });
  const changed = async (text: string, values: unknown[]) => (await query(text, values)).length === 1;
  return {
    async context(user: number, lineage: string): Promise<Context | null> {
      const [r] = await query(`SELECT s.revision, m.motif, m.id FROM your_world_setting s
        LEFT JOIN your_world_symbol m ON m.user_id = s.user_id AND m.lineage_key = $2
        WHERE s.user_id = $1 AND s.enabled AND your_world_paid($1)`, [user, lineage]);
      return !r ? null : { revision: String(r.revision), motif: isMotif(r.motif) ? r.motif : null, symbolId: r.id ? String(r.id) : null };
    },
    async record(user: number, visit: string, context: Context, imageService: boolean) {
      return changed(`INSERT INTO your_world_card (visit_id,user_id,revision,symbol_id,motif,scene,image_state)
        SELECT v.id,v.user_id,s.revision,m.id,m.motif,
          CASE WHEN m.id IS NULL THEN 0 ELSE 1 + (SELECT count(*) % 2 FROM your_world_card c WHERE c.user_id = $1 AND c.symbol_id = m.id) END,
          CASE WHEN s.images AND $5 THEN 'pending' ELSE 'none' END
        FROM visit_record v JOIN your_world_setting s ON s.user_id = v.user_id
        LEFT JOIN your_world_symbol m ON m.user_id = v.user_id AND m.lineage_key = v.lineage_key AND m.id = $4
        WHERE v.id = $2 AND v.user_id = $1 AND s.enabled AND s.revision = $3 AND your_world_paid($1)
        FOR SHARE OF s
        ON CONFLICT (visit_id) DO NOTHING RETURNING visit_id`, [user, visit, context.revision, context.symbolId, imageService]);
    },
    async load(user: number, page: number, imageService: boolean): Promise<World> {
      const [s] = await query(`SELECT your_world_paid($1) AS paid,
        COALESCE((SELECT enabled FROM your_world_setting WHERE user_id = $1), false) AS enabled,
        COALESCE((SELECT images FROM your_world_setting WHERE user_id = $1), false) AS images`, [user]);
      const symbols = await query(`SELECT id,lineage_key,motif,label,source_visit_id FROM your_world_symbol
        WHERE user_id = $1 ORDER BY lineage_key`, [user]);
      const cards = await query(`SELECT c.visit_id,v.lineage_key,v.myth_title,v.elder_response,v.created_at,
        c.motif,c.symbol_id,c.reflection,
        CASE WHEN c.image_state = 'ready' THEN 'ready' WHEN c.image_state = 'none' THEN 'none'
          WHEN (c.image_state = 'pending' AND c.created_at > now() - interval '24 hours'
            OR c.image_state = 'attempted' AND c.claimed_at > now() - interval '2 minutes')
            AND s.enabled AND s.images AND s.revision = c.revision AND $3 AND your_world_paid($1)
            AND (c.symbol_id IS NULL OR EXISTS (SELECT 1 FROM your_world_symbol m WHERE m.id = c.symbol_id AND m.user_id = c.user_id))
          THEN 'pending' ELSE 'unavailable' END AS image
        FROM your_world_card c JOIN visit_record v ON v.id = c.visit_id AND v.user_id = c.user_id
        JOIN your_world_setting s ON s.user_id = c.user_id WHERE c.user_id = $1
        ORDER BY c.created_at DESC,c.visit_id DESC LIMIT ${pageSize + 1} OFFSET $2`, [user, page * pageSize, imageService]);
      return { settings: { enabled: s.enabled === true, images: s.images === true }, paid: s.paid === true, imageService,
        hasMore: cards.length > pageSize,
        symbols: symbols.map((r): WorldSymbol => ({ id: String(r.id), lineageKey: String(r.lineage_key), motif: r.motif as Motif,
          label: String(r.label), sourceVisitId: String(r.source_visit_id) })),
        cards: cards.slice(0, pageSize).map((r): WorldCard => ({ visitId: String(r.visit_id), lineageKey: String(r.lineage_key),
          title: (r.myth_title && String(r.myth_title)) || 'Reading', text: String(r.elder_response), date: new Date(String(r.created_at)).toISOString(),
          motif: isMotif(r.motif) ? r.motif : null, symbolId: r.symbol_id ? String(r.symbol_id) : null,
          reflection: String(r.reflection ?? ''), image: r.image as WorldCard['image'] })),
      };
    },
    async settings(user: number, settings: Settings, imageService: boolean) {
      return changed(`INSERT INTO your_world_setting (user_id, enabled, images)
        SELECT $1,$2,$3 FROM elder_user WHERE id = $1
          AND (NOT $2 OR your_world_paid($1) OR (NOT $3 AND EXISTS (
            SELECT 1 FROM your_world_setting s WHERE s.user_id = $1 AND s.enabled
          ))) AND (NOT $3 OR $4)
        ON CONFLICT (user_id) DO UPDATE SET enabled = excluded.enabled, images = excluded.images,
          revision = CASE WHEN (your_world_setting.enabled,your_world_setting.images) = (excluded.enabled,excluded.images)
            THEN your_world_setting.revision ELSE gen_random_uuid() END RETURNING user_id`,
        [user, settings.enabled, settings.images, imageService]);
    },
    async keep(user: number, visit: string, motif: Motif, label: string) {
      // Never silently replace an already-kept motif; the member releases it first.
      return changed(`INSERT INTO your_world_symbol (user_id,lineage_key,source_visit_id,motif,label)
        SELECT c.user_id,v.lineage_key,c.visit_id,$3,$4 FROM your_world_card c
        JOIN visit_record v ON v.id = c.visit_id AND v.user_id = c.user_id
        JOIN your_world_setting s ON s.user_id = c.user_id
        WHERE c.user_id = $1 AND c.visit_id = $2 AND s.enabled AND your_world_paid($1)
        ON CONFLICT (user_id,lineage_key) DO NOTHING RETURNING id`, [user, visit, motif, label]);
    },
    rename: (user: number, id: string, label: string) => changed(`UPDATE your_world_symbol SET label = $3
      WHERE user_id = $1 AND id = $2 RETURNING id`, [user, id, label]),
    release: (user: number, id: string) => changed(`DELETE FROM your_world_symbol WHERE user_id = $1 AND id = $2 RETURNING id`, [user, id]),
    reflect: (user: number, id: string, note: string) => changed(`UPDATE your_world_card SET reflection = NULLIF($3,'')
      WHERE user_id = $1 AND visit_id = $2 RETURNING visit_id`, [user, id, note]),
    remove: (user: number, id: string) => changed(`DELETE FROM your_world_card WHERE user_id = $1 AND visit_id = $2 RETURNING visit_id`, [user, id]),
    async picture(user: number, visit: string): Promise<Picture | null> {
      const [r] = await query(`SELECT encode(image_bytes, 'base64') AS bytes,image_mime AS mime FROM your_world_card
        WHERE user_id = $1 AND visit_id = $2 AND image_state = 'ready'`, [user, visit]);
      return r && (r.mime === 'image/jpeg' || r.mime === 'image/png') ? { bytes: Buffer.from(String(r.bytes), 'base64'), mime: r.mime } : null;
    },
    async claim(limit: number): Promise<ImageJob | null> {
      const [r] = await query(`WITH candidate AS MATERIALIZED (
        SELECT c.visit_id FROM your_world_card c JOIN your_world_setting s ON s.user_id = c.user_id
        WHERE c.image_state = 'pending' AND c.created_at > now() - interval '24 hours'
          AND s.enabled AND s.images AND s.revision = c.revision AND your_world_paid(c.user_id)
          AND (c.symbol_id IS NULL OR EXISTS (SELECT 1 FROM your_world_symbol m WHERE m.id = c.symbol_id AND m.user_id = c.user_id))
        ORDER BY c.created_at,c.visit_id LIMIT 1 FOR UPDATE OF c SKIP LOCKED
      ), slot AS (
        INSERT INTO your_world_image_budget (day,attempts)
        SELECT (now() AT TIME ZONE 'UTC')::date,1 FROM candidate
        ON CONFLICT (day) DO UPDATE SET attempts = your_world_image_budget.attempts + 1
          WHERE your_world_image_budget.attempts < $1 RETURNING day
      ) UPDATE your_world_card c SET image_state = 'attempted', claimed_at = now()
        FROM candidate, slot WHERE c.visit_id = candidate.visit_id
        RETURNING c.visit_id,c.motif,c.scene`, [limit]);
      return r ? { visitId: String(r.visit_id), motif: isMotif(r.motif) ? r.motif : null, scene: Number(r.scene) } : null;
    },
    async finish(visit: string, picture: Picture | null) {
      // Serialize the final save against settings updates; a switch that
      // reached the database first cannot race a result into the archive.
      await query(`WITH eligible AS MATERIALIZED (
        SELECT c.visit_id, $2::text IS NOT NULL AND s.enabled AND s.images AND s.revision = c.revision AND your_world_paid(c.user_id)
          AND (c.symbol_id IS NULL OR EXISTS (SELECT 1 FROM your_world_symbol m WHERE m.id = c.symbol_id AND m.user_id = c.user_id)) AS ok
        FROM your_world_card c JOIN your_world_setting s ON s.user_id = c.user_id WHERE c.visit_id = $1
        FOR UPDATE OF s
      ) UPDATE your_world_card c SET image_state = CASE WHEN e.ok THEN 'ready' ELSE 'unavailable' END,
          image_bytes = CASE WHEN e.ok THEN decode($2,'base64') ELSE NULL END,
          image_mime = CASE WHEN e.ok THEN $3 ELSE NULL END
        FROM eligible e WHERE c.visit_id = e.visit_id AND c.image_state = 'attempted'`,
        [visit, picture?.bytes.toString('base64') ?? null, picture?.mime ?? null]);
    },
  };
}
