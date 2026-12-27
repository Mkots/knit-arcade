import { boundsOf, seasonAfter } from "@knit-arcade/api/rules";

import { endSeason, openAccount, type World } from "./account.ts";
import { achievementsAt } from "./achievements.ts";
import { type Book, createBook } from "./book.ts";
import { chooseWish, playDay, type Player, type Tally, type Tricks } from "./day.ts";
import {
  BETWEEN_PLAYERS,
  ENTRY_BEADS,
  GAMES,
  HABITS,
  PLAYERS_IN_GROUP,
  type Profile,
  PROFILES,
} from "./profiles.ts";
import { createLuck } from "./random.ts";
import { PLATFORM_RULES, type Rules } from "./rules.ts";
import { openTournament, type Tournament } from "./tournament.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_IN_WEEK = 7;
const FIRST_SEASON = "2027-01";

interface Plan {
  readonly seed: number;
  readonly players: number;
  readonly seasons: number;
  readonly rules?: Rules;
  readonly tricks?: Tricks;
  /** Leaves everybody else out. Nobody else changes, because each player has luck of their own. */
  readonly only?: Profile;
}

/** What a player did in a season and had at its end. */
export interface SeasonOfPlayer extends Tally {
  readonly profile: Profile;
  readonly startBeads: number;
  readonly startStitches: number;
  readonly endBeads: number;
  readonly endStitches: number;
  /** The starting balance and the bonus for an address, if they came in this season. */
  readonly granted: number;
  /** Whether the account existed at the start of the season. */
  readonly isOld: boolean;
  readonly xp: number;
  readonly level: number;
  readonly itemsBought: number;
  /** Of the tournaments that ended in this season. */
  readonly entries: number;
  readonly prizes: number;
}

export interface Season {
  readonly id: string;
  readonly players: readonly SeasonOfPlayer[];
  /** What all players together got and paid since the start, by its cause. */
  readonly beads: ReturnType<Book["totals"]>;
}

interface Newcomer {
  readonly number: number;
  readonly profile: Profile;
  /** The day of the simulation on which the player registers. */
  readonly startsOn: number;
}

interface Snapshot {
  readonly beads: number;
  readonly stitches: number;
  readonly granted: number;
  readonly isOld: boolean;
}

interface Resident {
  readonly number: number;
  readonly player: Player;
  before: Snapshot;
  entries: number;
  prizes: number;
}

interface Days {
  readonly seasonId: string;
  readonly count: number;
  readonly startsAt: number;
}

function listSeasons(count: number): Days[] {
  const seasons: Days[] = [];
  let seasonId = FIRST_SEASON;
  for (let left = count; left > 0; left -= 1) {
    const { startsAt, endsAt } = boundsOf(seasonId);
    const days = Math.round((endsAt.getTime() - startsAt.getTime()) / DAY_MS);
    seasons.push({ seasonId, startsAt: startsAt.getTime(), count: days });
    seasonId = seasonAfter(seasonId);
  }
  return seasons;
}

/** Deals the profiles so that each hundred players has exactly their shares, and each group nearly so. */
function listNewcomers({ seed, players, only }: Plan, days: number): Newcomer[] {
  const hundred = PROFILES.flatMap((profile) =>
    Array.from({ length: HABITS[profile].share }, () => profile),
  );
  return Array.from({ length: players }, (_, number) => {
    const profile = hundred[number % hundred.length] ?? "casual";
    const luck = createLuck({ seed, player: number, time: 0, purpose: "start" });
    return { number, profile, startsOn: profile === "new" ? luck.below(days) : 0 };
  }).filter(({ profile }) => only === undefined || profile === only);
}

const createTally = (): Tally => ({ wished: 0, played: 0, activeDays: 0 });

function register(
  world: World,
  { seed, tricks = {} }: Plan,
  { number, profile }: Newcomer,
  { now, isOld }: { readonly now: Date; readonly isOld: boolean },
): Resident {
  const luck = createLuck({ seed, player: number, time: 0, purpose: "character" });
  const account = openAccount(world, `player ${number} of ${seed}`, now);
  const { beads, stitches } = account.wallet;
  return {
    number,
    player: {
      account,
      profile,
      tricks,
      talent: BETWEEN_PLAYERS * luck.normal(),
      favourite: luck.below(GAMES.length),
      tally: createTally(),
      itemsBought: 0,
      wish: chooseWish(luck),
    },
    before: isOld
      ? { beads, stitches, granted: 0, isOld }
      : { beads: 0, stitches: 0, granted: beads, isOld },
    entries: 0,
    prizes: 0,
  };
}

