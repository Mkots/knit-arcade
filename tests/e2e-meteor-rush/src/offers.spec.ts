import type { MethodResults } from "@knit-arcade/game-protocol";
import { expect, type Page, test } from "@playwright/test";

import { LOST, openInStandIn, START, stopClock } from "./host-stand-in.ts";

type Answer = MethodResults["purchase.request"];

const PURCHASE = "purchase.request";
const RUN = { mode: "paid", resumed: false, remainingMs: 870_000 } as const;

/** A paid run whose last life was lost after 45 seconds, with these answers to the requests to buy something. */
async function openOffer(
  page: Page,
  buy: () => Answer | Promise<Answer>,
  { isClockStopped = false } = {},
) {
  if (isClockStopped) await page.clock.install();
  const host = await openInStandIn(page, { mode: "paid", answers: { [PURCHASE]: buy } });
  if (isClockStopped) await stopClock(page);
  await host.show(LOST);
  await host.emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 });
  const offer = host.game.locator(".panel");
  await expect(offer.getByRole("heading", { name: "No lives left" })).toBeVisible();
  return {
    ...host,
    offer,
    goOn: offer.getByRole("button", { name: "Continue with 1 life" }),
    end: offer.getByRole("button", { name: "End the run" }),
  };
}

// [test:meteor-rush/fr-014#1]
test.describe("The offer shows its time, the score and the highest score that is left", () => {
  test("and goes on only after the confirmation", async ({ page }) => {
    const { promise: decided, resolve: decide } = Promise.withResolvers<undefined>();
    const { offer, goOn, end, show, game, requests, count } = await openOffer(
      page,
      async () => {
        await decided;
        return { status: "completed" };
      },
      { isClockStopped: true },
    );
    await expect(offer).toContainText("Your score is 600.");
    await expect(offer).toContainText("you can still reach 2250.");
    await expect(offer).toContainText("30 seconds to decide");
    await page.clock.fastForward(12_000);
    await expect(offer).toContainText("18 seconds to decide");

    await goOn.click();
    await expect(offer).toContainText("The arcade is asking you…");
    await expect(goOn).toBeDisabled();
    await expect(end).toBeDisabled();
    // Neither a second click nor steering does something in the meantime.
    await goOn.click({ force: true });
    await end.click({ force: true });
    await page.keyboard.press("ArrowLeft");
    decide(undefined);
    await page.clock.fastForward(1000);
    await expect(game.getByRole("definition").first()).toHaveText("0");
    await expect(offer).toBeVisible();

    await show({ ...LOST, step: 901, lives: 1, isProtected: true, meteors: [] });
    await expect(offer).toBeHidden();
    await expect(game.getByRole("definition")).toHaveText(["1", "75 s", "600"]);
    expect(requests.filter(({ method }) => method === PURCHASE)).toEqual([
      { method: PURCHASE, payload: { kind: "continue" } },
    ]);
    expect(count("play.exit")).toBe(0);
  });

  test("and is declined with a button", async ({ page }) => {
    const {
      end,
      goOn,
      count,
      end: _,
      emit,
      game,
    } = await openOffer(page, () => {
      throw new Error("Nobody wanted to buy something");
    });
    await end.click();
    await expect.poll(() => count("play.exit")).toBe(1);
    await expect(goOn).toBeDisabled();
    await emit("play.ended", { outcome: "defeated", score: 600, performance: 250 });
    await expect(game.getByRole("heading", { name: "The meteors got you" })).toBeVisible();
    expect(count(PURCHASE)).toBe(0);
  });

  test("and cannot be bought when its time is over", async ({ page }) => {
    const { offer, goOn, end } = await openOffer(page, () => ({ status: "completed" }), {
      isClockStopped: true,
    });
    await page.clock.fastForward(30_500);
    await expect(offer).toContainText("The time to decide is over");
    await expect(goOn).toHaveCount(0);
    await expect(end).toBeEnabled();
  });

  for (const { reason, message, canAskAgain } of [
    { reason: "cancelled", message: "Nothing was bought.", canAskAgain: false },
    { reason: "expired", message: "The time was over. Nothing was bought.", canAskAgain: false },
    { reason: "not_available", message: "This is not available now.", canAskAgain: false },
    { reason: "sign_in_required", message: "You have to sign in for this.", canAskAgain: false },
    { reason: "purchase_in_progress", message: "It did not work.", canAskAgain: true },
    { reason: "unavailable", message: "It did not work.", canAskAgain: true },
  ] as const) {
    test(`and explains the answer ${reason}`, { tag: "@desktop" }, async ({ page }) => {
      const { offer, goOn, end, game } = await openOffer(page, () => ({
        status: "declined",
        reason,
      }));
      await goOn.click();
      await expect(offer).toContainText(message);
      await expect(offer).toContainText("Your score is 600.");
      await expect(goOn).toHaveCount(canAskAgain ? 1 : 0);
      await expect(end).toBeEnabled();
      await expect(game.getByRole("definition").first()).toHaveText("0");
    });
  }
});

// [test:meteor-rush/fr-014-declined#1]
test("A continue is declined because the balance is too low", async ({ page }) => {
  const { offer, goOn, game, count } = await openOffer(page, () => ({
    status: "declined",
    reason: "insufficient_balance",
  }));
  await goOn.click();
  await expect(offer).toContainText("You have not enough beads. Nothing was bought.");
  await expect(offer).toContainText(/\d+ seconds to decide/);
  await expect(game.getByRole("definition").first()).toHaveText("0");
  // Perhaps there are more beads now.
  await expect(goOn).toBeEnabled();
  await goOn.click();
  await expect.poll(() => count(PURCHASE)).toBe(2);
});

// [test:meteor-rush/fr-014-attempt#1]
test("An extra attempt starts a new run in the same frame", async ({ page }) => {
  const answers: Answer[] = [
    { status: "declined", reason: "insufficient_balance" },
    { status: "completed" },
  ];
  const host = await openInStandIn(page, {
    mode: "paid",
    answers: { [PURCHASE]: () => answers.shift() ?? { status: "declined", reason: "cancelled" } },
  });
  const { game } = host;
  await host.show(LOST);
  await host.end("defeated", 600, 250);
  const result = game.locator(".panel");
  const again = result.getByRole("button", { name: "Ask for another attempt" });
  await expect(result).toContainText("600 of 2400 points");
  await expect(result).toContainText("Performance 250 of 1000");
  await expect(result).toContainText("45 seconds, 2 stars, 3 hits");

  await again.click();
  await expect(result).toContainText("You have not enough beads. Nothing was bought.");
  await expect(result).toContainText("600 of 2400 points");
  await again.click();
  await expect.poll(() => host.count(PURCHASE)).toBe(2);
  // The answer alone does not start anything.
  await expect(result).toBeVisible();
  await host.emit("play.started", RUN);
  await host.show(START);
  await expect(result).toBeHidden();
  await expect(game.getByRole("definition")).toHaveText(["3", "120 s", "0"]);
  expect(host.requests.at(-1)).toEqual({ method: PURCHASE, payload: { kind: "extra_attempt" } });
  // The page starts the new run, and the frame stays.
  expect(host.count("play.ready")).toBe(1);
});
