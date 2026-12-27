import { DAILY_LIMIT, seasonOf, toDay } from "@knit-arcade/api/rules";
import { ITEM_PRICES } from "@knit-arcade/api/shop";
import type { Stake } from "@knit-arcade/contracts";
import {
  type Account,
  buyBackDay,
  buyItem,
  claimDay,
  endSeason,
  exchangeStitches,
  openAccount,
  type PaidSession,
  payContinue,
  payStake,
  refundStake,
  settleSession,
  takeRefill,
  type World,
} from "@knit-arcade/simulation/account";
import { achievementsAt } from "@knit-arcade/simulation/achievements";
import { createBook } from "@knit-arcade/simulation/book";
import { PLATFORM_RULES } from "@knit-arcade/simulation/rules";
import { afterAll, beforeAll, expect, it } from "vitest";

import { describeBooster, startAgreement } from "./agreement-fixture.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** So late in a season that the days go on into the next one, and end after its time-limited achievements. */
const FIRST_DAY = Date.parse("2027-01-20T10:00:00.000Z");
const DAYS = 35;
const STAKES: readonly Stake[] = [10, 20, 50, 100];
const GAMES = ["meteor-rush", "memory-grid", "dungeon-run"];

let platform: Awaited<ReturnType<typeof startAgreement>>;
beforeAll(async () => {
  // Those of the first season have started when the player comes.
  const rules = achievementsAt(new Date("2027-02-01T00:00:00.000Z"));
  platform = await startAgreement(rules);
});
afterAll(() => platform[Symbol.asyncDispose]());

/** What the simulation says about a player, in the form in which the platform is read. */
function describeAccount({ wallet, items, boosters, seasonXp, level }: Account, now: Date) {
  return {
    beads: wallet.beads,
    stitches: wallet.stitches,
    xp: seasonXp,
    level,
    items: [...items].toSorted(),
    boosters: (["xp", "loyalty"] as const)
      .flatMap((kind) =>
        boosters[kind]
          .filter(({ endsAt }) => endsAt > now)
          .map(({ startsAt, endsAt }) => describeBooster(kind, startsAt, endsAt)),
      )
      .toSorted(),
  };
}

/** One player who does the same in both worlds. Each step is a decision that looks only at the simulation. */
function createScript(world: World, account: Account) {
  const { id: player, wallet } = account;
  const { clock, send } = platform;
  let played = 0;

  const play = async (stake: Stake, performance: number, wished = 0): Promise<void> => {
    const chargedAt = clock();
    const settledAt = new Date(chargedAt.getTime() + MINUTE_MS / 2);
    const gameId = GAMES[(played * 5 + Math.trunc(played / 7)) % GAMES.length] ?? "meteor-rush";
    played += 1;
    payStake(world, account, stake);
    let continues = 0;
    while (continues < wished && wallet.beads >= stake) {
      payContinue(world, account, stake);
      continues += 1;
    }
    const session: PaidSession = { gameId, stake, continues, performance, chargedAt, settledAt };
    settleSession(world, account, session);
    await platform.play(player, session);
    clock.moveBy(MINUTE_MS);
  };

  return {
    claim: async (): Promise<void> => {
      const day = toDay(clock());
      claimDay(world, account, day, clock());
      await send(player, `/v1/calendar/${day}/claim`);
    },
    buyBack: async (day: string): Promise<void> => {
      expect(buyBackDay(world, account, day, clock())).toBe(true);
      await send(player, `/v1/calendar/${day}/buy-back`);
    },
    /** A few sessions with all stakes, games, results and continues. */
    playSome: async (day: number): Promise<void> => {
      for (let index = 0; index < 2 + (day % 5); index += 1) {
        const wanted = STAKES[(day + index) % STAKES.length] ?? 10;
        const stake = STAKES.findLast((each) => each <= Math.min(wanted, wallet.beads));
        if (stake === undefined) return;
        await play(stake, (day * 137 + index * 311) % 1001, index % 3);
      }
    },
    fail: async (stake: Stake): Promise<void> => {
      payStake(world, account, stake);
      refundStake(world, account, stake);
      await platform.payAndCancel(player, stake);
      clock.moveBy(MINUTE_MS);
    },
    /** Takes the refill if hardly anything is left, so that the day can begin with a stake. */
    refillIfEmpty: async (): Promise<void> => {
      if (takeRefill(world, account, clock())) await send(player, "/v1/wallet/refill");
    },
    /** Loses everything, and takes the refill. */
    loseAll: async (): Promise<void> => {
      for (;;) {
        const stake = STAKES.findLast((each) => each <= wallet.beads);
        if (stake === undefined) break;
        await play(stake, 0);
      }
      expect(takeRefill(world, account, clock())).toBe(true);
      await send(player, "/v1/wallet/refill");
    },
    exchange: async (): Promise<void> => {
      const before = { ...wallet };
      exchangeStitches(world, account, DAILY_LIMIT, clock());
      const stitches = before.stitches - wallet.stitches;
      if (stitches === 0) return;
      await send(player, "/v1/exchange", { stitches, beads: wallet.beads - before.beads });
    },
    buyAvatar: async (): Promise<void> => {
      const price = ITEM_PRICES.common;
      if (account.items.has(platform.avatar) || wallet.stitches < price) return;
      buyItem(world, account, platform.avatar, price);
      await send(player, `/v1/shop/${platform.avatar}/purchase`, { price });
    },
  };
}

