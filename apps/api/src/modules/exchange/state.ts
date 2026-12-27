import { type ExchangeQuote, type ExchangeState, itemRaritySchema } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { isPartOpen } from "../../part-state.ts";
import { readExchangeDay, requireRest } from "./daily-limit.ts";
import type { ExchangeOptions } from "./dependencies.ts";
import { tooFewStitches } from "./refusals.ts";
import { beadsFor, DAILY_LIMIT, largestAmount, RATE } from "./rules.ts";

/** What the player sees now. It takes no lock, so only the exchange itself decides. */
export async function readState(
  tx: Transaction,
  { clock, requirePartOpen, balances, prices }: ExchangeOptions,
  accountId: string,
): Promise<ExchangeState> {
  const isOpen = await isPartOpen(() => requirePartOpen(tx, "exchange"));
  const current = await balances(tx, accountId);
  const { remaining, resetsAt } = await readExchangeDay(tx, accountId, clock());
  const largest = largestAmount(current.stitches, remaining);
  const state = judge({ isOpen, remaining, largest });
  return {
    state,
    rate: RATE,
    balances: current,
    limit: { perDay: DAILY_LIMIT, remaining, resetsAt },
    largestAmount: state === "available" ? largest : 0,
    comparison: itemRaritySchema.options.map((rarity) => ({
      rarity,
      stitches: prices[rarity],
      beads: beadsFor(prices[rarity]),
    })),
  };
}

/** The first reason against an exchange, in the order of the contract. */
function judge({
  isOpen,
  remaining,
  largest,
}: {
  readonly isOpen: boolean;
  readonly remaining: number;
  readonly largest: number;
}): ExchangeState["state"] {
  if (!isOpen) return "switched_off";
  if (remaining === 0) return "limit_reached";
  return largest === 0 ? "too_few_stitches" : "available";
}

/** What an exchange of an allowed amount would do now. It is refused for the same reasons, and changes and reserves nothing. */
export async function quoteExchange(
  tx: Transaction,
  { clock, requirePartOpen, balances }: ExchangeOptions,
  { accountId, stitches }: { readonly accountId: string; readonly stitches: number },
): Promise<ExchangeQuote> {
  await requirePartOpen(tx, "exchange");
  requireRest(await readExchangeDay(tx, accountId, clock()), stitches);
  const current = await balances(tx, accountId);
  if (current.stitches < stitches) throw tooFewStitches();
  const beads = beadsFor(stitches);
  return {
    stitches,
    beads,
    balancesAfter: { stitches: current.stitches - stitches, beads: current.beads + beads },
  };
}
