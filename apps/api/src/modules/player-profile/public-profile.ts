import type { PublicProfile } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { chooseText } from "../../localized-text.ts";
import { describeCosmetic, readAppearance } from "./appearance.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";
import { readStatistics } from "./statistics.ts";
import { readHistory } from "./tournament-history.ts";

const PART_LIMIT_MS = 2000;
/** Longer or stranger ones were never given to anybody. */
const POSSIBLE_NICKNAME = /^[a-z][a-z\d-]{0,23}$/i;

interface ProfileQuestion {
  readonly nickname: string;
  readonly tournamentPage: number;
  readonly locale: string;
  readonly requestId: string;
}

/**
 * What everybody may know about a player, or nothing if nobody has this nickname or its player is blocked or deleted. Each part
 * has a connection of its own, so one that fails or takes too long leaves the others alone.
 */
// [impl:player-profile/fr-006#1]
export async function readPublicProfile(
  options: PlayerProfileOptions,
  { nickname, tournamentPage, locale, requestId }: ProfileQuestion,
): Promise<PublicProfile | undefined> {
  const { database, accounts, logger } = options;
  // [impl:player-profile/fr-007#1]
  if (!POSSIBLE_NICKNAME.test(nickname)) return undefined;
  const [account] = await database
    .transaction()
    .execute((tx) => accounts.publicAccounts(tx, { nickname }));
  if (account === undefined) return undefined;
  const { accountId } = account;

  const read = async <Data>(
    part: string,
    work: (tx: Transaction) => Promise<Data>,
  ): Promise<{ status: "available"; data: Data } | { status: "unavailable" }> => {
    try {
      return { status: "available", data: await inTime(database.transaction().execute(work)) };
    } catch (error) {
      logger.warn({ part, requestId, err: error }, "profile part unavailable");
      return { status: "unavailable" };
    }
  };
  const [appearance, level, games, tournaments, achievements] = await Promise.all([
    read("appearance", (tx) => describeAppearance(tx, options, { accountId, locale })),
    read("level", (tx) => describeLevel(tx, options, { accountId, locale })),
    read("games", (tx) => readStatistics(tx, options, { accountId, locale })),
    read("tournaments", (tx) =>
      readHistory(tx, options, { accountId, page: tournamentPage, locale }),
    ),
    // [impl:player-profile/fr-012#1]
    read("achievements", async (tx) => {
      const unlocked = await options.highestTiers(tx, accountId);
      return unlocked.map(({ title, tier }) => ({ title: chooseText(title, locale), tier }));
    }),
  ]);
  // Every field is named here, so nothing else about the account can get into the answer.
  // [impl:player-profile/fr-004#1]
  return {
    nickname: account.nickname,
    appearance:
      appearance.status === "available"
        ? appearance.data
        : { avatar: null, frame: null, background: null },
    registeredIn: account.registrationMonth,
    level,
    games,
    tournaments,
    achievements,
  };
}

interface PlayerQuestion {
  readonly accountId: string;
  readonly locale: string;
}

async function describeAppearance(
  tx: Transaction,
  { items }: Pick<PlayerProfileOptions, "items">,
  { accountId, locale }: PlayerQuestion,
): Promise<PublicProfile["appearance"]> {
  const { avatarId, frameId, backgroundId } = await readAppearance(tx, accountId);
  const known = await items.byId(tx, [avatarId, frameId, backgroundId]);
  const describe = (itemId: string) => describeCosmetic(known.get(itemId), items, locale);
  return {
    avatar: describe(avatarId),
    frame: describe(frameId),
    background: describe(backgroundId),
  };
}

/** The level in the season of this moment, so that everybody starts at 1 again with a new one. */
// [impl:player-profile/fr-005#1]
async function describeLevel(
  tx: Transaction,
  { clock, runningSeason, levelOf }: PlayerProfileOptions,
  { accountId, locale }: PlayerQuestion,
) {
  const { id, name } = await runningSeason(tx, clock());
  return {
    season: { id, name: name === null ? describeMonth(id, locale) : chooseText(name, locale) },
    level: await levelOf(tx, accountId, id),
  };
}

const describeMonth = (seasonId: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${seasonId}-01T00:00:00Z`),
  );

async function inTime<Data>(work: Promise<Data>): Promise<Data> {
  const { promise: limit, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new Error("The part took too long")), PART_LIMIT_MS);
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
