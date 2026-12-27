import {
  exchangeQuoteSchema,
  type ExchangeState,
  exchangeStateSchema,
} from "@knit-arcade/contracts";
import { type QueryClient, queryOptions } from "@tanstack/react-query";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import { refreshWallet, WALLET } from "../wallet/wallet-query.ts";

const QUOTE = "exchange-quote";

/** A part of the wallet, so that everything that changes a balance outdates it as well. */
export const exchangeQuery = queryOptions({
  queryKey: [WALLET, "exchange"],
  queryFn: ({ signal }) =>
    loadInTime(
      (limited) => askPlatform("/exchange", { schema: exchangeStateSchema, signal: limited }),
      signal,
    ),
  retry: false,
});

/** The preview of the platform for an amount. It belongs to one state, and another state needs a new one. */
export const quoteQuery = (stitches: number, { rate, balances, limit }: ExchangeState) =>
  queryOptions({
    queryKey: [QUOTE, stitches, { rate, balances, limit }],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/exchange/quote?stitches=${stitches}`, {
            schema: exchangeQuoteSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** Reads everything again that an exchange changes. Tells whether the page knows the balances and the history now. */
export async function readAfterExchange(client: QueryClient): Promise<boolean> {
  await Promise.all([refreshWallet(client), client.invalidateQueries({ queryKey: [QUOTE] })]);
  return client
    .getQueryCache()
    .findAll({ queryKey: [WALLET], type: "active" })
    .every(({ state }) => state.status === "success");
}
