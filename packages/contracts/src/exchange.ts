import { z } from "zod";

import { itemRaritySchema } from "./shop.ts";

const amountsSchema = z.object({
  stitches: z.int().nonnegative(),
  beads: z.int().nonnegative(),
});

/** Whether the player can exchange anything now, and otherwise the first reason against it. */
const exchangeAvailabilitySchema = z.enum([
  "available",
  "switched_off",
  "limit_reached",
  "too_few_stitches",
]);

/** The answer of `GET /v1/exchange`. */
export const exchangeStateSchema = z.object({
  state: exchangeAvailabilitySchema,
  /** One step: the smallest amount, and what it gives. */
  rate: amountsSchema,
  balances: amountsSchema,
  limit: z.object({
    perDay: z.int().positive(),
    remaining: z.int().nonnegative(),
    resetsAt: z.iso.datetime({ precision: 3 }),
  }),
  /** In stitches. 0 if nothing can be exchanged. */
  largestAmount: z.int().nonnegative(),
  /** The price of each rarity in the shop, and the beads for the same stitches. */
  comparison: z.array(amountsSchema.extend({ rarity: itemRaritySchema })),
});

/** The answer of `GET /v1/exchange/quote`. It reserves nothing. */
export const exchangeQuoteSchema = amountsSchema.extend({ balancesAfter: amountsSchema });

/** What the player confirmed. The platform decides which amounts are possible. */
export const exchangeRequestSchema = z.object({ stitches: z.number(), beads: z.int() });

/** The answer of `POST /v1/exchange`, with the balances right after the exchange. */
export const exchangeSchema = exchangeQuoteSchema.extend({ transactionId: z.uuid() });

/** `details` of `quote_outdated`: the beads by the rate in force. */
export const quoteOutdatedDetailsSchema = z.object({ beads: z.int().positive() });
/** `details` of `exchange_limit_reached`. */
export const exchangeLimitDetailsSchema = exchangeStateSchema.shape.limit.omit({ perDay: true });

export type ExchangeState = z.infer<typeof exchangeStateSchema>;
export type ExchangeQuote = z.infer<typeof exchangeQuoteSchema>;
export type Exchange = z.infer<typeof exchangeSchema>;
