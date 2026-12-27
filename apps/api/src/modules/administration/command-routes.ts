import {
  adjustmentRequestSchema,
  arcadePartSchema,
  type AuditAction,
  blockRequestSchema,
  type JsonValue,
  type Permission,
  reasonRequestSchema,
  switchRequestSchema,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";
import type { z } from "zod";

import { failure } from "../../failure.ts";
import { Refusal } from "../../refusal.ts";
import { type Actor, writeAuditEntry } from "./audit.ts";
import { type CommandAnswer, type CommandResult, runCommand } from "./commands.ts";
import type { AdminOperations, Outcome } from "./operations.ts";
import { parseDocument } from "./reasons.ts";
import {
  type AdministrationEnvironment,
  forbidden,
  hasPermission,
  idSchema,
  readActor,
  readJson,
  type RequestContext,
} from "./request.ts";
import { changeSwitch } from "./switches.ts";

export interface CommandOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly operations: AdminOperations;
}

const TARGET_IDS = { player: idSchema, tournament: idSchema, part: arcadePartSchema } as const;

interface Call<Body> {
  readonly tx: Transaction;
  /** The identifier in the path. */
  readonly id: string;
  readonly body: Body;
  readonly key: string;
  readonly actor: Actor;
  readonly permissions: readonly Permission[];
}

interface CommandRule<Body extends { readonly reason: string }> {
  readonly path: string;
  readonly permission: Permission;
  readonly action: AuditAction;
  readonly target: keyof typeof TARGET_IDS;
  readonly schema: z.ZodType<Body>;
  /** What the audit says besides the reason. */
  readonly describe: (body: Body) => Readonly<Record<string, JsonValue>>;
  readonly run: (call: Call<Body>) => Promise<CommandResult>;
}

/** The commands of administrators below `/admin`. The Platform API checks the right for each, whatever the CMS showed. */
// [impl:content-management/fr-015#1]
export function addCommandRoutes(
  routes: Hono<AdministrationEnvironment>,
  options: CommandOptions,
): void {
  const { operations, clock } = options;

  addCommand(routes, options, {
    path: "/admin/players/:id/block",
    permission: "players.block",
    action: "player.block",
    target: "player",
    schema: blockRequestSchema,
    describe: ({ endsAt }) => ({ endsAt }),
    run: async ({ tx, id, body, actor }) => {
      const endsAt = body.endsAt === null ? null : new Date(body.endsAt);
      const command = { accountId: id, reason: body.reason, endsAt };
      const { administratorId } = actor;
      return describeBlock(
        await operations.blockAccount(tx, { ...command, administratorId }),
        "endsAt",
      );
    },
  });

  addCommand(routes, options, {
    path: "/admin/players/:id/unblock",
    permission: "players.block",
    action: "player.unblock",
    target: "player",
    schema: reasonRequestSchema,
    describe: () => ({}),
    run: async ({ tx, id, body, actor }) => {
      const command = { accountId: id, reason: body.reason };
      const { administratorId } = actor;
      return describeBlock(
        await operations.unblockAccount(tx, { ...command, administratorId }),
        "reason",
      );
    },
  });

  addCommand(routes, options, {
    path: "/admin/players/:id/adjustments",
    permission: "wallets.adjust",
    action: "wallet.adjust",
    target: "player",
    schema: adjustmentRequestSchema,
    describe: ({ currency, amount }) => ({ currency, amount }),
    run: async ({ tx, id, body, key, actor, permissions }) => {
      const command = { accountId: id, ...body, key: `admin:${key}`, actor };
      const outcome = await operations.adjustBalance(tx, command);
      if (outcome.status === "done") {
        const { transactionId, currency, balanceAfter } = outcome;
        return { status: "done", answer: { transactionId, currency, balanceAfter } };
      }
      if (outcome.code !== "insufficient_balance") return refuse(outcome.code, "amount");
      // Who may not read balances learns nothing but that it is not enough.
      const balances = permissions.includes("wallets.read")
        ? await operations.balances(tx, id)
        : undefined;
      const message =
        balances === undefined
          ? "The player has less than this"
          : `The player has ${balances[body.currency]} ${body.currency}`;
      return { status: "refused", httpStatus: 409, code: outcome.code, message };
    },
  });

  addCommand(routes, options, {
    path: "/admin/tournaments/:id/cancel",
    permission: "tournaments.cancel",
    action: "tournament.cancel",
    target: "tournament",
    schema: reasonRequestSchema,
    describe: () => ({}),
    run: async ({ tx, id, body, actor }) => {
      const command = { tournamentId: id, reason: body.reason, actor };
      const outcome = await operations.cancelTournament(tx, command);
      if (outcome.status === "refused") return refuse(outcome.code, "reason");
      const { returnedEntries } = outcome;
      return { status: "done", answer: { state: "cancelled", returnedEntries } };
    },
  });

  addCommand(routes, options, {
    path: "/admin/switches/:id",
    permission: "switches.change",
    action: "switch.change",
    target: "part",
    schema: switchRequestSchema,
    describe: ({ open }) => ({ open }),
    run: async ({ tx, id, body, actor }) => {
      const part = arcadePartSchema.parse(id);
      const state = await changeSwitch(tx, { part, ...body, actor, at: clock() });
      return { status: "done", answer: { ...state } };
    },
  });
}

