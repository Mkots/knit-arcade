import { sql } from "@payloadcms/db-postgres";
import { createPayloadRequest, type Payload } from "payload";
import { z } from "zod";

import { executeIn } from "../database.ts";
import { inTransaction } from "../transaction.ts";
import { invite } from "./invitation.ts";
import { lockAdministration } from "./owners.ts";

const ownerSchema = z.tuple([z.object({ id: z.uuid() })]);

interface FirstAdministrator {
  readonly name: string;
  readonly email: string;
  /** The address of the CMS, for the link. */
  readonly origin: string;
}

/**
 * Creates the first owner and returns the link for the password, or nothing if an administrator exists. An invitation whose
 * link ran out before anybody used it makes room for the next one. Otherwise nobody could ever get in.
 */
// [impl:content-management/fr-001#1]
export async function createFirstAdministrator(
  payload: Payload,
  { name, email, origin }: FirstAdministrator,
): Promise<string | undefined> {
  const req = await createPayloadRequest({ payload });
  return inTransaction(req, async () => {
    await lockAdministration(req);
    const others = await executeIn(
      req,
      sql`
        select from cms.administrators
        where state <> 'invited' or reset_password_expiration > ${new Date().toISOString()} limit 1`,
    );
    if (others.length > 0) return undefined;
    await executeIn(req, sql`delete from cms.administrators where state = 'invited'`);
    const [owner] = ownerSchema.parse(
      await executeIn(req, sql`select id from cms.roles where protected`),
    );
    const { link } = await invite(req, origin, { name, email, roles: [owner.id] });
    return link;
  });
}
