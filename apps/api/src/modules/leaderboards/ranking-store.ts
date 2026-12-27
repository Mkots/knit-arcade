import { z } from "zod";

import { withinTime } from "../../within-time.ts";
import type { Standing } from "./season-order.ts";

/** The client repeats a command on a new connection, which can be as silent as the one before. */
const TIMEOUT_MS = 3000;

/** One stored ranking of a season. A rebuild starts another one, so an unfinished one is never read. */
export interface Generation {
  readonly seasonId: string;
  readonly id: string;
}

/** An account with what it has now, or without anything if it has no place. */
interface Change {
  readonly accountId: string;
  readonly standing: Pick<Standing, "xp" | "xpReachedAt"> | undefined;
}

export interface PlacedPlayer extends Pick<Standing, "accountId" | "xp"> {
  readonly place: number;
}

interface StoredRanking {
  readonly first: readonly PlacedPlayer[];
  /** Nothing without a place. */
  readonly ownPlace: number | undefined;
  /** The players around the own place, if it is behind the first ones. */
  readonly neighbours: readonly PlacedPlayer[];
}

interface Question {
  /** The number of places from the first one on. */
  readonly places: number;
  readonly accountId: string | undefined;
}

/** Each function returns `undefined` or `false` if the ranking lost a part, and rejects if the store does not answer. */
interface RankingStore {
  begin(generation: Generation): Promise<void>;
  apply(generation: Generation, changes: readonly Change[]): Promise<boolean>;
  /** The number of players. */
  check(generation: Generation): Promise<number | undefined>;
  read(generation: Generation, question: Question): Promise<StoredRanking | undefined>;
  drop(generation: Generation): Promise<void>;
}

/** Players of one command, so that it does not hold up others for long. */
const CHANGES_AT_ONCE = 1000;
/** So that nothing stays of a process that has ended. */
const LIFETIME_MS = 40 * 24 * 60 * 60 * 1000;
/** Milliseconds of every instant from 2001 to 2286. */
const INSTANT_DIGITS = 13;

/**
 * The store may evict each key by itself. Only the start of a generation creates the count, so a change after a loss cannot start a
 * ranking that has only this one player.
 */
const CHECK = `
local count = tonumber(redis.call("hget", KEYS[3], "count") or "-1")
if redis.call("zcard", KEYS[1]) ~= count or redis.call("hlen", KEYS[2]) ~= count then return false end`;

const BEGIN = `
redis.call("hset", KEYS[3], "count", 0)
redis.call("pexpire", KEYS[3], ARGV[1])`;

const APPLY = `${CHECK}
for i = 2, #ARGV, 3 do
  local account, member, score = ARGV[i], ARGV[i + 1], ARGV[i + 2]
  local before = redis.call("hget", KEYS[2], account)
  if before then
    redis.call("zrem", KEYS[1], before)
    redis.call("hdel", KEYS[2], account)
    count = count - 1
  end
  if member ~= "" then
    redis.call("zadd", KEYS[1], score, member)
    redis.call("hset", KEYS[2], account, member)
    count = count + 1
  end
end
redis.call("hset", KEYS[3], "count", count)
for _, key in ipairs(KEYS) do redis.call("pexpire", key, ARGV[1]) end
return count`;

const READ = `${CHECK}
local places = tonumber(ARGV[1])
local first = redis.call("zrange", KEYS[1], 0, places - 1, "withscores")
local member = redis.call("hget", KEYS[2], ARGV[2])
if not member then return { first, -1, {} } end
local rank = redis.call("zrank", KEYS[1], member)
if not rank then return false end
if rank < places then return { first, rank, {} } end
return { first, rank, redis.call("zrange", KEYS[1], rank - 2, rank + 2, "withscores") }`;

const countSchema = z.int().nonnegative().nullable();
const listSchema = z.array(z.string());
const readSchema = z.tuple([listSchema, z.int(), listSchema]).nullable();

/** The commands of the store that a ranking needs. */
export interface RankingCommands {
  readonly eval: (
    script: string,
    keyCount: number,
    ...values: (string | number)[]
  ) => Promise<unknown>;
  readonly unlink: (...keys: string[]) => Promise<number>;
}

/** Rankings as sorted sets. Equal scores are sorted by their member, which has the instant and then the account. */
export function createRankingStore(valkey: RankingCommands): RankingStore {
  const run = (script: string, generation: Generation, values: readonly (string | number)[]) =>
    withinTime(valkey.eval(script, 3, ...keysOf(generation), ...values), TIMEOUT_MS);
  return {
    begin: async (generation) => {
      await run(BEGIN, generation, [LIFETIME_MS]);
    },
    apply: async (generation, changes) => {
      for (let start = 0; start < changes.length; start += CHANGES_AT_ONCE) {
        const values = changes.slice(start, start + CHANGES_AT_ONCE).flatMap(describeChange);
        // oxlint-disable-next-line eslint/no-await-in-loop -- each part builds on the one before
        const count = countSchema.parse(await run(APPLY, generation, [LIFETIME_MS, ...values]));
        if (count === null) return false;
      }
      return true;
    },
    check: async (generation) =>
      countSchema.parse(await run(`${CHECK}\nreturn count`, generation, [])) ?? undefined,
    read: async (generation, { places, accountId = "" }) => {
      const answer = readSchema.parse(await run(READ, generation, [places, accountId]));
      if (answer === null) return undefined;
      const [first, rank, neighbours] = answer;
      return {
        first: readEntries(first, 1),
        ownPlace: rank < 0 ? undefined : rank + 1,
        neighbours: readEntries(neighbours, rank - 1),
      };
    },
    drop: async (generation) => {
      await valkey.unlink(...keysOf(generation));
    },
  };
}

function keysOf({ seasonId, id }: Generation): [order: string, members: string, meta: string] {
  const name = `rank:season:${seasonId}:${id}`;
  return [`${name}:order`, `${name}:members`, `${name}:meta`];
}

function describeChange({ accountId, standing }: Change): (string | number)[] {
  if (standing === undefined) return [accountId, "", 0];
  const instant = String(standing.xpReachedAt.getTime()).padStart(INSTANT_DIGITS, "0");
  return [accountId, `${instant}:${accountId}`, -standing.xp];
}

/** Members and scores take turns in the list. */
function readEntries(list: readonly string[], firstPlace: number): PlacedPlayer[] {
  return Array.from({ length: list.length / 2 }, (_, index) => ({
    place: firstPlace + index,
    accountId: (list[index * 2] ?? "").slice(INSTANT_DIGITS + 1),
    xp: -Number(list[index * 2 + 1]),
  }));
}
