import { sql } from "@payloadcms/db-postgres";
import type { AuthStrategy, Payload, PayloadRequest } from "payload";
import { z } from "zod";

import { accessTokenSchema, readActor } from "../administrators/permissions.ts";
import { execute } from "../database.ts";
import { createReach } from "./reach.ts";
import { hashValue, readValue } from "./value.ts";

const storedSchema = accessTokenSchema.extend({ administrator: z.uuid() });

const NOTED_EVERY_MINUTES = 5;
const NOT_CHECKED = "accessTokenNotChecked";

/** Whether the store of the tokens failed. The request has nobody then, although its token may be valid. */
export const wasNotChecked = ({ context }: Pick<PayloadRequest, "context">): boolean =>
  context[NOT_CHECKED] === true;

interface StrategyOptions {
  readonly clock: () => Date;
  /** The collections of documents. */
  readonly kinds: readonly string[];
}

/** Signs in a program with a token. Whoever it does not know is nobody, like somebody without a sign-in. */
export function createTokenStrategy({ clock, kinds }: StrategyOptions): AuthStrategy {
  const isReachable = createReach(kinds);
  return {
    name: "access-token",
    authenticate: async ({ headers, payload, req }) => {
      const value = readValue(headers);
      if (value === undefined || !isReachable(req)) return { user: null };
      try {
        return { user: await findUser(payload, value, clock()) };
      } catch (error) {
        // The error of a query contains the hash.
        const cause = error instanceof Error ? error.name : "unknown error";
        payload.logger.error({ cause }, "access token could not be checked");
        if (req !== undefined) req.context[NOT_CHECKED] = true;
        return { user: null };
      }
    },
  };
}

// [impl:cms-cli/fr-003#1]
async function findUser(payload: Payload, value: string, now: Date) {
  const { docs } = await payload.find({
    overrideAccess: true,
    collection: "access-tokens",
    where: {
      hash: { equals: hashValue(value) },
      revokedAt: { exists: false },
      expiresAt: { greater_than: now.toISOString() },
    },
    limit: 1,
    depth: 0,
  });
  const [found] = docs;
  if (found === undefined) return null;
  const { administrator, ...accessToken } = storedSchema.parse(found);
  const account = await payload.findByID({
    overrideAccess: true,
    collection: "administrators",
    id: administrator,
    // With the roles, as in a sign-in.
    depth: 1,
  });
  const user = { ...account, collection: "administrators" as const, accessToken };
  if (readActor(user) === undefined) return null;
  await noteUse(payload, accessToken.id, now);
  return user;
}

/** Not every request, because an agent sends many of them. */
async function noteUse(payload: Payload, id: string, now: Date): Promise<void> {
  const time = now.toISOString();
  await execute(
    payload,
    sql`
      update cms.access_tokens set last_used_at = ${time}
      where id = ${id} and (last_used_at is null
        or last_used_at <= ${time}::timestamptz - make_interval(mins => ${NOTED_EVERY_MINUTES}))`,
  );
}