/** Writes down the season of a player, and starts the next one. */
function concludeSeason(resident: Resident): SeasonOfPlayer {
  const { player, before, entries, prizes } = resident;
  const { account, profile, tally, itemsBought } = player;
  const { beads, stitches } = account.wallet;
  const season = {
    ...tally,
    profile,
    startBeads: before.beads,
    startStitches: before.stitches,
    endBeads: beads,
    endStitches: stitches,
    granted: before.granted,
    isOld: before.isOld,
    xp: account.seasonXp,
    level: account.level,
    itemsBought,
    entries,
    prizes,
  };
  endSeason(account);
  player.tally = createTally();
  resident.before = { beads, stitches, granted: 0, isOld: true };
  resident.entries = 0;
  resident.prizes = 0;
  return season;
}

/** The tournaments of all groups, one after the other in weeks that do not care about seasons. */
function createTournaments(world: World, firstDay: number) {
  let open: Tournament[] = [];
  return {
    find: (day: number, number: number): Tournament | undefined => {
      const group = Math.floor(number / PLAYERS_IN_GROUP);
      const week = Math.floor(day / DAYS_IN_WEEK);
      const endsAt = new Date(firstDay + (week + 1) * DAYS_IN_WEEK * DAY_MS);
      open[group] ??= openTournament(world, {
        gameId: GAMES[(group + week) % GAMES.length] ?? GAMES[0],
        endsAt,
      });
      return open[group];
    },
    /** Ends the week if this was its last day. */
    endOf: (day: number, residents: ReadonlyMap<Player, Resident>): void => {
      if (day % DAYS_IN_WEEK !== DAYS_IN_WEEK - 1) return;
      for (const { player, prize } of open.flatMap((tournament) => tournament.end())) {
        const resident = residents.get(player);
        if (resident === undefined) throw new Error("Nobody knows this player");
        resident.entries += ENTRY_BEADS;
        resident.prizes += prize;
      }
      open = [];
    },
  };
}

/** Plays whole seasons with everybody. The same plan gives the same seasons. */
// [impl:platform-quality/fr-017#1]
export function simulate(plan: Plan): Season[] {
  const { seed, rules = PLATFORM_RULES } = plan;
  const book = createBook();
  const world: World = { rules, book, achievementsAt };
  const seasons = listSeasons(plan.seasons);
  const newcomers = listNewcomers(
    plan,
    seasons.reduce((sum, { count }) => sum + count, 0),
  );
  const residents: Resident[] = [];
  const byPlayer = new Map<Player, Resident>();
  const tournaments = createTournaments(world, seasons[0]?.startsAt ?? 0);
  let day = 0;
  return seasons.map(({ seasonId, count, startsAt }) => {
    for (let index = 0; index < count; index += 1, day += 1) {
      const midnight = startsAt + index * DAY_MS;
      for (const newcomer of newcomers) {
        if (newcomer.startsOn !== day) continue;
        const resident = register(world, plan, newcomer, {
          now: new Date(midnight),
          isOld: day === 0,
        });
        residents.push(resident);
        byPlayer.set(resident.player, resident);
      }
      const week = Math.floor(day / DAYS_IN_WEEK);
      for (const { number, player } of residents) {
        const interest = createLuck({ seed, player: number, time: week, purpose: "tournament" });
        playDay({
          world,
          player,
          luck: createLuck({ seed, player: number, time: day, purpose: "day" }),
          startsAt: midnight,
          tournament: tournaments.find(day, number),
          wantsTournament: interest.percent(HABITS[player.profile].tournaments),
        });
      }
      tournaments.endOf(day, byPlayer);
    }
    const players = residents.map(concludeSeason);
    book.check();
    return { id: seasonId, players, beads: book.totals("beads") };
  });
}
