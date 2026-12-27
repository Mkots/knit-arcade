import { sql } from "@payloadcms/db-postgres";
import type { Payload } from "payload";

import { execute } from "../database.ts";

const KEPT_DAYS = 730;

/** Removes the entries of the CMS that are older than 730 days, and answers with their number. */
export async function removeOldEntries(payload: Payload, now: Date): Promise<number> {
  const rows = await execute(
    payload,
    sql`
      delete from cms.audit_entries
      where at <= ${now.toISOString()}::timestamptz - make_interval(days => ${KEPT_DAYS}) returning id`,
  );
  return rows.length;
}