function addCommand<Body extends { readonly reason: string }>(
  routes: Hono<AdministrationEnvironment>,
  options: CommandOptions,
  rule: CommandRule<Body>,
): void {
  const { permission, action, target } = rule;
  routes.post(rule.path, async (context) => {
    const id = TARGET_IDS[target].safeParse(context.req.param("id")).data;
    const actor = readActor(context);
    if (!hasPermission(context, permission)) {
      await options.database.transaction().execute((tx) =>
        writeAuditEntry(tx, {
          at: options.clock(),
          actor,
          action,
          target: { type: target, id: id ?? null },
          result: "forbidden",
          details: {},
        }),
      );
      throw forbidden(permission);
    }
    if (id === undefined) throw new Refusal(404, "not_found", "This does not exist");
    const key = idSchema.safeParse(context.req.header("idempotency-key"));
    if (!key.success) throw invalid("The header Idempotency-Key has to be a UUID");
    const text = await context.req.text();
    const parsed = parseDocument(rule.schema, readJson(text));
    if (parsed.status === "refused") {
      throw invalid("The command is not complete or outside of a limit", parsed.reasons);
    }
    const { document: body } = parsed;
    const { permissions } = context.get("claims");
    const answer = await runCommand(options, {
      key: key.data,
      request: [context.req.method, context.req.path, text],
      actor,
      action,
      target: { type: target, id },
      reason: body.reason,
      details: rule.describe(body),
      run: async (tx) => rule.run({ tx, id, body, key: key.data, actor, permissions }),
    });
    return respond(context, answer);
  });
}

function respond(context: RequestContext, { result, isRepeated }: CommandAnswer): Response {
  if (isRepeated) context.header("Idempotent-Replay", "true");
  if (result.status === "done") return context.json(result.answer);
  const { httpStatus, code, message, details } = result;
  return context.json(failure(code, message, context.get("requestId"), details), httpStatus);
}

/** `limited` is the only field whose limits the form does not know. */
function describeBlock(
  outcome: Outcome<{ readonly state: "active" | "blocked"; readonly endsAt?: Date | null }>,
  limited: string,
): CommandResult {
  if (outcome.status === "refused") return refuse(outcome.code, limited);
  const { state, endsAt } = outcome;
  return { status: "done", answer: { state, endsAt: endsAt?.toISOString() ?? null } };
}

function refuse(code: string, limited: string): CommandResult {
  if (code === "invalid_request") {
    const message = "This is outside of what is allowed";
    const reasons = [{ field: limited, code: "out_of_range", message }];
    return { status: "refused", httpStatus: 400, code, message, details: { reasons } };
  }
  if (code === "not_found") {
    return { status: "refused", httpStatus: 404, code, message: "This does not exist" };
  }
  return { status: "refused", httpStatus: 409, code, message: "This is not possible any more" };
}

function invalid(message: string, reasons?: readonly unknown[]): Refusal {
  return new Refusal(400, "invalid_request", message, reasons && { details: { reasons } });
}
