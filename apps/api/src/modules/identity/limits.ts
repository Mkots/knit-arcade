import { createHash, randomUUID } from "node:crypto";
import { isIPv6 } from "node:net";

import type { Valkey } from "iovalkey";
import type { Logger } from "pino";

import { Refusal } from "../../refusal.ts";

const MINUTE_MS = 60_000;

/** The table of the specification. */
const LIMITS = {
  signInAddress: { attempts: 5, windowMs: 15 * MINUTE_MS },
  signInNetwork: { attempts: 50, windowMs: 15 * MINUTE_MS },
  registrationNetwork: { attempts: 10, windowMs: 60 * MINUTE_MS },
  resetAddress: { attempts: 3, windowMs: 60 * MINUTE_MS },
  resetNetwork: { attempts: 10, windowMs: 60 * MINUTE_MS },
  emailAccount: { attempts: 3, windowMs: 60 * MINUTE_MS },
  currentPassword: { attempts: 5, windowMs: 15 * MINUTE_MS },
  exportAccount: { attempts: 5, windowMs: 60 * MINUTE_MS },
} as const;

interface Limit {
  readonly attempts: number;
  readonly windowMs: number;
}

type LimitName = keyof typeof LIMITS;

/** What is counted: the name of a limit, and whose attempts they are. */
type Subject = readonly [name: LimitName, whose: string];

interface Attempt {
  /** Takes the attempt back, because it was none of those that are limited. */
  giveBack(): Promise<void>;
}

export interface Limits {
  /** Counts one attempt for all subjects together, or refuses it with `rate_limited` and counts nothing. */
  attempt(...subjects: readonly Subject[]): Promise<Attempt>;
}

interface Counter {
  /** Counts the attempt, or returns the instant in milliseconds at which there is room for another one. */
  add(key: string, id: string, limit: Limit, now: number): Promise<number | undefined>;
  remove(key: string, id: string): Promise<void>;
}

interface LimitsOptions {
  readonly valkey: Valkey;
  readonly clock: () => Date;
  readonly logger: Logger;
}

/** Counts in Valkey. While it fails or is slow, the process counts for itself. Nothing of value depends on either. */
// [impl:player-identity/fr-020#1]
export function createLimits({ valkey, clock, logger }: LimitsOptions): Limits {
  const shared = createSharedCounter(valkey);
  const own = createOwnCounter();
  let isShared = true;

  const add: Counter["add"] = async (...args) => {
    try {
      const result = await shared.add(...args);
      isShared = true;
      return result;
    } catch {
      if (isShared) logger.warn("limits counted in the process");
      isShared = false;
      return own.add(...args);
    }
  };
  // A command that was too slow may still have counted, so both forget the attempt.
  const remove = async (key: string, id: string): Promise<void> => {
    await Promise.all([shared.remove(key, id).catch(() => undefined), own.remove(key, id)]);
  };

  return {
    attempt: async (...subjects) => {
      const id = randomUUID();
      const now = clock().getTime();
      const counted: string[] = [];
      const giveBack = async (): Promise<void> => {
        await Promise.all(counted.map((key) => remove(key, id)));
      };
      for (const [name, whose] of subjects) {
        const key = `limit:${name}:${createHash("sha256").update(whose).digest("base64url")}`;
        // One after the other, because the next one only counts if this one has room.
        // oxlint-disable-next-line eslint/no-await-in-loop
        const freeAt = await add(key, id, LIMITS[name], now);
        if (freeAt !== undefined) {
          // oxlint-disable-next-line eslint/no-await-in-loop
          await giveBack();
          throw new Refusal(429, "rate_limited", "There were too many attempts", {
            retryAfterSeconds: Math.max(1, Math.ceil((freeAt - now) / 1000)),
          });
        }
        counted.push(key);
      }
      return { giveBack };
    },
  };
}

const TIMEOUT_MS = 200;

/** One step, so that parallel attempts cannot pass a limit together. */
const ADD = `
redis.call("zremrangebyscore", KEYS[1], "-inf", ARGV[1] - ARGV[2])
if redis.call("zcard", KEYS[1]) >= tonumber(ARGV[3]) then
  return redis.call("zrange", KEYS[1], 0, 0, "withscores")[2]
end
redis.call("zadd", KEYS[1], ARGV[1], ARGV[4])
redis.call("pexpire", KEYS[1], ARGV[2])
return false`;

function createSharedCounter(valkey: Valkey): Counter {
  return {
    add: async (key, id, { attempts, windowMs }, now) => {
      const oldest = await withinTime(valkey.eval(ADD, 1, key, now, windowMs, attempts, id));
      return oldest === null ? undefined : Number(oldest) + windowMs;
    },
    remove: async (key, id) => {
      await withinTime(valkey.zrem(key, id));
    },
  };
}

async function withinTime<Result>(command: Promise<Result>): Promise<Result> {
  const { promise: timeout, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new Error("Valkey did not answer in time")), TIMEOUT_MS);
  try {
    return await Promise.race([command, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const MAX_KEYS = 10_000;

/** The same rules in the memory of the process. */
function createOwnCounter(): Counter {
  const attemptsOf = new Map<string, { readonly id: string; readonly at: number }[]>();
  return {
    add: (key, id, { attempts, windowMs }, now) => {
      const recent = (attemptsOf.get(key) ?? []).filter(({ at }) => at > now - windowMs);
      const [oldest] = recent;
      // Moves the key to the end, so the one that was not used for the longest time goes first.
      attemptsOf.delete(key);
      attemptsOf.set(key, recent);
      if (oldest !== undefined && recent.length >= attempts) {
        return Promise.resolve(oldest.at + windowMs);
      }
      recent.push({ id, at: now });
      const [first] = attemptsOf.keys();
      if (attemptsOf.size > MAX_KEYS && first !== undefined) attemptsOf.delete(first);
      return Promise.resolve(undefined);
    },
    remove: (key, id) => {
      const recent = (attemptsOf.get(key) ?? []).filter((attempt) => attempt.id !== id);
      if (recent.length === 0) attemptsOf.delete(key);
      else attemptsOf.set(key, recent);
      return Promise.resolve();
    },
  };
}

const MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

/** The part of a network address that stands for one visitor. With version 6, that is the first half. */
export function describeNetwork(address: string): string {
  const [, version4] = MAPPED.exec(address) ?? [];
  if (version4 !== undefined) return version4;
  if (!isIPv6(address)) return address;
  const [head = "", tail] = address.replace(/%.*$/, "").split("::");
  const groups = head === "" ? [] : head.split(":");
  const missing = tail === undefined ? 0 : 8 - groups.length - countGroups(tail);
  const complete = [...groups, ...Array<string>(missing).fill("0"), ...(tail ?? "").split(":")];
  return complete
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
}

/** A version 4 address at the end stands for two groups. */
function countGroups(tail: string): number {
  if (tail === "") return 0;
  return tail.split(":").length + (tail.includes(".") ? 1 : 0);
}
