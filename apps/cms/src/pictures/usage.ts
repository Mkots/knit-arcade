import { sql } from "@payloadcms/db-postgres";
import type { PayloadRequest } from "payload";
import { z } from "zod";

import { executeIn } from "../database.ts";

const usageSchema = z.array(z.object({ kind: z.string(), document_id: z.string() }));

const LOCK = sql`hashtextextended('cms.pictures', 0)`;

/** Many publications can be created at the same time, but none while a picture is being deleted. */
export async function sharePictures(req: PayloadRequest): Promise<void> {
  await executeIn(req, sql`select pg_advisory_xact_lock_shared(${LOCK})`);
}

/**
 * The documents that show a picture to players, or will as soon as the platform accepts them. The picture of a withdrawn
 * item or achievement counts, because those who have it still see it.
 */
export async function findUsage(req: PayloadRequest, path: string): Promise<string[]> {
  await executeIn(req, sql`select pg_advisory_xact_lock(${LOCK})`);
  const rows = await executeIn(
    req,
    sql`
      select distinct kind, document_id from (
        (select distinct on (kind, document_id) kind, document_id, document from cms.publications
          where state = 'accepted' and (operation = 'publish' or kind not in ('item', 'achievement'))
          order by kind, document_id, version desc)
        union all
        select kind, document_id, document from cms.publications
          where state in ('scheduled', 'waiting', 'sending') or (state = 'failed' and verify_at is not null)
      ) shown
      where position(${path} in document::text) > 0
      order by kind, document_id`,
  );
  return usageSchema.parse(rows).map((row) => `${row.kind} ${row.document_id}`);
}
