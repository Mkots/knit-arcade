import {
  type Exchange,
  type ExchangeQuote,
  exchangeRequestSchema,
  type ExchangeState,
} from "@knit-arcade/contracts";
import { Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, requirePlayer } from "../../requests.ts";
import type { ExchangeOptions } from "./dependencies.ts";
import { exchangeStitches } from "./exchange.ts";
import { wrongAmount } from "./refusals.ts";
import { isPossibleAmount } from "./rules.ts";
import { quoteExchange, readState } from "./state.ts";

const amountSchema = z.coerce.number();

/** What a browser may ask about the exchange, always for the wallet of its own player. */
export function createExchangeRoutes(options: ExchangeOptions): Hono<ApiEnvironment> {
  const { database } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/exchange", async (context) => {
    const { accountId } = requirePlayer(context);
    const state = await database.transaction().execute((tx) => readState(tx, options, accountId));
    return context.json(state satisfies ExchangeState);
  });

  routes.get("/exchange/quote", async (context) => {
    const { accountId } = requirePlayer(context);
    const stitches = amountSchema.safeParse(context.req.query("stitches"));
    if (!stitches.success || !isPossibleAmount(stitches.data)) throw wrongAmount();
    const quote = await database
      .transaction()
      .execute((tx) => quoteExchange(tx, options, { accountId, stitches: stitches.data }));
    return context.json(quote satisfies ExchangeQuote);
  });

  routes.post("/exchange", async (context) => {
    const { accountId } = requirePlayer(context);
    const requestKey = readIdempotencyKey(context);
    const body = exchangeRequestSchema.safeParse(await context.req.json().catch(() => undefined));
    if (!body.success) throw new Refusal(400, "invalid_request", "The amounts are not valid");
    const { stitches, beads } = body.data;
    if (!isPossibleAmount(stitches)) throw wrongAmount();
    const { replayed, ...exchange } = await database
      .transaction()
      .execute((tx) => exchangeStitches(tx, options, { accountId, requestKey, stitches, beads }));
    if (replayed) context.header("idempotent-replay", "true");
    return context.json(exchange satisfies Exchange);
  });

  return routes;
}
