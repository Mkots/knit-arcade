import type { MethodResults } from "@knit-arcade/game-protocol";
import { expect, test } from "@playwright/test";

import { cardOf, expectBoard, openInStandIn } from "./host-stand-in.ts";
import { COMPLETED, START, TIME_OVER } from "./views.ts";

type Declined = Extract<MethodResults["purchase.request"], { status: "declined" }>;

const EXPLANATIONS: readonly (readonly [Declined["reason"], string])[] = [
  ["cancelled", "Nothing was bought."],
  ["expired", "The time to decide was over. Nothing was bought."],
  ["insufficient_balance", "You do not have enough beads."],
  ["not_available", "This is not available any more."],
  ["purchase_in_progress", "Another decision is still open."],
  ["sign_in_required", "You need an account for this."],
  ["unavailable", "This did not work. The arcade shows whether something was paid."],
];

// [test:memory-grid/fr-013#1]
test.describe("The result shows its parts, and an extra attempt deals a new board", () => {
  test("after all pairs", async ({ page }) => {
    const host = await openInStandIn(page, {
      mode: "paid",
      onReady: async ({ start, end }) => {
        await start(COMPLETED);
        await end("completed", 820);
      },
      answers: { "purchase.request": () => ({ status: "completed" }) },
    });
    const { game } = host;
    const result = game.locator("section");
    await expect(result.getByRole("heading", { name: "All pairs found" })).toBeVisible();
    await expect(result).toContainText("Score 820");
    await expect(result.getByRole("term")).toHaveText(["8 pairs", "7 mismatches left"]);
    await expect(result.getByRole("definition")).toHaveText(["400", "420"]);

    await result.getByRole("button", { name: "Play an extra attempt" }).click();
    await expect
      .poll(() => host.requests.at(-1))
      .toEqual({ method: "purchase.request", payload: { kind: "extra_attempt" } });
    await host.start();
    await expect(result).toBeHidden();
    await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
    await expect(cardOf(game, 1)).toBeEnabled();
  });

  test("after the time ran out", async ({ page }) => {
    const { game } = await openInStandIn(page, {
      mode: "paid",
      onReady: async ({ start, end }) => {
        await start(TIME_OVER);
        await end("defeated", 250);
      },
    });
    const result = game.locator("section");
    await expect(result.getByRole("heading", { name: "Time is up" })).toBeVisible();
    await expect(result.getByRole("definition")).toHaveText(["250", "0"]);
    await expect(result).toContainText("Mismatches left count when all pairs are found");
  });
});

// [test:memory-grid/fr-013-declined#1]
test("A declined extra attempt is explained, and the result stays", async ({ page }) => {
  let reason: Declined["reason"] = "unavailable";
  const host = await openInStandIn(page, {
    mode: "paid",
    answers: { "purchase.request": () => ({ status: "declined", reason }) },
  });
  const result = host.game.locator("section");
  for (const [next, explanation] of EXPLANATIONS) {
    reason = next;
    await host.start(TIME_OVER);
    await host.end("defeated", 250);
    await result.getByRole("button", { name: "Play an extra attempt" }).click();
    await expect(result.getByRole("alert"), next).toHaveText(explanation);
    await expect(result).toContainText("Score 250");
  }
});

// [test:memory-grid/fr-013-demo#1]
test("After a demo, another attempt starts without a purchase", async ({ page }) => {
  const host = await openInStandIn(page);
  const { game } = host;
  await expectBoard(game);
  await host.show(COMPLETED);
  await host.end("completed", 820);
  await game.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.locator("section")).toBeHidden();
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: face down");
  await expect(game.getByRole("definition").first()).toHaveText(`${START.pairs} of 8`);
  expect(host.requests.map(({ method }) => method)).toEqual([
    "progress.list",
    "play.ready",
    "play.ready",
  ]);
});
