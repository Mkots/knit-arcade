import { type AchievementRule, MAX_IN_SEASON, toDay } from "@knit-arcade/api/rules";
import { describe, expect, it } from "vitest";

import { openAccount, type World } from "./account.ts";
import { achievementsAt } from "./achievements.ts";
import { createBook } from "./book.ts";
import { type OpenTournament, playDay, type Player } from "./day.ts";
import { GAMES, type Profile, PROFILES } from "./profiles.ts";
import { createLuck, type Luck } from "./random.ts";
import { PLATFORM_RULES, type Rules } from "./rules.ts";
import { simulate } from "./season.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const START = Date.parse("2027-01-01T00:00:00.000Z");
const DAYS = 31;

/** The table of the requirement, written down a second time on purpose. */
const TABLE = [
  { profile: "casual", share: 48, active: 43, sessions: 4, stakes: [10, 20], mean: 450, enters: 0 },
  { profile: "regular", share: 30, active: 86, sessions: 10, stakes: [20], mean: 500, enters: 30 },
  { profile: "heavy", share: 10, active: 97, sessions: 40, stakes: [50], mean: 575, enters: 60 },
  {
    profile: "optimizer",
    share: 2,
    active: 100,
    sessions: 40,
    stakes: [100],
    mean: 750,
    enters: 100,
  },
] as const satisfies readonly { readonly profile: Profile; readonly [name: string]: unknown }[];

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function createPlayer(world: World, profile: Profile, change: Partial<Player> = {}): Player {
  return {
    account: openAccount(world, `one ${profile}`, new Date(START)),
    profile,
    tricks: {},
    talent: 0,
    favourite: 0,
    tally: { wished: 0, played: 0, activeDays: 0 },
    itemsBought: 0,
    wish: "epic",
    ...change,
  };
}

const createWorld = (): World => ({ rules: PLATFORM_RULES, book: createBook(), achievementsAt });

/** Neither good nor bad luck: three sessions on every day, each with the mean performance. */
const steady: Luck = {
  uniform: () => 0.5,
  below: () => 0,
  percent: (chance) => chance > 0,
  normal: () => 0,
  poisson: () => 3,
};

const inSeason = (instant: string): readonly AchievementRule[] => achievementsAt(new Date(instant));
const isLimited = ({ period }: AchievementRule): boolean => period.kind !== "permanent";

/** The first day with 9 beads, a used refill and so many stitches. */
const play = (profile: Profile, stitches: number): Player => {
  const world = createWorld();
  const player = createPlayer(world, profile);
  const { account } = player;
  world.book.move(account.wallet, "beads", "stake", 9 - account.wallet.beads);
  if (stitches > 0) world.book.move(account.wallet, "stitches", "quest", stitches);
  account.refilledOn = toDay(new Date(START));
  // Otherwise the calendar would give stitches.
  account.claimed.add(toDay(new Date(START)));
  playDay({
    world,
    player,
    luck: steady,
    startsAt: START,
    tournament: undefined,
    wantsTournament: false,
  });
  world.book.check();
  return player;
};

/** The real rules, which note every session that is settled. */
function recordSessions() {
  const played: { readonly stake: number; readonly performance: number }[] = [];
  let asked: (typeof played)[number] | undefined;
  const rules: Rules = {
    ...PLATFORM_RULES,
    payout: (stake, performance) => {
      asked = { stake, performance };
      return PLATFORM_RULES.payout(stake, performance);
    },
    // A settlement asks for it right after the payout. An optimizer also asks for the payout of what might be, and then for nothing else.
    stitchesOfSpend: (spent, factors) => {
      if (asked !== undefined) played.push(asked);
      asked = undefined;
      return PLATFORM_RULES.stitchesOfSpend(spent, factors);
    },
  };
  return { rules, played };
}

