import type { Currency } from "@knit-arcade/contracts";

import { LedgerDefect } from "./errors.ts";

type Side = "player" | "issuance" | "sink" | "games" | "escrow";

/** One way that value takes: the first side loses what the second one gets. */
interface Flow {
  readonly currency: Currency;
  readonly from: Side;
  readonly to: Side;
}

interface KindRule {
  readonly flows: readonly Flow[];
  /** How many of the flows one transaction has: each of them, exactly one, or at least one. */
  readonly takes: "all" | "one" | "some";
  /** Only the wallet itself posts it. */
  readonly isInternal: boolean;
}

const flow = (currency: Currency, from: Side, to: Side): Flow => ({ currency, from, to });

function kind(flows: Flow | readonly Flow[], change: Partial<KindRule> = {}): KindRule {
  return { flows: [flows].flat(), takes: "all", isInternal: false, ...change };
}

const issuedBeads = flow("beads", "issuance", "player");
const issuedStitches = flow("stitches", "issuance", "player");
const spentStitches = flow("stitches", "player", "sink");
const spentBeads = flow("beads", "player", "sink");
const paidForPlay = flow("beads", "player", "games");
const wonByPlay = flow("beads", "games", "player");
const paidFromEscrow = flow("beads", "escrow", "player");

/** Every kind of transaction, with its currency, its direction and its other side. There are no others. */
export const KINDS = {
  starting_grant: kind(issuedBeads, { isInternal: true }),
  email_bonus: kind(issuedBeads, { isInternal: true }),
  daily_refill: kind(issuedBeads, { isInternal: true }),
  level_reward: kind(issuedBeads),
  session_stake: kind(paidForPlay),
  session_continue: kind(paidForPlay),
  session_payout: kind(wonByPlay),
  session_refund: kind(wonByPlay),
  continue_refund: kind(wonByPlay),
  tournament_entry: kind(flow("beads", "player", "escrow")),
  tournament_prize: kind(paidFromEscrow),
  tournament_refund: kind(paidFromEscrow),
  escrow_forfeit: kind(flow("beads", "escrow", "sink")),
  loyalty_session: kind(issuedStitches),
  loyalty_activity: kind(issuedStitches),
  loyalty_tournament: kind(issuedStitches),
  loyalty_season_topup: kind(issuedStitches),
  reward_bundle: kind(issuedStitches),
  item_compensation: kind(issuedStitches),
  shop_purchase: kind(spentStitches),
  calendar_buyback: kind(spentStitches),
  exchange: kind([spentStitches, issuedBeads]),
  admin_adjustment: kind([issuedBeads, issuedStitches, spentBeads, spentStitches], {
    takes: "one",
    isInternal: true,
  }),
  account_closure: kind([spentBeads, spentStitches], { takes: "some", isInternal: true }),
} as const satisfies Record<string, KindRule>;

export type Kind = keyof typeof KINDS;

type InternalKind =
  | "starting_grant"
  | "email_bonus"
  | "daily_refill"
  | "admin_adjustment"
  | "account_closure";

/** The kinds that other modules may post. */
export type PostableKind = Exclude<Kind, InternalKind>;

export function isKind(value: string): value is Kind {
  return Object.hasOwn(KINDS, value);
}

/** One side of a movement. A positive amount increases it. */
export type Posting = { readonly currency: Currency; readonly amount: number } & (
  | { readonly side: "player"; readonly accountId: string }
  | { readonly side: "escrow"; readonly tournamentId: string }
  | { readonly side: "issuance" | "sink" | "games" }
);

/** Refuses postings that do not have the shape of their kind, whatever the database would say. */
// [impl:wallet/fr-005#1]
export function checkPostings(name: Kind, postings: readonly Posting[]): void {
  const rule: KindRule = KINDS[name];
  const currencies = [...new Set(postings.map(({ currency }) => currency))];
  const flows = currencies.map((currency) =>
    readFlow(
      name,
      postings.filter((posting) => posting.currency === currency),
    ),
  );
  const isKnown = flows.every(({ currency, from, to }) =>
    rule.flows.some((each) => each.currency === currency && each.from === from && each.to === to),
  );
  const isComplete = {
    all: flows.length === rule.flows.length,
    one: flows.length === 1,
    some: flows.length > 0,
  }[rule.takes];
  if (!isKnown || !isComplete) {
    throw new LedgerDefect("invalid_transaction", name, "The postings do not fit to the kind");
  }
  const players = postings.flatMap((posting) =>
    posting.side === "player" ? [posting.accountId.toLowerCase()] : [],
  );
  if (new Set(players).size > 1) {
    throw new LedgerDefect("invalid_transaction", name, "A transaction concerns one player");
  }
}

/** Both sides of the movement of one currency, which have to cancel each other out. */
// [impl:wallet/fr-003#1]
function readFlow(name: Kind, postings: readonly Posting[]): Flow {
  const [first, second, ...others] = postings;
  const areWhole = postings.every(({ amount }) => Number.isSafeInteger(amount) && amount !== 0);
  if (first === undefined || second === undefined || others.length > 0 || !areWhole) {
    throw new LedgerDefect("invalid_transaction", name, "A movement has two sides and an amount");
  }
  if (first.amount + second.amount !== 0) {
    throw new LedgerDefect("invalid_transaction", name, "The amounts do not add up to 0");
  }
  const [from, to] = first.amount < 0 ? [first, second] : [second, first];
  return flow(first.currency, from.side, to.side);
}
