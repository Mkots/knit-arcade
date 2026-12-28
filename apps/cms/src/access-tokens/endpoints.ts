import {
  type currentTokenSchema,
  type issuedTokenSchema,
  type revokedTokenSchema,
  TOKEN_DAYS,
  TOKEN_PERMISSIONS,
  tokenRequestSchema,
} from "@knit-arcade/contracts";
import { sql } from "@payloadcms/db-postgres";
import { APIError, type Endpoint, Forbidden, type PayloadRequest } from "payload";
import { z } from "zod";

import { refuseForeignPermissions } from "../administrators/owners.ts";
import { accessTokenOf, actorOf } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import { executeIn } from "../database.ts";
import type { Actor } from "../platform/proof.ts";
import { inTransaction } from "../transaction.ts";
import { wasNotChecked } from "./strategy.ts";
import { createValue, hashValue } from "./value.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

const storedSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  administrator: z.uuid(),
  permissions: z.array(z.enum(TOKEN_PERMISSIONS)),
  expiresAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullish(),
});
const countSchema = z.tuple([z.object({ count: z.coerce.number() })]);

type TokenRequest = z.infer<typeof tokenRequestSchema>;

/** `POST /access-tokens/issue` and `…/<id>/revoke` for a person, and `GET /access-tokens/current` for a program. */
export function createTokenEndpoints(clock: () => Date): Endpoint[] {
  return [
    {
      path: "/issue",
      method: "post",
      handler: async (req) => {
        const actor = personOf(req);
        const body = tokenRequestSchema.safeParse(await readBody(req));
        if (!body.success)
          throw new APIError(
            `A name of 1 to 80 characters, 1 to ${TOKEN_DAYS.max} whole days and permissions of a token are needed`,
            400,
            null,
            true,
          );
        refuseForeignPermissions(actor, body.data.permissions);
        const issued = await inTransaction(req, async () => issue(req, actor, body.data, clock()));
        return Response.json(issued, { status: 201, headers: { "cache-control": "no-store" } });
      },
    },
    {
      path: "/:id/revoke",
      method: "post",
      handler: async (req) => {
        const actor = personOf(req);
        const id = z.uuid().safeParse(req.routeParams?.["id"]);
        if (!id.success) throw new APIError("Wrong request", 400, null, true);
        return Response.json(
          await inTransaction(req, async () => revoke(req, actor, id.data, clock())),
        );
      },
    },
    {
      path: "/current",
      method: "get",
      handler: (req) => {
        const token = accessTokenOf(req.user);
        if (wasNotChecked(req)) throw new APIError("Tokens cannot be checked now", 503, null, true);
        if (token === undefined) throw new APIError("This token is not valid", 401, null, true);
        const { id, name, expiresAt } = token;
        const { permissions, ...administrator } = actorOf(req);
        return Response.json({
          id,
          name,
          administrator,
          permissions: [...permissions],
          expiresAt,
        } satisfies z.infer<typeof currentTokenSchema>);
      },
    },
  ];
}

/** Somebody who signed in with their password. A token never creates or revokes another one. */
function personOf(req: PayloadRequest): Actor {
  if (accessTokenOf(req.user) !== undefined) throw new Forbidden(req.t);
  return actorOf(req);
}

async function readBody(req: PayloadRequest): Promise<unknown> {
  try {
    return await req.json?.();
  } catch {
    return undefined;
  }
}

// [impl:cms-cli/fr-001#1]
async function issue(
  req: PayloadRequest,
  actor: Actor,
  { name, days, permissions }: TokenRequest,
  now: Date,
): Promise<z.infer<typeof issuedTokenSchema>> {
  const token = createValue();
  const expiresAt = new Date(now.getTime() + days * DAY_MS).toISOString();
  const id = await store(req, {
    name,
    administrator: actor.id,
    permissions,
    expiresAt,
    hash: hashValue(token),
  });
  await writeAuditEntry(
    { payload: req.payload, req },
    {
      at: now,
      administrator: actor,
      action: "token.create",
      targetType: "access-token",
      targetId: id,
      result: "done",
      details: { name, permissions, expiresAt },
    },
  );
  return { id, name, permissions, expiresAt, token };
}

async function store(req: PayloadRequest, data: Record<string, unknown>): Promise<string> {
  try {
    const created = await req.payload.create({
      overrideAccess: true,
      collection: "access-tokens",
      data,
      depth: 0,
      req,
    });
    return z.uuid().parse(created.id);
  } catch {
    // The error of a query contains the hash, and would be logged.
    throw new APIError("The token could not be stored", 500);
  }
}

/** The first revocation counts. Publications that the token has scheduled belong to the administrator, so they stay. */
async function revoke(
  req: PayloadRequest,
  actor: Actor,
  id: string,
  now: Date,
): Promise<z.infer<typeof revokedTokenSchema>> {
  await executeIn(req, sql`select id from cms.access_tokens where id = ${id} for update`);
  const { docs } = await req.payload.find({
    // Whoever does not see a token cannot revoke it either.
    overrideAccess: false,
    collection: "access-tokens",
    where: { id: { equals: id } },
    limit: 1,
    depth: 0,
    req,
  });
  const [found] = docs;
  if (found === undefined) throw new APIError("This token does not exist", 404, null, true);
  const { name, administrator, permissions, expiresAt, revokedAt } = storedSchema.parse(found);
  if (typeof revokedAt !== "string") {
    const time = now.toISOString();
    await executeIn(
      req,
      sql`update cms.access_tokens set revoked_at = ${time}, updated_at = ${time} where id = ${id}`,
    );
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: now,
        administrator: actor,
        action: "token.revoke",
        targetType: "access-token",
        targetId: id,
        result: "done",
        details: { name, permissions, expiresAt, owner: administrator },
      },
    );
  }
  const rows = await executeIn(
    req,
    sql`
      select count(*) from cms.publications where access_token_id = ${id} and is_scheduled
        and state in ('scheduled', 'sending')`,
  );
  return {
    id,
    revokedAt: revokedAt ?? now.toISOString(),
    scheduled: countSchema.parse(rows)[0].count,
  };
}
