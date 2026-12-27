import { type Currency, walletHistorySchema, walletSchema } from "@knit-arcade/contracts";
import { infiniteQueryOptions, type QueryClient, queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";

import { loadInTime } from "../app-shell/section.tsx";
import { askPlatform } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { readWalletOnServer } from "./read-wallet.server.ts";

/** The first part of the key of everything that a change of a balance outdates. */
export const WALLET = "wallet";
const FIRST_PAGE = "";

/** Both balances and the state of the refill. The header of every page and the page of the wallet share them. */
export const walletQuery = queryOptions({
  queryKey: [WALLET],
  queryFn: ({ signal }) =>
    loadInTime(
      (limited) => askPlatform("/wallet", { schema: walletSchema, signal: limited }),
      signal,
    ),
  retry: false,
});

interface HistoryFilter {
  readonly currency: Currency | undefined;
  readonly language: Language;
}

/** The transactions of the player, page by page. After a change, all pages that are shown are read again, so that none has a gap. */
export const historyQuery = ({ currency, language }: HistoryFilter) =>
  infiniteQueryOptions({
    queryKey: [WALLET, "transactions", currency ?? "all", language],
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({
        locale: language,
        ...(currency !== undefined && { currency }),
        ...(pageParam !== FIRST_PAGE && { cursor: pageParam }),
      });
      return loadInTime(
        (limited) =>
          askPlatform(`/wallet/transactions?${query.toString()}`, {
            schema: walletHistorySchema,
            signal: limited,
          }),
        signal,
      );
    },
    initialPageParam: FIRST_PAGE,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    retry: false,
  });

/** For the loader of the frame. Only the server has to know the balances before the page is there. */
export const loadWallet = createIsomorphicFn()
  .server(() => readWalletOnServer())
  .client(() => Promise.resolve(undefined));

/** Reads the balances, the history and the state of the exchange again. For every feature that changes a balance. */
export async function refreshWallet(client: QueryClient): Promise<void> {
  await client.invalidateQueries({ queryKey: [WALLET] });
}
