import { Refusal } from "../../refusal.ts";

/** Lets the log have a line for it, without any balance. */
const logged = { kind: "exchange" };

export const wrongAmount = (): Refusal =>
  new Refusal(400, "invalid_request", "The amount has to be a multiple of 100 stitches", {
    details: { reasons: ["step"] },
    logged,
  });

export const otherContent = (): Refusal =>
  new Refusal(409, "idempotency_conflict", "The key was used with another amount", { logged });

export const outdatedQuote = (beads: number): Refusal =>
  new Refusal(409, "quote_outdated", "The rate is another one now", { details: { beads }, logged });

export const limitReached = (details: {
  readonly remaining: number;
  readonly resetsAt: string;
}): Refusal =>
  new Refusal(
    409,
    "exchange_limit_reached",
    `${details.remaining} stitches are left today`,
    // Only what the contract names, whatever else the caller knows about the day.
    { details: { remaining: details.remaining, resetsAt: details.resetsAt }, logged },
  );

export const tooFewStitches = (): Refusal =>
  new Refusal(409, "insufficient_balance", "The balance does not cover the exchange", { logged });
