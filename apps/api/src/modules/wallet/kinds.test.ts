import { randomUUID } from "node:crypto";

import { checkProperty } from "@knit-arcade/properties";
import { constantFrom, integer, record, uniqueArray } from "fast-check";
import { describe, expect, it } from "vitest";

import { checkPostings, isKind, type Kind, KINDS, type Posting } from "./kinds.ts";

const player = randomUUID();
const tournament = randomUUID();
const SIDES = ["player", "issuance", "sink", "games", "escrow"] as const;
const CURRENCIES = ["beads", "stitches"] as const;
type Side = (typeof SIDES)[number];
type Currency = (typeof CURRENCIES)[number];

function posting(side: Side, currency: Currency, amount: number, accountId = player): Posting {
  if (side === "player") return { side, currency, amount, accountId };
  if (side === "escrow") return { side, currency, amount, tournamentId: tournament };
  return { side, currency, amount };
}

const move = (currency: Currency, from: Side, to: Side, amount = 10): Posting[] => [
  posting(from, currency, -amount),
  posting(to, currency, amount),
];

const isAccepted = (kind: Kind, postings: readonly Posting[]): boolean => {
  try {
    checkPostings(kind, postings);
    return true;
  } catch (error) {
    expect(error).toMatchObject({ code: "invalid_transaction", kind });
    return false;
  }
};

/** The table of the specification, written down a second time. */
const TABLE: readonly (readonly [string, Currency, Side, Side])[] = [
  ...["starting_grant", "email_bonus", "daily_refill", "level_reward"].map(
    (kind) => [kind, "beads", "issuance", "player"] as const,
  ),
  ...["session_stake", "session_continue"].map(
    (kind) => [kind, "beads", "player", "games"] as const,
  ),
  ...["session_payout", "session_refund", "continue_refund"].map(
    (kind) => [kind, "beads", "games", "player"] as const,
  ),
  ["tournament_entry", "beads", "player", "escrow"],
  ["tournament_prize", "beads", "escrow", "player"],
  ["tournament_refund", "beads", "escrow", "player"],
  ["escrow_forfeit", "beads", "escrow", "sink"],
  ...[
    "loyalty_session",
    "loyalty_activity",
    "loyalty_tournament",
    "loyalty_season_topup",
    "reward_bundle",
    "item_compensation",
  ].map((kind) => [kind, "stitches", "issuance", "player"] as const),
  ["shop_purchase", "stitches", "player", "sink"],
  ["calendar_buyback", "stitches", "player", "sink"],
  ["admin_adjustment", "beads", "issuance", "player"],
  ["admin_adjustment", "beads", "player", "sink"],
  ["admin_adjustment", "stitches", "issuance", "player"],
  ["admin_adjustment", "stitches", "player", "sink"],
  ["account_closure", "beads", "player", "sink"],
  ["account_closure", "stitches", "player", "sink"],
];
const exchange = [
  ...move("stitches", "player", "sink", 40),
  ...move("beads", "issuance", "player"),
];

// [test:wallet/fr-005#1]
describe("A kind with the wrong currency, direction or side, or with two players, is refused", () => {
  it("accepts exactly the movements of the list", () => {
    const listed = new Set(TABLE.map((line) => line.join(" ")));
    const kinds = Object.keys(KINDS).filter(isKind);
    expect(new Set([...TABLE.map(([kind]) => kind), "exchange"])).toEqual(new Set(kinds));
    const accepted = kinds.flatMap((kind) =>
      CURRENCIES.flatMap((currency) =>
        SIDES.flatMap((from) =>
          SIDES.filter((to) => isAccepted(kind, move(currency, from, to))).map((to) =>
            [kind, currency, from, to].join(" "),
          ),
        ),
      ),
    );
    expect(new Set(accepted)).toEqual(listed);
  });

  it("accepts both currencies only for an exchange and for a closed wallet", () => {
    expect(isAccepted("exchange", exchange)).toBe(true);
    expect(isAccepted("exchange", exchange.slice(0, 2))).toBe(false);
    const backwards = [
      ...move("beads", "player", "sink"),
      ...move("stitches", "issuance", "player"),
    ];
    expect(isAccepted("exchange", backwards)).toBe(false);
    const both = [...move("beads", "player", "sink"), ...move("stitches", "player", "sink")];
    expect(isAccepted("account_closure", both)).toBe(true);
    expect(isAccepted("admin_adjustment", both)).toBe(false);
  });

  it("never concerns two players", () => {
    const other = randomUUID();
    const gift = [posting("player", "beads", -10), posting("player", "beads", 10, other)];
    for (const kind of Object.keys(KINDS).filter(isKind))
      expect(isAccepted(kind, gift)).toBe(false);
    const swapped = [...exchange.slice(0, 3), posting("player", "beads", 10, other)];
    expect(isAccepted("exchange", swapped)).toBe(false);
  });

  it("holds for generated postings", async () => {
    const postings = uniqueArray(
      record({
        side: constantFrom(...SIDES),
        currency: constantFrom(...CURRENCIES),
        amount: integer({ min: -3, max: 3 }),
      }),
      { maxLength: 4, selector: ({ side, currency }) => `${side} ${currency}` },
    );
    const arbitrary = record({
      kind: constantFrom(...Object.keys(KINDS).filter(isKind)),
      postings,
    });
    await checkProperty("only complete movements pass", { arbitrary, cases: 2000 }, (value) => {
      const list = value.postings.map(({ side, currency, amount }) =>
        posting(side, currency, amount),
      );
      if (!isAccepted(value.kind, list)) return;
      for (const currency of new Set(list.map((each) => each.currency))) {
        const amounts = list.filter((each) => each.currency === currency);
        expect(amounts).toHaveLength(2);
        expect(amounts.reduce((sum, { amount }) => sum + amount, 0)).toBe(0);
        expect(amounts.map(({ amount }) => amount)).not.toContain(0);
      }
    });
  });

  it.each([
    ["no posting", []],
    ["one side", [posting("player", "beads", -10)]],
    ["an amount of 0", move("beads", "player", "games", 0)],
    ["half a bead", move("beads", "player", "games", 0.5)],
    ["too many beads", move("beads", "player", "games", Number.MAX_SAFE_INTEGER + 1)],
    ["different amounts", [posting("player", "beads", -10), posting("games", "beads", 11)]],
  ])("refuses a stake with %s", (_, postings) => {
    expect(isAccepted("session_stake", postings)).toBe(false);
  });
});
