import { z } from "zod";

const instantSchema = z.iso.datetime({ precision: 3 });

export const currencySchema = z.enum(["beads", "stitches"]);

/** Whether a player may ask for the refill now, and otherwise the first reason against it. */
export const refillStateSchema = z.enum([
  "available",
  "used_today",
  "open_session",
  "balance_sufficient",
]);

export const walletSchema = z.object({
  beads: z.int(),
  stitches: z.int(),
  refill: z.object({
    state: refillStateSchema,
    belowBeads: z.int(),
    fillsUpTo: z.int(),
    /** The start of the next day in UTC, if the refill of today was used. */
    nextAt: instantSchema.nullable(),
  }),
});

export const refillAnswerSchema = z.object({
  added: z.int(),
  beads: z.int(),
  transactionId: z.uuid(),
});

/** `details` of `refill_used_today`. */
export const refillUsedDetailsSchema = z.object({ nextAt: instantSchema });

export const walletEntrySchema = z.object({
  id: z.uuid(),
  /** A stable code. A reader shows one that it does not know as another change. */
  kind: z.string(),
  createdAt: instantSchema,
  amounts: z
    .array(z.object({ currency: currencySchema, amount: z.int(), balanceAfter: z.int() }))
    .min(1),
  subject: z
    .object({
      type: z.enum(["game", "tournament", "item"]),
      id: z.string(),
      name: z.string().nullable(),
    })
    .nullable(),
});

export const walletHistorySchema = z.object({
  items: z.array(walletEntrySchema),
  nextCursor: z.string().nullable(),
});

export type Currency = z.infer<typeof currencySchema>;
export type RefillState = z.infer<typeof refillStateSchema>;
export type Wallet = z.infer<typeof walletSchema>;
export type RefillAnswer = z.infer<typeof refillAnswerSchema>;
export type WalletEntry = z.infer<typeof walletEntrySchema>;
export type WalletHistory = z.infer<typeof walletHistorySchema>;
