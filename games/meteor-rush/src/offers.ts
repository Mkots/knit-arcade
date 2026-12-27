import { canAsk, type ClientState, type DeclineReason } from "./client-state.ts";
import type { PanelContent } from "./panel.ts";
import type { Texts } from "./texts/en.ts";

/** The offer of a continue after a defeat. The seconds are only shown: the arcade decides when they are over. */
// [impl:meteor-rush/fr-014#1]
export function describeOffer(state: ClientState, texts: Texts, now: number): PanelContent {
  const { view, isLeaving } = state;
  const seconds = Math.max(0, Math.ceil((state.offeredUntil - now) / 1000));
  const isWaiting = isLeaving || state.purchase.status === "asking";
  const goOn = { choice: "continue", label: texts.goOn, isWaiting } as const;
  return {
    name: "offer",
    title: texts.offer,
    lines: [
      texts.offerScore(view?.score ?? 0),
      texts.offerReachable(view?.reachable ?? 0),
      seconds > 0 ? texts.offerLeft(seconds) : texts.offerOver,
    ],
    message: describePurchase(state, texts),
    buttons: [
      ...(canAsk(state, "continue") && seconds > 0 ? [goOn] : []),
      { choice: "exit", label: texts.endRun, isWaiting },
    ],
  };
}

/** What became of the last request to buy something. */
export function describePurchase({ purchase }: ClientState, texts: Texts): string | undefined {
  if (purchase.status === "none") return undefined;
  if (purchase.status === "asking") return texts.asking;
  const messages: Readonly<Record<DeclineReason, string>> = {
    cancelled: texts.cancelled,
    expired: texts.expired,
    insufficient_balance: texts.insufficientBalance,
    not_available: texts.notAvailable,
    sign_in_required: texts.signInRequired,
    purchase_in_progress: texts.purchaseFailed,
    unavailable: texts.purchaseFailed,
  };
  return messages[purchase.reason];
}