/** Every day has sessions, and some have more: a missed day of the calendar, a failure, the refill, the shop or the exchange. */
async function playDay(script: ReturnType<typeof createScript>, day: number): Promise<void> {
  const isMissed = day % 6 === 2;
  if (!isMissed) await script.claim();
  if (day === 9) await script.buyBack(toDay(new Date(FIRST_DAY + 8 * DAY_MS)));
  await script.refillIfEmpty();
  if (day % 5 === 0) await script.fail(10);
  if (day === 4) await script.loseAll();
  await script.playSome(day);
  if (day === 12) await script.buyAvatar();
  if (day % 7 === 6) await script.exchange();
}

// Without tournaments, because they need others who play against this player.
// [test:platform-quality/fr-018#1]
it(
  "A scripted player has the same values in the simulation and on the platform",
  { timeout: 600_000 },
  async () => {
    const { clock } = platform;
    clock.moveTo(new Date(FIRST_DAY));
    const world: World = { rules: PLATFORM_RULES, book: createBook(), achievementsAt };
    const account = openAccount(world, await platform.register(), clock());
    const script = createScript(world, account);
    let season = seasonOf(clock());
    const levels: number[] = [];

    for (let day = 0; day < DAYS; day += 1) {
      clock.moveTo(new Date(FIRST_DAY + day * DAY_MS));
      if (seasonOf(clock()) !== season) {
        levels.push(account.level);
        await platform.changeSeason(account.id, season);
        endSeason(account);
        season = seasonOf(clock());
      }
      await playDay(script, day);
      const expected = describeAccount(account, clock());
      expect(await platform.read(account.id), `day ${day + 1}`).toEqual(expected);
    }

    world.book.check();
    // The days were not empty: levels, items, boosters and every way to get or lose value happened.
    levels.push(account.level);
    expect(Math.min(...levels)).toBeGreaterThan(5);
    expect(account.items).toContain(platform.avatar);
    expect(account.items.size).toBeGreaterThan(1);
    const causes = new Set([
      ...world.book.totals("beads").keys(),
      ...world.book.totals("stitches").keys(),
    ]);
    expect([...causes].toSorted()).toEqual(
      [
        "start",
        "address",
        "stake",
        "continue",
        "refund",
        "payout",
        "refill",
        "spend",
        "active day",
        "level",
        "quest",
        "achievement",
        "calendar",
        "buying back",
        "compensation",
        "exchange",
        "shop",
      ].toSorted(),
    );
  },
);
