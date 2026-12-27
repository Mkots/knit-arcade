import type { sql } from "@payloadcms/db-postgres";
import type { Payload, PayloadRequest } from "payload";
import { z } from "zod";

type Query = ReturnType<typeof sql>;

/** Runs a statement in the open transaction of the request, where Payload runs its own. */
export async function executeIn(req: PayloadRequest, query: Query): Promise<unknown[]> {
  const id = await req.transactionID;
  const session = id === undefined ? undefined : req.payload.db.sessions?.[id];
  if (session === undefined) throw new Error("The request has no open transaction");
  const { rows } = await sessionSchema.parse(session).db.execute(query);
  return rows;
}

/** Runs a statement on its own. */
export async function execute(payload: Payload, query: Query): Promise<unknown[]> {
  const { rows } = await payload.db.drizzle.execute(query);
  return rows;
}

const executeSchema = z.custom<(query: Query) => Promise<{ readonly rows: unknown[] }>>(
  (value) => typeof value === "function",
);
const sessionSchema = z.object({
  db: z.custom<{ execute: z.infer<typeof executeSchema> }>(hasExecute),
});

function hasExecute(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "execute" in value &&
    executeSchema.safeParse(value.execute).success
  );
}
