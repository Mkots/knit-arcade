import type { Calendar, CalendarDay, ReceivedDay } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { Refusal } from "../../refusal.ts";
import { readBoostersOf } from "./boosters.ts";
import { type GrantedBundle, grantBundle } from "./bundles.ts";
import type { DailyRewardsOptions } from "./dependencies.ts";
import {
  dayOf,
  keyOfDay,
  monthOf,
  numberOfDay,
  priceOfDay,
  rewardOfDay,
  stateOfDay,
} from "./rules.ts";
import { presentTheme, readTheme } from "./themes.ts";

type CalendarDependencies = Omit<DailyRewardsOptions, "database">;
type Way = ReceivedDay["way"];

/** The driver would turn a day into an instant in the time zone of the process. */
export const dayAsText = sql<string>`to_char(day, 'YYYY-MM-DD')`;

const readWay = (way: string): Way => (way === "claimed" ? "claimed" : "bought_back");

/** The current month of a player, with the presentation in one language. */
// [impl:daily-rewards/fr-001#1]
export async function readCalendar(
  tx: Transaction,
  { clock, requireActiveAccount, balances, mediaUrl }: CalendarDependencies,
  { accountId, locale }: { readonly accountId: string; readonly locale: string },
): Promise<Calendar> {
  const { registeredAt } = await requireActiveAccount(tx, accountId);
  const now = clock();
  const month = monthOf(now);
  const [today, registrationDay] = [dayOf(now), dayOf(registeredAt)];
  const { stitches } = await balances(tx, accountId);
  const received = await readReceivedDays(tx, accountId, month.id);
  const theme = presentTheme(await readTheme(tx, month.id), { mediaUrl, locale });
  return {
    now: now.toISOString(),
    month: month.id,
    today,
    dayEndsAt: endOfDay(today).toISOString(),
    monthEndsAt: month.endsAt.toISOString(),
    stitchBalance: stitches,
    theme: theme.month,
    days: month.days.map((day): CalendarDay => {
      const number = numberOfDay(day);
      const state = stateOfDay({ day, today, registrationDay, way: received.get(day) });
      return {
        day,
        reward: rewardOfDay(number),
        state,
        price: state === "missed" ? priceOfDay(number) : null,
        text: theme.days.get(number)?.text ?? null,
        picture: theme.days.get(number)?.picture ?? null,
      };
    }),
  };
}

