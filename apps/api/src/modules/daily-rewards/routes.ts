import { type Boosters, calendarDaySchema, type ReceivedDay } from "@knit-arcade/contracts";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, requirePlayer } from "../../requests.ts";
import { readLastEnds } from "./boosters.ts";
import { readCalendar, receiveDay } from "./calendar.ts";
import type { DailyRewardsOptions } from "./dependencies.ts";
import { BOOSTER_PERMILLE } from "./rules.ts";

const localeSchema = z.string().catch("en");

/** What a browser may ask about the calendar and the boosters of its player. */
export function createDailyRewardsRoutes(options: DailyRewardsOptions): Hono<ApiEnvironment> {
  const { database, clock, logger, requireActiveAccount } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/calendar", async (context) => {
    const { accountId } = requirePlayer(context);
    const locale = localeSchema.parse(context.req.query("locale"));
    const calendar = await database
      .transaction()
      .execute((tx) => readCalendar(tx, options, { accountId, locale }));
    return context.json(calendar);
  });

  const receive = async (
    context: Context<ApiEnvironment>,
    way: ReceivedDay["way"],
  ): Promise<Response> => {
    const day = calendarDaySchema.safeParse(context.req.param("day"));
    if (!day.success) throw new Refusal(400, "invalid_request", "The day does not exist");
    const operationKey = readIdempotencyKey(context);
    const { accountId } = requirePlayer(context);
    const { replayed, ...received } = await database
      .transaction()
      .execute((tx) => receiveDay(tx, options, { accountId, day: day.data, way, operationKey }));
    if (replayed) {
      context.header("idempotent-replay", "true");
      return context.json(received);
    }
    const { price, reward } = received;
    logger.info(
      {
        requestId: context.get("requestId"),
        day: day.data,
        way,
        price,
        stitches: reward.stitches,
        boosters: reward.booster === null ? 0 : 1,
      },
      "day received",
    );
    return context.json(received, 201);
  };
  routes.post("/calendar/:day/claim", (context) => receive(context, "claimed"));
  routes.post("/calendar/:day/buy-back", (context) => receive(context, "bought_back"));

  routes.get("/boosters", async (context) => {
    const { accountId } = requirePlayer(context);
    const boosters = await database.transaction().execute(async (tx): Promise<Boosters> => {
      await requireActiveAccount(tx, accountId);
      const now = clock();
      const ends = await readLastEnds(tx, accountId);
      const describe = (end: Date | undefined) =>
        end !== undefined && end > now ? { endsAt: end.toISOString() } : null;
      return {
        now: now.toISOString(),
        permille: BOOSTER_PERMILLE,
        xp: describe(ends.get("xp")),
        loyalty: describe(ends.get("loyalty")),
      };
    });
    return context.json(boosters);
  });

  return routes;
}
