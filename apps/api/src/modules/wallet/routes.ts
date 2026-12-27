import { currencySchema, type Wallet, type WalletHistory } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { Hono } from "hono";
import type { Logger } from "pino";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, requirePlayer } from "../../requests.ts";
import { nameSubjects, nameSubjectsIfPossible, readHistory, type SubjectNames } from "./history.ts";
import { readWallet, refill, type RefillDependencies } from "./refill.ts";

export interface WalletRoutesOptions extends RefillDependencies {
  readonly database: Database;
  readonly logger: Logger;
  readonly names: SubjectNames;
}

const historySchema = z.object({
  currency: currencySchema.optional(),
  locale: z.string().default("en"),
  cursor: z
    .string()
    .regex(/^[1-9]\d{0,14}$/)
    .transform(Number)
    .optional(),
});

/** What a browser may ask about the wallet of its player. */
export function createWalletRoutes(options: WalletRoutesOptions): Hono<ApiEnvironment> {
  const { database, logger, names } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/wallet", async (context) => {
    const { accountId } = requirePlayer(context);
    const wallet = await database.transaction().execute((tx) => readWallet(tx, options, accountId));
    return context.json(wallet satisfies Wallet);
  });

  routes.get("/wallet/transactions", async (context) => {
    const { accountId } = requirePlayer(context);
    const query = historySchema.safeParse(context.req.query());
    if (!query.success) {
      throw new Refusal(400, "invalid_request", "The currency or the cursor is not valid");
    }
    const { currency, cursor, locale } = query.data;
    const { items, nextCursor } = await database
      .transaction()
      .execute((tx) => readHistory(tx, { accountId, currency, before: cursor }));
    // In a transaction of their own, so that a failure of a name costs nothing but the name.
    const named = await nameSubjectsIfPossible(
      () => database.transaction().execute((tx) => nameSubjects(tx, names, { items, locale })),
      items,
      logger,
    );
    return context.json({ items: [...named], nextCursor } satisfies WalletHistory);
  });

  routes.post("/wallet/refill", async (context) => {
    const { accountId } = requirePlayer(context);
    const key = readIdempotencyKey(context);
    const { replayed, ...answer } = await database
      .transaction()
      .execute((tx) => refill(tx, options, { accountId, key }));
    if (replayed) context.header("idempotent-replay", "true");
    return context.json(answer);
  });

  return routes;
}