function endOfDay(day: string): Date {
  const end = new Date(`${day}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

async function readReceivedDays(
  tx: Transaction,
  accountId: string,
  month: string,
): Promise<ReadonlyMap<string, Way>> {
  const rows = await tx
    .selectFrom("platform.calendar_day")
    .select([dayAsText.as("dayText"), "way"])
    .where("account_id", "=", accountId)
    .where(sql`to_char(day, 'YYYY-MM')`, "=", month)
    .execute();
  return new Map(rows.map(({ dayText, way }) => [dayText, readWay(way)]));
}

interface DayRequest {
  readonly accountId: string;
  /** A day that exists, as `YYYY-MM-DD`. */
  readonly day: string;
  readonly way: Way;
  /** The key of one intent of the player. */
  readonly operationKey: string;
}

type Received = ReceivedDay & { readonly replayed: boolean };

/**
 * Gives a player the reward of a day, for free on the day itself or for its price later in the month. Everything that is refused is
 * thrown, so nothing of it stays.
 */
// [impl:daily-rewards/fr-003#1]
export async function receiveDay(
  tx: Transaction,
  dependencies: CalendarDependencies,
  request: DayRequest,
): Promise<Received> {
  const { accountId, day, way, operationKey } = request;
  const { registeredAt } = await dependencies.requireActiveAccount(tx, accountId);
  // Read only now, so a request that waited over midnight belongs to the new day.
  const now = dependencies.clock();
  const earlier = await findReceived(tx, request);
  if (earlier !== undefined) return earlier;
  requireAvailable(request, { now, registeredAt });

  const number = numberOfDay(day);
  const price = way === "bought_back" ? priceOfDay(number) : null;
  // Before the reward, which must not pay for its own price.
  if (price !== null) await payPrice(tx, dependencies, { accountId, day, price });
  const { stitches, booster } = rewardOfDay(number);
  const granted = await grantBundle(tx, dependencies, {
    accountId,
    source: "calendar",
    sourceKey: keyOfDay(day),
    bundle: { beads: 0, stitches, boosters: booster === null ? [] : [booster], items: [] },
    occurredAt: now,
  });
  if (granted.status !== "granted") throw new Error("An active account got no reward");
  await tx
    .insertInto("platform.calendar_day")
    .values({
      account_id: accountId,
      day,
      way,
      price,
      operation_key: operationKey,
      received_at: now,
      grant_id: granted.grantId,
    })
    .execute();
  return { ...describeReceived({ day, way, price }, granted), replayed: false };
}

/** The first answer to a repeated operation. Refuses if its key or its day was used otherwise. */
// [impl:daily-rewards/fr-004#1]
async function findReceived(
  tx: Transaction,
  { accountId, day, way, operationKey }: DayRequest,
): Promise<Received | undefined> {
  const rows = await tx
    .selectFrom("platform.calendar_day as received")
    .innerJoin("platform.reward_grant as given", "given.id", "received.grant_id")
    .select([dayAsText.as("dayText"), "received.way", "received.price", "received.operation_key"])
    .select(["given.id", "given.stitches"])
    .where("received.account_id", "=", accountId)
    .where((query) =>
      query.or([query("received.operation_key", "=", operationKey), query(dayAsText, "=", day)]),
    )
    .execute();
  const same = rows.find((row) => row.operation_key === operationKey);
  if (same !== undefined) {
    if (same.dayText !== day || same.way !== way) {
      throw new Refusal(409, "idempotency_conflict", "The key belongs to another operation");
    }
    const { booster } = rewardOfDay(numberOfDay(day));
    const boosters = await readBoostersOf(tx, same.id, booster === null ? [] : [booster]);
    const { price, stitches } = same;
    return { ...describeReceived({ day, way, price }, { stitches, boosters }), replayed: true };
  }
  if (rows.length > 0) {
    throw new Refusal(409, "already_received", "The reward of the day was received");
  }
  return undefined;
}

// [impl:daily-rewards/fr-005#1]
function requireAvailable(
  { day, way }: DayRequest,
  { now, registeredAt }: { readonly now: Date; readonly registeredAt: Date },
): void {
  const state = stateOfDay({
    day,
    today: dayOf(now),
    registrationDay: dayOf(registeredAt),
    way: undefined,
  });
  // [impl:daily-rewards/fr-006#1]
  const isThisMonth = monthOf(now).days.includes(day);
  if (isThisMonth && state === (way === "claimed" ? "available" : "missed")) return;
  throw new Refusal(409, "day_not_available", "The day cannot be received in this way now");
}

/** Refuses if the balance does not cover the price. */
// [impl:daily-rewards/fr-008#1]
async function payPrice(
  tx: Transaction,
  { post }: CalendarDependencies,
  { accountId, day, price }: Pick<DayRequest, "accountId" | "day"> & { readonly price: number },
): Promise<void> {
  await post(tx, {
    key: `calendar:${accountId}:${day}:price`,
    kind: "calendar_buyback",
    reference: { type: "day", id: day },
    postings: [
      { side: "player", accountId, currency: "stitches", amount: -price },
      { side: "sink", currency: "stitches", amount: price },
    ],
  });
}

function describeReceived(
  { day, way, price }: Pick<ReceivedDay, "day" | "way" | "price">,
  { stitches, boosters: [booster] }: Pick<GrantedBundle, "stitches" | "boosters">,
): ReceivedDay {
  return {
    day,
    way,
    price,
    reward: {
      stitches,
      booster:
        booster === undefined
          ? null
          : {
              kind: booster.kind,
              startsAt: booster.startsAt.toISOString(),
              endsAt: booster.endsAt.toISOString(),
            },
    },
  };
}
