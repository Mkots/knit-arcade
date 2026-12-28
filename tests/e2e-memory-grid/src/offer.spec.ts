import { expect, test } from "@playwright/test";

import { cardOf, openInStandIn } from "./host-stand-in.ts";
import { CONTINUED, OUT_OF_MISMATCHES } from "./views.ts";

// [test:memory-grid/fr-012#1]
test.describe("The offer names the score, the three mismatches, the limit of 400 and the time left", () => {
  test("and asks the platform for the continue", async ({ page }) => {
    await page.clock.install();
    const { promise: decided, resolve: decide } = Promise.withResolvers<undefined>();
    const host = await openInStandIn(page, {
      mode: "paid",
      onReady: async ({ start, emit }) => {
        await start(OUT_OF_MISMATCHES);
        await emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 3 });
      },
      answers: {
        "purchase.request": async () => {
          await decided;
          return { status: "completed" };
        },
      },
    });
    const { game } = host;
    const offer = game.locator("section");
    await expect(offer.getByRole("heading", { name: "Out of mismatches" })).toBeVisible();
    await expect(offer).toContainText("Your score is 250.");
    await expect(offer).toContainText("3 more mismatches");
    await expect(offer).toContainText("You can still reach 400 at most.");
    await expect(offer).toContainText("30 seconds to decide");
    await page.clock.runFor(12_000);
    await expect(offer).toContainText("18 seconds to decide");
    await expect(cardOf(game, 16)).toBeDisabled();

    const ask = offer.getByRole("button", { name: "Continue" });
    const end = offer.getByRole("button", { name: "End the attempt" });
    await expect(offer.getByRole("button")).toHaveCount(2);
    await ask.click();
    // Both wait for the answer, so nothing is asked twice.
    await expect(ask).toBeDisabled();
    await expect(end).toBeDisabled();
    await ask.click({ force: true });
    await end.click({ force: true });
    decide(undefined);
    await host.show(CONTINUED);
    await expect(offer).toBeHidden();
    await expect(game.getByRole("definition").nth(1)).toHaveText("3");
    await expect(cardOf(game, 16)).toBeEnabled();
    expect(host.requests.slice(2)).toEqual([
      { method: "purchase.request", payload: { kind: "continue" } },
    ]);
  });

  test("and ends the attempt", async ({ page }) => {
    const host = await openInStandIn(page, {
      mode: "paid",
      onReady: async ({ start, emit }) => {
        await start(OUT_OF_MISMATCHES);
        await emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 1 });
      },
    });
    await host.game.getByRole("button", { name: "End the attempt" }).click();
    await expect.poll(() => host.requests.at(-1)).toEqual({ method: "play.exit", payload: {} });
    await host.end("defeated", 250);
    await expect(host.game.getByText("Score 250", { exact: true })).toBeVisible();
  });
});
