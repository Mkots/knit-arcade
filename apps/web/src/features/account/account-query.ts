import { type Account, accountStateSchema } from "@knit-arcade/contracts";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { useEffect } from "react";

import { askPlatform } from "../gateway/ask-platform.ts";
import { observePlayer } from "./player-change.ts";
import { readAccountOnServer } from "./read-account.server.ts";

/** Who the visitor is. During a failure of the platform, nobody knows. */
export type Visitor =
  | { readonly status: "known"; readonly account: Account | null }
  | { readonly status: "unavailable" };

async function askAccount(signal?: AbortSignal): Promise<Account | null> {
  const { account } = await askPlatform("/account", {
    schema: accountStateSchema,
    ...(signal !== undefined && { signal }),
  });
  return account;
}

const readAccount = createIsomorphicFn()
  .server(() => readAccountOnServer())
  .client(() => askAccount());

const accountQuery = queryOptions({
  queryKey: ["account"],
  queryFn: ({ signal }) => askAccount(signal),
  retry: false,
});

/** For the loader of a page, on the server and in the browser. */
export async function loadVisitor(): Promise<Visitor> {
  try {
    return { status: "known", account: await readAccount() };
  } catch {
    return { status: "unavailable" };
  }
}

/** The account of the open page. If it turns out to be another one, the page is left. Nobody is asked about a guest. */
export function useAccount(initial: Account | null): Account | null {
  const { data } = useQuery({
    ...accountQuery,
    initialData: initial,
    enabled: initial !== null,
  });
  const nickname = data?.nickname ?? null;
  useEffect(() => observePlayer(nickname), [nickname]);
  return data;
}
