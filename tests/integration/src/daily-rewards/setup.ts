import { randomUUID } from "node:crypto";

import { applyShippedDefinitions, publishDefinition } from "@knit-arcade/api/administration";
import {
  type Bundle,
  type BundleResult,
  createCalendarKind,
  createDailyRewards,
  effectiveBooster,
  type RewardSource,
} from "@knit-arcade/api/daily-rewards";
import { createItemKind, createShop } from "@knit-arcade/api/shop";
import {
  type BoosterKind,
  boostersSchema,
  type CalendarDay,
  calendarSchema,
  errorEnvelopeSchema,
  type JsonValue,
  type ReceivedDay,
  receivedDaySchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { describeStitches, type Neighbours, startWallet } from "../wallet/fixture.ts";

export const MEDIA_URL = "https://assets.example/media";

/** An item that comes with the platform and that no player owns from the beginning. */
export const LEVEL_ITEM = "00000000-0000-7000-8015-000000000006";

type Way = "claim" | "buy-back";

/** What came out of a claim or of buying back: its answer, or the code of the refusal. */
interface ReceiveAnswer {
  readonly status: number;
  readonly isRepetition: boolean;
  readonly received?: ReceivedDay;
  readonly code?: string;
}

interface GrantSettings {
  readonly source?: RewardSource;
  readonly sourceKey?: string;
}

export function createRewards({ wallet, accounts, ...common }: Neighbours) {
  const requireActiveAccount = (tx: Transaction, accountId: string) =>
    accounts.requireActiveAccount(tx, accountId);
  const shop = createShop({
    ...common,
    mediaUrl: MEDIA_URL,
    webOrigin: "https://knit-arcade.example",
    requireActiveAccount,
    requirePartOpen: () => Promise.resolve(),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
  });
  return createDailyRewards({
    ...common,
    mediaUrl: MEDIA_URL,
    requireActiveAccount,
    lockAccount: (tx, accountId) => accounts.lockAccount(tx, accountId),
    lockWallets: wallet.lockWallets,
    balances: wallet.balances,
    post: wallet.post,
    grantItem: shop.grantItem,
  });
}

/** The calendar, bundles and boosters with real accounts, wallet and shop, and a clock that only the test moves. */
export async function startRewards() {
  const platform = await startWallet({
    addRoutes: (neighbours) => createRewards(neighbours).routes,
  });
  const { database, clock, logger, run, request } = platform;
  const rewards = createRewards(platform);
  await applyShippedDefinitions({ database, clock, logger }, [createItemKind({ clock, logger })]);
  const calendarKind = createCalendarKind({ clock });

  const moveTo = (instant: string): void => clock.moveTo(new Date(instant));
  const grantIn = (
    tx: Transaction,
    accountId: string,
    content: Partial<Bundle>,
    { source = "quest", sourceKey = randomUUID() }: GrantSettings = {},
  ): Promise<BundleResult> =>
    rewards.grantBundle(tx, {
      accountId,
      source,
      sourceKey,
      bundle: { beads: 0, stitches: 0, boosters: [], items: [], ...content },
      occurredAt: clock(),
    });

  return {
    ...platform,
    rewards,
    moveTo,
    /** Moves the clock to an instant, at which the player registers. */
    registerAt: async (instant: string, stitches = 0): Promise<string> => {
      moveTo(instant);
      const player = await platform.createPlayer();
      if (stitches > 0) await platform.post(describeStitches(player, stitches));
      return player;
    },
    receive: async (
      way: Way,
      player: string,
      day: string,
      key: string = randomUUID(),
    ): Promise<ReceiveAnswer> => {
      const { status, headers, body } = await request("POST", `/v1/calendar/${day}/${way}`, {
        player,
        key,
      });
      const isRepetition = headers.get("idempotent-replay") === "true";
      if (status < 300) {
        return { status, isRepetition, received: receivedDaySchema.strict().parse(body) };
      }
      return { status, isRepetition, code: errorEnvelopeSchema.parse(body).error.code };
    },
    readCalendar: async (player: string, query = "") => {
      const { body } = await request("GET", `/v1/calendar${query}`, { player });
      return calendarSchema.strict().parse(body);
    },
    /** One day of the current month by its number. */
    readDay: async (player: string, day: number): Promise<CalendarDay> => {
      const { body } = await request("GET", "/v1/calendar", { player });
      const found = calendarSchema.parse(body).days[day - 1];
      if (found === undefined) throw new Error(`The month has no day ${day}`);
      return found;
    },
    readActive: async (player: string) => {
      const { body } = await request("GET", "/v1/boosters", { player });
      return boostersSchema.strict().parse(body);
    },
    grantIn,
    /** Grants a bundle in a transaction of its own, by default for a quest with a new key. */
    grant: (accountId: string, content: Partial<Bundle>, settings?: GrantSettings) =>
      run((tx) => grantIn(tx, accountId, content, settings)),
    /** Every booster of a player as its kind, start and end, the first one first. */
    readBoosters: async (accountId: string): Promise<string[]> => {
      const rows = await database
        .selectFrom("platform.booster")
        .select(["kind", "starts_at", "ends_at"])
        .where("account_id", "=", accountId)
        .orderBy("starts_at")
        .orderBy("kind")
        .execute();
      return rows.map(
        ({ kind, starts_at: start, ends_at: end }) =>
          `${kind} ${start.toISOString()} ${end.toISOString()}`,
      );
    },
    countGrants: async (accountId: string): Promise<number> => {
      const rows = await database
        .selectFrom("platform.reward_grant")
        .select("id")
        .where("account_id", "=", accountId)
        .execute();
      return rows.length;
    },
    /** What the calendar and bundles changed in the wallet, the oldest first. */
    readRewards: async (accountId: string): Promise<[kind: string, amount: number][]> => {
      const ledger = await platform.readLedger(accountId);
      return ledger
        .filter(({ key }) => key.includes(accountId) && /^(?:bundle|calendar|item):/.test(key))
        .map(({ kind, amount }) => [kind, amount]);
    },
    effective: (accountId: string, kind: BoosterKind, instant: string): Promise<number> =>
      run((tx) => effectiveBooster(tx, accountId, kind, new Date(instant))),
    calendarKind,
    /** Publishes a definition of a month as an administrator, and returns the reasons of a refusal as field and code. */
    publishTheme: async (
      document: JsonValue,
      { id = randomUUID(), version = 1 }: { readonly id?: string; readonly version?: number } = {},
    ): Promise<string[]> => {
      const actor = { administratorId: randomUUID(), name: "Mara" };
      const kind = calendarKind;
      const result = await publishDefinition(
        { database, clock },
        { kind, id, version, document, actor },
      );
      if (result.status !== "refused") return [result.status];
      return result.reasons.map(({ field, code }) => `${field} ${code}`);
    },
  };
}

export type TestRewards = Awaited<ReturnType<typeof startRewards>>;
