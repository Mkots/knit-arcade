import type { MethodPayloads, MethodResults } from "@knit-arcade/game-protocol";

import type { PaidSession } from "./services.ts";

export type PurchaseKind = MethodPayloads["purchase.request"]["kind"];
type PurchaseResult = MethodResults["purchase.request"];
export type DeclineReason = Extract<PurchaseResult, { status: "declined" }>["reason"];

/** What the player confirms or refuses, outside of the frame. */
export interface PurchaseQuestion {
  readonly kind: PurchaseKind;
  /** Both in beads, as the platform says them. If the balance is lower, the player can only refuse. */
  readonly price: number;
  readonly balance: number;
  /** Is aborted when the time is over. The question then has to disappear. */
  readonly signal: AbortSignal;
}

/** Shows the question, and resolves with the decision of the player. */
export type ConfirmPurchase = (question: PurchaseQuestion) => Promise<boolean>;

/** The request of a game is answered within this time, which is a bit less than the game waits. */
const DECIDE_WITHIN_MS = 85_000;
const CONFIRM_WITHIN_MS = 60_000;
/** So long the platform may take to know about the offer or the end that the Game Server has told already. */
const QUOTE_WITHIN_MS = 10_000;
const ASK_AGAIN_AFTER_MS = 500;
const PAY_ATTEMPT_MS = 5000;
/** The pauses before a payment without an answer is repeated with the same key. */
const PAY_PAUSES_MS = [1000, 2000, 4000];

/** What can be bought at this moment. A refused occasion is not asked about again. */
export interface Occasion {
  readonly id: string;
  /** When the offer ends, if it does. */
  readonly endsAt?: number;
}

interface PurchaseOptions {
  readonly quote: PaidSession["quote"];
  readonly confirm: ConfirmPurchase;
  readonly now: () => number;
  readonly findOccasion: (kind: PurchaseKind) => Occasion | undefined;
  /** The purchase is paid, and the game goes on with its ticket. */
  readonly onBought: (kind: PurchaseKind, ticket: string | null) => void;
}

export interface Purchases {
  readonly request: (kind: PurchaseKind) => Promise<PurchaseResult>;
  /** Closes an open question without a charge. A payment that has begun goes on. */
  readonly dismiss: () => void;
}

const COMPLETED: PurchaseResult = { status: "completed" };
const TIME_IS_OVER = Symbol("The time is over");

const decline = (reason: DeclineReason): PurchaseResult => ({ status: "declined", reason });

/** The rules of purchases that a game asks for. Nothing is charged before the player has confirmed it outside of the frame. */
export function createPurchases(options: PurchaseOptions): Purchases {
  const { now, findOccasion } = options;
  const refused = new Set<string>();
  let question: AbortController | undefined;
  let isBusy = false;

  const buy = async (kind: PurchaseKind, occasion: Occasion): Promise<PurchaseResult> => {
    const decideUntil = now() + DECIDE_WITHIN_MS;
    const quote = await readQuote(kind);
    if (quote.status === "declined") return decline(quote.reason);

    const { price, balance } = quote;
    const answer = await ask({ kind, price, balance }, occasion);
    if (answer === "expired") return decline("expired");
    if (balance < price) return decline("insufficient_balance");
    if (answer === "refused") {
      refused.add(occasion.id);
      return decline("cancelled");
    }
    const paid = await pay(quote.buy, decideUntil);
    if (paid.status !== "bought") {
      return decline(paid.status === "declined" ? paid.reason : "unavailable");
    }
    options.onBought(kind, paid.ticket);
    return COMPLETED;
  };

  /** Asks the platform for price and balance, until it knows about the occasion as well. */
  const readQuote = async (kind: PurchaseKind): Promise<Exclude<Quote, { status: "pending" }>> => {
    const askUntil = now() + QUOTE_WITHIN_MS;
    for (;;) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one question after the other
      const quote = await within(askUntil - now(), options.quote(kind));
      if (quote === TIME_IS_OVER) return { status: "declined", reason: "unavailable" };
      if (quote.status !== "pending") return quote;
      if (now() + ASK_AGAIN_AFTER_MS >= askUntil || findOccasion(kind) === undefined) {
        return { status: "declined", reason: "not_available" };
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- the pause between two questions
      await pause(ASK_AGAIN_AFTER_MS);
    }
  };

  const ask = async (
    content: Omit<PurchaseQuestion, "signal">,
    { endsAt = Infinity }: Occasion,
  ): Promise<"confirmed" | "refused" | "expired"> => {
    // The offer may have ended while the price was read.
    if (findOccasion(content.kind) === undefined) return "expired";
    const controller = new AbortController();
    question = controller;
    const { signal } = controller;
    const closed = Promise.withResolvers<typeof TIME_IS_OVER>();
    signal.addEventListener("abort", () => closed.resolve(TIME_IS_OVER));
    const timer = setTimeout(
      () => controller.abort(),
      Math.max(0, Math.min(CONFIRM_WITHIN_MS, endsAt - now())),
    );
    const answer = await Promise.race([options.confirm({ ...content, signal }), closed.promise]);
    clearTimeout(timer);
    question = undefined;
    if (answer === TIME_IS_OVER) return "expired";
    return answer ? "confirmed" : "refused";
  };

  // [impl:game-integration/fr-014#1]
  const pay = async (attempt: Buy, until: number): Promise<Awaited<ReturnType<Buy>>> => {
    const key = crypto.randomUUID();
    for (const wait of [0, ...PAY_PAUSES_MS]) {
      if (now() + wait >= until) break;
      // oxlint-disable-next-line eslint/no-await-in-loop -- the same purchase, one attempt after the other
      if (wait > 0) await pause(wait);
      const controller = new AbortController();
      const limit = Math.min(PAY_ATTEMPT_MS, until - now());
      // oxlint-disable-next-line eslint/no-await-in-loop -- the same purchase, one attempt after the other
      const paid = await within(limit, attempt(key, controller.signal));
      if (paid !== TIME_IS_OVER && paid.status !== "unanswered") return paid;
      controller.abort();
    }
    return { status: "unanswered" };
  };

  return {
    // [impl:game-integration/fr-012#1]
    // [impl:game-integration/fr-013#1]
    request: async (kind) => {
      if (isBusy) return decline("purchase_in_progress");
      const occasion = findOccasion(kind);
      if (occasion === undefined) return decline("not_available");
      if (refused.has(occasion.id)) return decline("cancelled");
      isBusy = true;
      try {
        return await buy(kind, occasion);
      } finally {
        isBusy = false;
      }
    },
    dismiss: () => question?.abort(),
  };
}

type Quote = Awaited<ReturnType<PaidSession["quote"]>>;
type Buy = Extract<Quote, { status: "offered" }>["buy"];

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function within<T>(ms: number, work: Promise<T>): Promise<T | typeof TIME_IS_OVER> {
  const { promise, resolve } = Promise.withResolvers<typeof TIME_IS_OVER>();
  const timer = setTimeout(() => resolve(TIME_IS_OVER), Math.max(0, ms));
  try {
    return await Promise.race([work, promise]);
  } finally {
    clearTimeout(timer);
  }
}
