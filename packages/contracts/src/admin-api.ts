import { z } from "zod";

const instantSchema = z.iso.datetime();
const accountStateSchema = z.enum(["active", "blocked", "deleted"]);
const currencySchema = z.enum(["beads", "stitches"]);
const pageOf = <Entry extends z.ZodType>(entry: Entry) =>
  z.object({ entries: z.array(entry), next: z.string().nullable() });

/** Why an administrator does something. */
export const commandReasonSchema = z.string().trim().min(10).max(500);

/** The value is looked up as a whole. There is no search for a part of it. */
export const playerSearchSchema = z.discriminatedUnion("by", [
  z.strictObject({ by: z.literal("nickname"), value: z.string().min(1).max(100) }),
  z.strictObject({ by: z.literal("email"), value: z.string().min(1).max(254) }),
  z.strictObject({ by: z.literal("accountId"), value: z.uuid() }),
]);

export const foundPlayerSchema = z.object({
  accountId: z.uuid(),
  nickname: z.string().nullable(),
  registeredAt: instantSchema.nullable(),
  state: accountStateSchema,
  block: z
    .object({ since: instantSchema, endsAt: instantSchema.nullable(), reason: z.string() })
    .nullable(),
  /** Left out without the permission `players.email`. */
  email: z.object({ address: z.string(), confirmed: z.boolean() }).nullable().optional(),
  /** Left out without the permission `wallets.read`. */
  balances: z.object({ beads: z.int(), stitches: z.int() }).optional(),
  /** Left out for a deleted account. */
  level: z.int().optional(),
});

export const adminTransactionsSchema = pageOf(
  z.object({
    id: z.uuid(),
    kind: z.string(),
    key: z.string(),
    at: instantSchema,
    currency: currencySchema,
    amount: z.int(),
    balanceAfter: z.int(),
    reference: z.object({ type: z.string(), id: z.string() }),
    administratorId: z.uuid().nullable(),
    reason: z.string().nullable(),
  }),
);

export const adminSessionsSchema = pageOf(
  z.object({
    id: z.uuid(),
    gameId: z.string(),
    tournamentId: z.uuid().nullable(),
    state: z.string(),
    stake: z.int(),
    continuesPaid: z.int(),
    continuesApplied: z.int().nullable(),
    chargedAt: instantSchema,
    startedAt: instantSchema.nullable(),
    endedAt: instantSchema.nullable(),
    outcome: z.string().nullable(),
    score: z.int().nullable(),
    performance: z.int().nullable(),
    payout: z.int().nullable(),
    refund: z.int().nullable(),
    failure: z.string().nullable(),
  }),
);

/** What the audit of the platform records. */
export const auditActionSchema = z.enum([
  "definition.publish",
  "definition.withdraw",
  "preview.create",
  "player.search",
  "player.block",
  "player.unblock",
  "wallet.adjust",
  "wallet.read",
  "sessions.read",
  "tournament.cancel",
  "switch.change",
]);

export const auditPageSchema = pageOf(
  z.object({
    id: z.uuid(),
    at: instantSchema,
    administrator: z.object({ id: z.uuid(), name: z.string() }),
    action: auditActionSchema,
    target: z.object({ type: z.string(), id: z.string().nullable() }),
    reason: z.string().nullable(),
    /** Only there if the deletion of the account erased the reason. */
    reasonErased: z.literal(true).optional(),
    result: z.string(),
    details: z.record(z.string(), z.json()),
  }),
);

export const blockRequestSchema = z.strictObject({
  reason: commandReasonSchema,
  endsAt: instantSchema.nullable(),
});
export const blockAnswerSchema = z.object({
  state: accountStateSchema,
  endsAt: instantSchema.nullable(),
});

/** The body of a command that needs nothing but its reason: lifting a block, or cancelling a tournament. */
export const reasonRequestSchema = z.strictObject({ reason: commandReasonSchema });

export const adjustmentRequestSchema = z.strictObject({
  currency: currencySchema,
  amount: z.int().refine((amount) => amount !== 0, "Must not be 0"),
  reason: commandReasonSchema,
});
export const adjustmentAnswerSchema = z.object({
  transactionId: z.uuid(),
  currency: currencySchema,
  balanceAfter: z.int(),
});

export const tournamentCancelledSchema = z.object({
  state: z.literal("cancelled"),
  returnedEntries: z.int(),
});

export const arcadePartSchema = z.enum([
  "registration",
  "paid_sessions",
  "tournament_entries",
  "shop",
  "exchange",
]);
export const partStateSchema = z.object({
  part: arcadePartSchema,
  open: z.boolean(),
  changedAt: instantSchema.nullable(),
  reason: z.string().nullable(),
});
export const switchesSchema = z.object({ parts: z.array(partStateSchema) });
export const switchRequestSchema = z.strictObject({
  open: z.boolean(),
  reason: commandReasonSchema,
});

export type AuditAction = z.infer<typeof auditActionSchema>;
export type ArcadePart = z.infer<typeof arcadePartSchema>;
export type AuditPage = z.infer<typeof auditPageSchema>;
export type FoundPlayer = z.infer<typeof foundPlayerSchema>;
export type PartState = z.infer<typeof partStateSchema>;
export type PlayerSearch = z.infer<typeof playerSearchSchema>;