describe("A simulated player", () => {
  // [test:platform-quality/fr-017#1]
  it("follows the shares and habits of the profile", { timeout: 120_000 }, () => {
    const [everybody] = simulate({ seed: 1, players: 100, seasons: 1 });
    const shares = PROFILES.map(
      (profile) => everybody?.players.filter((player) => player.profile === profile).length ?? 0,
    );
    expect(shares.slice(1)).toEqual(TABLE.map(({ share }) => share));
    // The others are new, and all of them came by the last day.
    expect(shares[0]).toBe(10);

    for (const { profile, share, active, sessions, stakes, mean, enters } of TABLE) {
      const { rules, played } = recordSessions();
      const [season] = simulate({
        seed: 1,
        players: profile === "optimizer" ? 5000 : 1000,
        seasons: 1,
        only: profile,
        rules,
      });
      const players = season?.players ?? [];
      expect(players, profile).toHaveLength(share * (profile === "optimizer" ? 50 : 10));
      // A day on which the distribution gives no session does not count as active.
      const activeShare = active * (1 - Math.exp(-sessions));
      expect(average(players.map(({ activeDays }) => (100 * activeDays) / DAYS))).toBeCloseTo(
        activeShare,
        -0.5,
      );
      const wished = average(players.map((player) => player.wished / DAYS));
      expect(wished / ((sessions * active) / 100), profile).toBeCloseTo(1, 1);
      expect(new Set(played.map(({ stake }) => stake)), profile).toContain(Math.max(...stakes));
      expect(played.filter(({ stake }) => stake > Math.max(...stakes))).toEqual([]);
      const performance = average(played.map((each) => each.performance));
      expect(Math.abs(performance - mean), profile).toBeLessThan(25);
      // Four tournaments end in this month, each with an entry of 100 beads.
      const entries = average(players.map((player) => player.entries / 400));
      expect(Math.abs(100 * entries - enters), profile).toBeLessThan(6);
    }
  });

  it("takes each of two usual stakes equally often", () => {
    const { rules, played } = recordSessions();
    simulate({ seed: 1, players: 500, seasons: 1, only: "casual", rules });
    const small = played.filter(({ stake }) => stake === 10).length / played.length;
    expect(small).toBeGreaterThan(0.48);
    expect(small).toBeLessThan(0.54);
  });

  it("learns in the first sessions, if new", () => {
    const world = createWorld();
    const { rules, played } = recordSessions();
    const player = createPlayer(world, "new");
    playDay({
      world: { ...world, rules },
      player,
      luck: { ...steady, poisson: () => 60 },
      startsAt: START,
      tournament: undefined,
      wantsTournament: false,
    });
    const performances = played.map(({ performance }) => performance);
    expect(performances[0]).toBe(350);
    expect(performances[25]).toBe(415);
    expect(performances.slice(50)).toEqual(Array.from({ length: 10 }, () => 480));
  });

  it("prefers one game, and plays the two others equally often", () => {
    const world = createWorld();
    const counts = GAMES.map((gameId) => {
      let attempts = 0;
      const tournament: OpenTournament = {
        gameId,
        enter: () => {},
        attempt: () => {
          attempts += 1;
        },
      };
      const player = createPlayer(world, "regular", { favourite: 1 });
      for (let day = 0; day < 400; day += 1) {
        playDay({
          world,
          player,
          luck: createLuck({ seed: 1, player: 1, time: day, purpose: "day" }),
          startsAt: START + day * DAY_MS,
          tournament,
          wantsTournament: false,
        });
      }
      return (100 * attempts) / player.tally.played;
    });
    for (const [index, expected] of [20, 60, 20].entries()) {
      expect(Math.abs((counts[index] ?? 0) - expected)).toBeLessThan(4);
    }
  });

  it("can earn the first set and as many limited achievements as a season allows", () => {
    const january = inSeason("2027-01-01T00:00:00.000Z");
    const february = inSeason("2027-02-28T23:59:59.999Z");
    expect(january.filter(isLimited)).toHaveLength(MAX_IN_SEASON);
    expect(february.filter(isLimited)).toHaveLength(MAX_IN_SEASON);
    expect(january.filter((rule) => !isLimited(rule))).toHaveLength(5);
    const ids = new Set(january.map(({ id }) => id));
    const isNew = ({ id }: AchievementRule): boolean => !ids.has(id);
    expect(february.filter(isNew).every(({ period }) => period.kind === "window")).toBe(true);
  });

  // [test:platform-quality/fr-017-broke#1]
  it("with 9 beads and a used refill exchanges stitches if regular, and stops if casual", () => {
    expect(play("casual", 5000).tally).toEqual({ wished: 3, played: 0, activeDays: 1 });
    expect(play("casual", 5000).account.wallet).toMatchObject({ beads: 9, stitches: 5000 });
    expect(play("regular", 5000).tally.played).toBe(3);
    expect(play("regular", 0).tally.played).toBe(0);
    // Enough for the smallest stake, and not for the usual one.
    expect(play("regular", 100).tally.played).toBeGreaterThan(0);
  });
});
