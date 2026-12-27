import type { WalletHistory } from "@knit-arcade/contracts";
import { walletHistorySchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  describeExchange,
  describePayout,
  describeStake,
  describeStitches,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

let platform: TestWallet;
/** Whether the module of the games can say what they are called. */
let isNamed = true;

beforeAll(async () => {
  platform = await startWallet({
    names: {
      game: (_, ids) => {
        if (!isNamed) return Promise.reject(new Error("The catalog fails"));
        const names = { "meteor-rush": { en: "Meteor Rush", de: "Meteorenrausch" } };
        return Promise.resolve(
          new Map(Object.entries(names).filter(([gameId]) => ids.includes(gameId))),
        );
      },
      item: (_, ids) => Promise.resolve(new Map(ids.map((id) => [id, { en: "Woolly Hat" }]))),
    },
  });
});
afterAll(() => platform[Symbol.asyncDispose]());

async function readPage(
  player: string,
  query: Record<string, string> = {},
): Promise<WalletHistory> {
  const path = `/v1/wallet/transactions?${new URLSearchParams(query).toString()}`;
  const { status, body } = await platform.request("GET", path, { player });
  expect(status).toBe(200);
  return walletHistorySchema.parse(body);
}

/** Every page after each other, as the button for more asks for them. */
async function readPages(player: string, query: Record<string, string> = {}) {
  const pages: WalletHistory[] = [];
  let cursor: string | null = null;
  do {
    const page = await readPage(player, { ...query, ...(cursor !== null && { cursor }) });
    pages.push(page);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return pages;
}

const readAmounts = (pages: readonly WalletHistory[]) =>
  pages.flatMap(({ items }) => items.flatMap(({ amounts }) => amounts.map(({ amount }) => amount)));

// [test:wallet/fr-013#1]
describe("45 transactions of a player", () => {
  let player: string;
  beforeAll(async () => {
    player = await platform.createPlayer();
    const other = await platform.createPlayer();
    for (let round = 1; round <= 10; round += 1) {
      await platform.post(describeStake(player, round));
      await platform.post(describePayout(player, 100 + round));
      await platform.post(describeStitches(player, 200 + round));
      await platform.post(describeStitches(other, 9000 + round));
      await platform.post(describeExchange(player, { stitches: 50, beads: 5 }));
    }
    for (let round = 1; round <= 4; round += 1) await platform.post(describeStake(player, round));
  });

  it("are read in pages of 20, the newest first, and never those of another player", async () => {
    const pages = await readPages(player);
    expect(pages.map(({ items }) => items.length)).toEqual([20, 20, 5]);
    const items = pages.flatMap((page) => page.items);
    expect(new Set(items.map(({ id }) => id)).size).toBe(45);
    const kinds = items.map(({ kind }) => kind);
    expect(kinds.slice(0, 5)).toEqual([...Array(4).fill("session_stake"), "exchange"]);
    expect(kinds.at(-1)).toBe("starting_grant");
    expect(Math.max(...readAmounts(pages))).toBe(1000);
    expect(items[4]?.amounts).toEqual([
      { currency: "beads", amount: 5, balanceAfter: 2050 },
      { currency: "stitches", amount: -50, balanceAfter: 1555 },
    ]);
  });

  it.each([
    // The starting balance, 24 sessions and payouts, and 10 exchanges.
    ["beads", [20, 15]],
    ["stitches", [20]],
  ])("are limited to %s", async (currency, sizes) => {
    const pages = await readPages(player, { currency });
    expect(pages.map(({ items }) => items.length)).toEqual(sizes);
    const amounts = pages.flatMap(({ items }) => items.map((item) => item.amounts));
    expect(amounts.every((each) => each.length === 1 && each[0]?.currency === currency)).toBe(true);
  });

  it("are refused to a guest, and for a currency or a cursor that does not exist", async () => {
    expect(await platform.request("GET", "/v1/wallet/transactions")).toMatchObject({
      status: 401,
      body: { error: { code: "sign_in_required" } },
    });
    for (const query of ["currency=euros", "cursor=0", "cursor=-1", "cursor=x", "cursor=1e3"]) {
      expect(
        await platform.request("GET", `/v1/wallet/transactions?${query}`, { player }),
      ).toMatchObject({ status: 400, body: { error: { code: "invalid_request" } } });
    }
  });
});

// [test:wallet/fr-013-empty#1]
it("answers an empty page if no transaction has the currency of the filter", async () => {
  const player = await platform.createPlayer();
  expect(await readPage(player, { currency: "stitches" })).toEqual({ items: [], nextCursor: null });
});

// [test:wallet/fr-013-paging#1]
it("neither repeats nor misses a transaction if new ones arrive between two pages", async () => {
  const player = await platform.createPlayer();
  // With exactly 20 more, the last page is full, and there is none after it.
  for (let amount = 1; amount <= 39; amount += 1) {
    await platform.post(describePayout(player, amount));
  }
  const first = await readPage(player);
  await platform.post(describePayout(player, 500));
  await platform.post(describePayout(player, 501));
  const second = await readPage(player, { cursor: first.nextCursor ?? "" });
  expect(second.nextCursor).toBeNull();
  const expected = Array.from({ length: 39 }, (_, index) => 39 - index);
  expect(readAmounts([first, second])).toEqual([...expected, 1000]);
  expect(readAmounts([await readPage(player)]).slice(0, 2)).toEqual([501, 500]);
});

const nameOf = async (player: string, locale?: string) => {
  const { items } = await readPage(player, locale === undefined ? {} : { locale });
  return items.map(({ subject }) => subject?.name);
};

// [test:wallet/fr-014-language#1]
describe("The name of what a transaction is about", () => {
  it("follows the language of the page, and is English without a translation or for an unknown language", async () => {
    const player = await platform.createPlayer();
    await platform.post(describePayout(player, 5));
    await platform.post(describeStitches(player, 40));
    await platform.post({
      key: `item:${player}`,
      kind: "shop_purchase",
      reference: { type: "item", id: "woolly-hat" },
      postings: [
        { side: "player", accountId: player, currency: "stitches", amount: -40 },
        { side: "sink", currency: "stitches", amount: 40 },
      ],
    });
    expect(await nameOf(player, "de")).toEqual([
      "Woolly Hat",
      undefined,
      "Meteorenrausch",
      undefined,
    ]);
    const english = ["Woolly Hat", undefined, "Meteor Rush", undefined];
    for (const locale of [undefined, "en", "tlh", "constructor"]) {
      expect(await nameOf(player, locale)).toEqual(english);
    }
  });

  it("is missing if nobody knows it, and never costs the history", async () => {
    const player = await platform.createPlayer();
    const { reference, ...entry } = describePayout(player, 5);
    await platform.post({
      ...entry,
      reference: { type: "game_session", id: reference.id, gameId: "gone" },
    });
    await platform.post(describePayout(player, 6));
    expect(await nameOf(player)).toEqual(["Meteor Rush", null, undefined]);
    isNamed = false;
    try {
      expect(await nameOf(player)).toEqual([null, null, undefined]);
    } finally {
      isNamed = true;
    }
    expect(platform.logs()).toContain("the names for a history cannot be read");
  });
});
