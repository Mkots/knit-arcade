import type { Purchase } from "./client-state.ts";
import { createCountdown } from "./countdown.ts";
import { button, element, heading, setText } from "./elements.ts";
import type { Part } from "./model.ts";
import type { Texts } from "./texts/en.ts";

/** After these, asking again leads to the same answer. */
const FINAL: ReadonlySet<Purchase> = new Set(["cancelled", "not_available", "sign_in_required"]);

export function canAskAgain(purchase: Purchase): boolean {
  return !FINAL.has(purchase);
}

/** What the platform said to a purchase, or nothing before the first one. */
export function describePurchase(purchase: Purchase, texts: Texts): string {
  if (purchase === "idle") return "";
  return purchase === "asking" ? texts.offer.asking : texts.declined[purchase];
}

/** A defeated player goes on with a continue, or ends the run. */
export function createOffer(actions: { accept: () => void; decline: () => void }): Part {
  const title = heading("h2");
  const text = element("p");
  const timeLeft = element("p", { class: "time" });
  const answer = element("output");
  const accept = button(actions.accept, { class: "main" });
  const decline = button(actions.decline);
  const countdown = createCountdown(timeLeft);

  return {
    element: element(
      "section",
      { class: "panel" },
      title,
      text,
      timeLeft,
      answer,
      element("div", { class: "row" }, accept, decline),
    ),
    show: ({ state, language: { texts }, hasPurchases }) => {
      if (state.stage !== "offered") return countdown.stop();
      countdown.start(state.endsAt, texts.offer.timeLeft);
      setText(title, texts.offer.title);
      setText(text, texts.offer.text);
      setText(answer, describePurchase(state.purchase, texts));
      setText(accept, texts.offer.accept);
      setText(decline, texts.offer.decline);
      accept.hidden = !hasPurchases || !canAskAgain(state.purchase);
      accept.setAttribute("aria-disabled", String(state.purchase === "asking"));
    },
  };
}
