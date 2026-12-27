import {
  type adminSessionsSchema,
  type adminTransactionsSchema,
  auditActionSchema,
  type AuditPage,
  playerSearchSchema,
  type switchesSchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";
import { z } from "zod";

import { Refusal } from "../../refusal.ts";
import { auditPositionSchema, readAudit, writeAuditEntry } from "./audit.ts";
import type { CommandOptions } from "./command-routes.ts";
import { cursorSchema, writeCursor } from "./cursor.ts";
import { findPlayer } from "./players.ts";
import {
  type AdministrationEnvironment,
  idSchema,
  readActor,
  readJson,
  type RequestContext,
  requirePermission,
} from "./request.ts";
import { readSwitches } from "./switches.ts";

const days = { from: z.iso.date().optional(), to: z.iso.date().optional() };
const nameSchema = z.string().min(1).max(100).optional();
const transactionsQuery = z.strictObject({
  ...days,
  kind: nameSchema,
  referenceId: nameSchema,
  cursor: cursorSchema(z.int().positive()),
});
const sessionsQuery = z.strictObject({
  ...days,
  gameId: nameSchema,
  cursor: cursorSchema(z.string()),
});
const auditQuery = z.strictObject({
  ...days,
  administratorId: idSchema.optional(),
  action: auditActionSchema.optional(),
  targetId: nameSchema,
  cursor: cursorSchema(auditPositionSchema),
});

/** What administrators may read below `/admin`. Whoever looks at a player leaves an entry in the audit. */
export function addQueryRoutes(
  routes: Hono<AdministrationEnvironment>,
  options: CommandOptions,
): void {
  const { database, operations } = options;

  routes.post("/admin/players/search", async (context) => {
    requirePermission(context, "players.read");
    const search = playerSearchSchema.safeParse(readJson(await context.req.text()));
    if (!search.success) throw invalidQuery();
    if (search.data.by === "email") requirePermission(context, "players.email");
    const { permissions } = context.get("claims");
    const player = await database.transaction().execute(async (tx) => {
      const found = await findPlayer(tx, operations, search.data, permissions);
      await writeAuditEntry(tx, {
        at: options.clock(),
        actor: readActor(context),
        action: "player.search",
        target: { type: "player", id: found?.accountId ?? null },
        result: found === undefined ? "not_found" : "done",
        details: { by: search.data.by },
      });
      return found;
    });
    if (player === undefined) throw new Refusal(404, "not_found", "There is no such player");
    return context.json(player);
  });

  addHistoryRoutes(routes, options);

  routes.get("/admin/switches", async (context) => {
    const parts = await database.transaction().execute(readSwitches);
    return context.json({ parts } satisfies z.infer<typeof switchesSchema>);
  });

  routes.get("/admin/audit", async (context) => {
    requirePermission(context, "audit.read");
    const { cursor, ...filters } = readQuery(context, auditQuery);
    const { entries, next } = await database
      .transaction()
      .execute((tx) => readAudit(tx, { ...filters, after: cursor }));
    return context.json({ entries, next: writeCursor(next) } satisfies AuditPage);
  });
}

// [impl:content-management/fr-017#1]
function addHistoryRoutes(
  routes: Hono<AdministrationEnvironment>,
  { database, clock, operations }: CommandOptions,
): void {
  /** Reads a page and notes who read it, in one transaction. */
  const read = async <Page extends { readonly status: "found" | "refused" }>(
    context: RequestContext,
    action: "wallet.read" | "sessions.read",
    readPage: (tx: Transaction, accountId: string) => Promise<Page>,
  ): Promise<Extract<Page, { status: "found" }>> => {
    const id = idSchema.safeParse(context.req.param("id"));
    if (!id.success) throw invalidQuery();
    const page = await database.transaction().execute(async (tx) => {
      const found = await readPage(tx, id.data);
      await writeAuditEntry(tx, {
        at: clock(),
        actor: readActor(context),
        action,
        target: { type: "player", id: id.data },
        result: found.status === "found" ? "done" : "not_found",
        details: {},
      });
      return found;
    });
    if (!isFound(page)) throw new Refusal(404, "not_found", "There is no such player");
    return page;
  };

  routes.get("/admin/players/:id/transactions", async (context) => {
    requirePermission(context, "wallets.read");
    const { cursor, ...filters } = readQuery(context, transactionsQuery);
    const { entries, next } = await read(context, "wallet.read", (tx, accountId) =>
      operations.transactionsForAdmin(tx, { accountId, ...filters, after: cursor }),
    );
    return context.json({
      entries: [...entries],
      next: writeCursor(next),
    } satisfies z.infer<typeof adminTransactionsSchema>);
  });

  routes.get("/admin/players/:id/sessions", async (context) => {
    requirePermission(context, "sessions.read");
    const { cursor, ...filters } = readQuery(context, sessionsQuery);
    const { entries, next } = await read(context, "sessions.read", (tx, accountId) =>
      operations.sessionsForAdmin(tx, { accountId, ...filters, after: cursor }),
    );
    return context.json({
      entries: [...entries],
      next: writeCursor(next),
    } satisfies z.infer<typeof adminSessionsSchema>);
  });
}

function isFound<Page extends { readonly status: string }>(
  page: Page,
): page is Extract<Page, { status: "found" }> {
  return page.status === "found";
}

function readQuery<Schema extends z.ZodType>(
  context: RequestContext,
  schema: Schema,
): z.output<Schema> {
  const query = schema.safeParse(context.req.query());
  if (!query.success) throw invalidQuery();
  return query.data;
}

function invalidQuery(): Refusal {
  return new Refusal(400, "invalid_request", "The path or a filter is not valid");
}
