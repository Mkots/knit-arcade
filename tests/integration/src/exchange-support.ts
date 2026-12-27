import { randomUUID } from "node:crypto";

import { createExchange } from "@knit-arcade/api/exchange";
import { Refusal } from "@knit-arcade/api/refusal";
import { ITEM_PRICES } from "@knit-arcade/api/shop";
import {
  errorEnvelopeSchema,
  type Exchange,
  type ExchangeQuote,
  exchangeQuoteSchema,
  exchangeSchema,
  exchangeStateSchema,
} from "@knit-arcade/contracts";

import { startShop } from "./shop-support.ts";

interface Confirmation {
  readonly key?: string;
  /** What the player saw. By default, what the rules give. */
  readonly beads?: number;
}

interface RefusedAnswer {
  readonly code?: string;
  readonly details?: unknown;
}

/** What came out of an exchange: its answer, or the code of the refusal with its details. */
export interface ExchangeAnswer extends RefusedAnswer {
  readonly status: number;
  readonly isRepetition: boolean;
  readonly exchange?: Exchange;
}

/** The exchange beside the real shop and the real wallet, with a clock that only the test moves. */
export async function startExchange() {
  let isOpen = true;
  const platform = await startShop({
    addRoutes: ({ wallet, accounts, database, clock }) =>
      createExchange({
        database,
        clock,
        requireActiveAccount: (tx, accountId) => accounts.requireActiveAccount(tx, accountId),
        // Stands for the switch of the administration.
        requirePartOpen: () =>
          isOpen
            ? Promise.resolve()
            : Promise.reject(new Refusal(503, "part_closed", "This part is closed")),
        lockWallets: wallet.lockWallets,
        balances: wallet.balances,
        post: wallet.post,
        prices: ITEM_PRICES,
      }).routes,
  });
  const { database, request } = platform;

  return {
    ...platform,
    /** Switches the exchange on or off, as an administrator does. */
    switchExchange: (state: "open" | "closed") => {
      isOpen = state === "open";
    },
    exchange: async (
      player: string | undefined,
      stitches: number,
      { key = randomUUID(), beads = Math.trunc(stitches / 20) }: Confirmation = {},
    ): Promise<ExchangeAnswer> => {
      const { status, headers, body } = await request("POST", "/v1/exchange", {
        key,
        body: { stitches, beads },
        ...(player !== undefined && { player }),
      });
      const isRepetition = headers.get("idempotent-replay") === "true";
      if (status === 200) {
        return { status, isRepetition, exchange: exchangeSchema.strict().parse(body) };
      }
      return { status, isRepetition, ...readRefusal(body) };
    },
    quote: async (player: string, stitches: number): Promise<ExchangeQuote | RefusedAnswer> => {
      const path = `/v1/exchange/quote?stitches=${stitches}`;
      const { status, body } = await request("GET", path, { player });
      return status === 200 ? exchangeQuoteSchema.strict().parse(body) : readRefusal(body);
    },
    readState: async (player: string) => {
      const { body } = await request("GET", "/v1/exchange", { player });
      return exchangeStateSchema.strict().parse(body);
    },
    /** What the module remembers of a player, the oldest first. */
    readExchanges: (accountId: string) =>
      database
        .selectFrom("platform.currency_exchange")
        .select(["transaction_id as transactionId", "stitches", "beads"])
        .where("account_id", "=", accountId)
        .orderBy("created_at")
        .orderBy("transaction_id")
        .execute(),
  };
}

function readRefusal(body: unknown): RefusedAnswer {
  const { code, details } = errorEnvelopeSchema.parse(body).error;
  return { code, ...(details !== undefined && { details }) };
}

export type TestExchange = Awaited<ReturnType<typeof startExchange>>;
