import { type Exchange, type ExchangeQuote, exchangeSchema } from "@knit-arcade/contracts";
import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { observeGuest } from "../account/player-change.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { readAfterExchange } from "./get-exchange.ts";

/** What the player was shown for their confirmation, with the key that all its repetitions share. */
interface ExchangeIntent {
  readonly key: string;
  readonly quote: ExchangeQuote;
}

export type Outcome =
  | { readonly kind: "done"; readonly exchange: Exchange }
  | { readonly kind: "refused"; readonly error: PlatformError };

/** Where the page stands with the exchange. Only in the first stage it may offer a new one. */
type PendingExchange =
  | { readonly stage: "none"; readonly outcome?: Outcome }
  | {
      /** Not sent yet, on its way, or without an answer that says whether it was carried out. */
      readonly stage: "asked" | "sent" | "unknown";
      readonly intent: ExchangeIntent;
      readonly isShown: boolean;
    }
  /** The answer is known. Balances and history are read again, or could not be read. */
  | { readonly stage: "reading" | "unread"; readonly outcome: Outcome };

/** An answer with one of these codes comes after the platform has looked for the key. Every other one says nothing about it. */
const DECIDED = new Set([
  "idempotency_conflict",
  "part_closed",
  "quote_outdated",
  "exchange_limit_reached",
  "insufficient_balance",
]);

const NOTHING: PendingExchange = { stage: "none" };
/** Belongs to the open document, so that it is still there after a look at another page. The server never changes it. */
let current: PendingExchange = NOTHING;
const listeners = new Set<() => void>();

function change(next: PendingExchange): void {
  current = next;
  for (const listener of listeners) listener();
}

export function usePendingExchange(): PendingExchange {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => NOTHING,
  );
}

/** Opens the confirmation with a new key, unless an earlier exchange is not finished. */
export function askForConfirmation(quote: ExchangeQuote): void {
  if (current.stage !== "none") return;
  change({ stage: "asked", intent: { key: crypto.randomUUID(), quote }, isShown: true });
}

/** Forgets an exchange that was never sent. Every other one is kept until its result is known. */
export function closeConfirmation(intent: ExchangeIntent): void {
  // A dialog says a moment late that it was closed.
  if (!("intent" in current) || current.intent !== intent) return;
  change(current.stage === "asked" ? NOTHING : { ...current, isShown: false });
}

export function openConfirmation(): void {
  if ("intent" in current) change({ ...current, isShown: true });
}

/** Sends the exchange or repeats it with the same key. A request that is on its way is not sent twice. */
// [impl:currency-exchange/fr-015#1]
export async function sendExchange(client: QueryClient): Promise<void> {
  if (current.stage !== "asked" && current.stage !== "unknown") return;
  const { intent } = current;
  change({ ...current, stage: "sent" });
  const outcome = await requestExchange(intent);
  if (outcome !== undefined) await readOutcome(client, outcome);
  // The player may have closed the dialog meanwhile, so the state from before counts no more.
  else if ("intent" in current) change({ ...current, stage: "unknown" });
}

/** The outcome, or nothing if the answer does not say whether the exchange was carried out. */
async function requestExchange({ key, quote }: ExchangeIntent): Promise<Outcome | undefined> {
  try {
    const exchange = await askPlatform("/exchange", {
      method: "POST",
      body: { stitches: quote.stitches, beads: quote.beads },
      idempotencyKey: key,
      schema: exchangeSchema,
    });
    return { kind: "done", exchange };
  } catch (error) {
    if (!(error instanceof PlatformError)) return undefined;
    if (error.code === "sign_in_required") observeGuest();
    return DECIDED.has(error.code) ? { kind: "refused", error } : undefined;
  }
}

/** The next exchange has to wait until the page shows what this one changed. */
export async function readOutcome(client: QueryClient, outcome: Outcome): Promise<void> {
  change({ stage: "reading", outcome });
  const isRead = await readAfterExchange(client);
  change({ stage: isRead ? "none" : "unread", outcome });
}
