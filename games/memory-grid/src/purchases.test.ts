import type { PurchaseKind, PurchaseResult } from "@knit-arcade/game-sdk";
import { expect, test } from "vitest";

import { explainAnswer } from "./purchases.ts";
import { en } from "./texts/en.ts";

type Reason = Extract<PurchaseResult, { status: "declined" }>["reason"];

const explain = (reason: Reason, kind: PurchaseKind) =>
  explainAnswer({ status: "declined", reason }, kind, en);

test.each<[Reason, string, boolean, boolean]>([
  ["cancelled", "Nothing was bought", false, false],
  ["expired", "The time to decide was over", false, true],
  ["insufficient_balance", "not have enough beads", true, true],
  ["not_available", "not available any more", false, false],
  ["purchase_in_progress", "Another decision", true, true],
  ["sign_in_required", "need an account", false, false],
  ["unavailable", "did not work", true, true],
])("The answer %s is explained", (reason, text, again, againForExtraAttempt) => {
  expect(explain(reason, "continue")).toEqual({
    text: expect.stringContaining(text),
    canAskAgain: again,
  });
  expect(explain(reason, "extra_attempt").canAskAgain).toBe(againForExtraAttempt);
});

test("A completed purchase says nothing, because the next state shows it", () => {
  expect(explainAnswer({ status: "completed" }, "continue", en)).toEqual({
    text: "",
    canAskAgain: false,
  });
});
