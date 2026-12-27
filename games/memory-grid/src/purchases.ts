import type { PurchaseKind, PurchaseResult, Purchases } from "@knit-arcade/game-sdk";

import { create, createButton, write } from "./dom.ts";
import type { Texts } from "./texts/index.ts";

type Reason = Extract<PurchaseResult, { status: "declined" }>["reason"];

/** What an answer means for the player: a text, and whether asking again makes sense. */
export interface Explanation {
  readonly text: string;
  readonly canAskAgain: boolean;
}

const REPEATABLE: Readonly<Record<Reason, (kind: PurchaseKind) => boolean>> = {
  // The page would not ask again for the same occasion.
  cancelled: () => false,
  // The offer is over, and an extra attempt is not.
  expired: (kind) => kind === "extra_attempt",
  insufficient_balance: () => true,
  not_available: () => false,
  purchase_in_progress: () => true,
  sign_in_required: () => false,
  unavailable: () => true,
};

export function explainAnswer(
  answer: PurchaseResult,
  kind: PurchaseKind,
  texts: Texts,
): Explanation {
  // The next event of the platform changes what is shown.
  if (answer.status === "completed") return { text: "", canAskAgain: false };
  const { reason } = answer;
  return { text: texts.declined[reason], canAskAgain: REPEATABLE[reason](kind) };
}

interface PurchaseOptions {
  readonly kind: PurchaseKind;
  readonly purchases: Purchases;
  readonly label: string;
  readonly texts: Texts;
  /** Told while the player decides on the page. */
  readonly onWaiting?: (isWaiting: boolean) => void;
}

/** A control that asks the platform for a purchase, and explains its answer. The price is only shown there. */
export function createPurchase({ kind, purchases, label, texts, onWaiting }: PurchaseOptions) {
  const answer = create("p", { class: "answer", attributes: { role: "alert" } });
  const button = createButton(label, () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    void ask();
  });
  button.classList.add("main");

  // It keeps the focus while the page decides, so it is not really disabled.
  const setWaiting = (isWaiting: boolean): void => {
    button.setAttribute("aria-disabled", String(isWaiting));
    onWaiting?.(isWaiting);
  };

  async function ask(): Promise<void> {
    setWaiting(true);
    write(answer, texts.asking);
    const result = await purchases
      .request(kind)
      .catch((): PurchaseResult => ({ status: "declined", reason: "unavailable" }));
    const { text, canAskAgain } = explainAnswer(result, kind, texts);
    write(answer, text);
    setWaiting(false);
    button.hidden = !canAskAgain;
  }
  return { button, answer };
}
