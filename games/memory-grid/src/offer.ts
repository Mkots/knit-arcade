import { HIGHEST_AFTER_CONTINUE } from "./announcer.ts";
import type { ClientState } from "./client-state.ts";
import { create, createButton, write } from "./dom.ts";
import type { PanelContent, PanelTools } from "./panel.ts";
import { createPurchase } from "./purchases.ts";

type Offered = Extract<ClientState, { screen: "offered" }>;

/** The decision after the last allowed mismatch. */
// [impl:memory-grid/fr-012#1]
export function createOffer(
  { view, remainingMs }: Offered,
  { texts, play, purchases }: PanelTools,
): PanelContent {
  const endsAt = performance.now() + remainingMs;
  const time = create("p", { class: "deadline" });
  // Only shown. The platform decides when the offer is over.
  const showTime = (): void => {
    const left = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
    write(time, texts.offerTime(left));
  };
  showTime();
  const timer = setInterval(showTime, 250);

  const end = createButton(texts.endAttempt, () => {
    if (end.getAttribute("aria-disabled") !== "true") play.exit().catch(() => undefined);
  });
  const purchase =
    purchases &&
    createPurchase({
      kind: "continue",
      purchases,
      label: texts.continue,
      texts,
      onWaiting: (isWaiting) => end.setAttribute("aria-disabled", String(isWaiting)),
    });
  return {
    title: texts.offerTitle,
    body: [
      create("p", { class: "total", text: texts.offerScore(view.score) }),
      create("p", { text: `${texts.offerEffect} ${texts.offerLimit(HIGHEST_AFTER_CONTINUE)}` }),
      time,
      ...(purchase === undefined ? [] : [purchase.answer]),
      create("div", { class: "actions" }, ...(purchase ? [purchase.button] : []), end),
    ],
    remove: () => clearInterval(timer),
  };
}
