import { expect, test } from "@playwright/test";

import { type Host, openRun } from "./game-page.ts";
import { DEFEATED, VIEW, waitOn } from "./views.ts";

const methodsOf = ({ requests }: Host): string[] =>
  requests.map(({ method }) => method).filter((method) => /^(play|purchase)/.test(method));

async function offerContinue(host: Host): Promise<void> {
  await host.show(DEFEATED);
  await host.emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 });
  await expect(
    host.game.getByRole("heading", { name: "Your hero has no health left" }),
  ).toBeFocused();
}

// [test:dungeon-run/fr-019#1]
test.describe("The end screen explains the score, and another attempt starts in the same frame", () => {
  test("after a completed run in a paid session", async ({ page }) => {
    const host = await openRun(page, {
      mode: "paid",
      answers: {
        "purchase.request": () => ({ status: "completed" }),
      },
    });
    const { game } = host;
    await host.show({
      ...waitOn(VIEW),
      floor: 5,
      health: 6,
      chests: 4,
      score: 880,
      lastTurn: [{ type: "floor_cleared" }, { type: "completed" }],
      outcome: "completed",
    });
    await host.end("completed", 880);
    await expect(game.getByRole("heading", { name: "You made it!" })).toBeFocused();
    await expect(game.getByRole("row")).toHaveText([
      "Cleared floors5 × 120600",
      "Opened chests4 × 40160",
      "Health left6 × 20120",
      "Score880",
    ]);
    await expect(game.getByText("This was a demo")).toBeHidden();

    await game.getByRole("button", { name: "Another attempt" }).click();
    await expect(game.getByText("The platform asks you…")).toBeVisible();
    // The game only asked. The platform starts the new run.
    await expect
      .poll(() => host.requests.filter(({ method }) => method === "purchase.request"))
      .toEqual([{ method: "purchase.request", payload: { kind: "extra_attempt" } }]);
    await host.start({ ...VIEW, floor: 1, score: 0 });
    await expect(game.locator("[data-field=floor] dd")).toHaveText("1 of 5");
    expect(methodsOf(host)).toEqual(["play.ready", "purchase.request"]);
  });

  test("and a run is only left after a question", async ({ page }) => {
    const host = await openRun(page, { mode: "paid" });
    const { game } = host;
    const leave = game.getByRole("button", { name: "Leave the run" });
    await leave.click();
    await expect(game.getByRole("heading", { name: "Leave the run?" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await game.getByRole("button", { name: "Keep playing" }).click();
    await expect(game.getByRole("heading", { name: "Leave the run?" })).toBeHidden();
    expect(methodsOf(host)).toEqual(["play.ready"]);

    await leave.click();
    await game.getByRole("button", { name: "Leave", exact: true }).click();
    await expect.poll(() => methodsOf(host)).toEqual(["play.ready", "play.exit"]);
    await host.end("abandoned", 360);
    await expect(game.getByRole("heading", { name: "You left the run" })).toBeFocused();
    await expect(game.getByRole("row").nth(2)).toContainText("Only counts at the end of floor 5");
  });

  test("and a bought continue goes on with the same floor", async ({ page }) => {
    const host = await openRun(page, {
      mode: "paid",
      answers: { "purchase.request": () => ({ status: "completed" }) },
    });
    await offerContinue(host);
    await expect(host.game.getByText("30 seconds left to decide.")).toBeVisible();
    await host.game.getByRole("button", { name: "Go on" }).click();
    await host.show({ ...DEFEATED, health: 5, outcome: null, lastTurn: [{ type: "continued" }] });
    await expect(host.game.getByText("You go on.")).toBeVisible();
    await page.keyboard.press("Space");
    await expect.poll(host.commands).toEqual([{ kind: "wait" }]);
  });
});

// [test:dungeon-run/fr-019-declined#1]
test("The platform declines a continue because of the balance", async ({ page }) => {
  const host = await openRun(page, {
    mode: "paid",
    answers: {
      "purchase.request": () => ({ status: "declined", reason: "insufficient_balance" }),
    },
  });
  const { game } = host;
  const answer = game.getByText("You have too few beads.").filter({ visible: true });
  await offerContinue(host);
  await game.getByRole("button", { name: "Go on" }).click();
  await expect(answer).toBeVisible();
  await expect(game.getByRole("button", { name: "Go on" })).toBeEnabled();
  await expect(game.getByRole("button", { name: "End the run" })).toBeEnabled();

  // The end screen stays in the same way.
  await host.end("defeated", 360);
  await game.getByRole("button", { name: "Another attempt" }).click();
  await expect(answer).toBeVisible();
  await expect(game.getByRole("row", { name: "Score" })).toContainText("360");
  await expect(game.getByRole("button", { name: "Another attempt" })).toBeEnabled();
});

// [test:dungeon-run/fr-019-failed#1]
test("The run ends because of a technical failure", async ({ page }) => {
  const host = await openRun(page, { mode: "paid" });
  await host.end("failed", null);
  const { game } = host;
  await expect(
    game.getByRole("heading", { name: "The game stopped because of a technical problem" }),
  ).toBeFocused();
  await expect(game.getByText("This run has no score.")).toBeVisible();
  await expect(game.getByRole("table")).toBeHidden();
  // The journal does not count it as finished.
  expect(host.requests.filter(({ method }) => method === "storage.save")).toEqual([]);
});

// [test:dungeon-run/fr-019-demo#1]
test("A guest starts another attempt without a purchase", async ({ page }) => {
  const host = await openRun(page, { mode: "demo" });
  const { game } = host;
  await host.show(DEFEATED);
  await host.end("defeated", 360);
  await expect(game.getByText("This was a demo. The result does not count.")).toBeVisible();
  await game.getByRole("button", { name: "Another attempt" }).click();
  await expect(game.locator("[data-field=floor] dd")).toHaveText("3 of 5");
  expect(methodsOf(host)).toEqual(["play.ready", "play.ready"]);
});

// [test:dungeon-run/fr-019-offer-ended#1]
test("The player ends the run while a continue is offered on floor 3 with 3 chests", async ({
  page,
}) => {
  const host = await openRun(page, { mode: "paid" });
  const { game } = host;
  await offerContinue(host);
  await game.getByRole("button", { name: "End the run" }).click();
  // Without another question.
  await expect.poll(() => methodsOf(host)).toEqual(["play.ready", "play.exit"]);
  await host.end("defeated", 360);
  await expect(game.getByRole("heading", { name: "The dungeon wins this time" })).toBeFocused();
  await expect(game.getByRole("row")).toHaveText([
    "Cleared floors2 × 120240",
    "Opened chests3 × 40120",
    "Health leftOnly counts at the end of floor 50",
    "Score360",
  ]);
});
