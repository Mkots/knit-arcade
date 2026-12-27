import { expect, test } from "@playwright/test";

import { openGame, openRun } from "./game-page.ts";
import { FIGHT, VIEW, waitOn } from "./views.ts";

const SIZES = [
  { width: 320, height: 480 },
  { width: 412, height: 480 },
  { width: 800, height: 450 },
  { width: 1280, height: 720 },
];

// [test:dungeon-run/fr-014#1]
test.describe("The whole game fits a width of 320 pixels", () => {
  for (const size of SIZES) {
    test(`and ${size.width} by ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      const { game, show } = await openRun(page);
      await expect(game.getByRole("definition")).toHaveText([
        "3 of 5",
        "7 of 10",
        "360",
        "260",
        "8:20",
      ]);
      // With both warnings and the longest sentence of an ordinary turn.
      await show({ ...FIGHT, turnsLeft: 30, secondsLeft: 60 });
      await expect(game.getByText("Only 60 seconds left.")).toBeVisible();
      const parts = [
        ...(await game.getByRole("definition").all()),
        game.locator(".floor"),
        ...(await game.getByRole("group").getByRole("button").all()),
      ];
      for (const part of parts) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one part after the other
        const box = await part.boundingBox();
        if (box === null) throw new Error("A part is not visible");
        expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      }
      const isScrolledSideways = await game
        .locator("html")
        .evaluate(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth);
      expect(isScrolledSideways).toBe(false);
    });
  }

  test("and it warns once at 30 turns and once at 60 seconds", async ({ page }) => {
    const { game, show } = await openRun(page);
    const turns = game.getByText("Only 30 turns left.");
    const time = game.getByText("Only 60 seconds left.");
    await show({ ...waitOn(VIEW), turnsLeft: 31, secondsLeft: 61 });
    await expect(game.locator("[data-field=turns] dd")).toHaveText("31");
    await expect(turns).toHaveCount(0);
    await expect(time).toHaveCount(0);
    // The text stays the same afterwards. Assistive technology reads it only when it changes.
    const changes = await game.locator(".run").evaluateHandle((run) => {
      const seen: string[] = [];
      new MutationObserver((records) => {
        for (const { target } of records) seen.push(target.textContent ?? "");
      }).observe(run.querySelector(".status") ?? run, { childList: true, subtree: true });
      return seen;
    });
    await show({ ...waitOn(VIEW, 2), turnsLeft: 30, secondsLeft: 60 });
    await expect(turns).toBeVisible();
    await expect(time).toBeVisible();
    await show({ ...waitOn(VIEW, 3), turnsLeft: 29, secondsLeft: 59 });
    await expect(game.locator("[data-field=turns] dd")).toHaveText("29");
    const warnings = (await changes.jsonValue()).filter((text) => text.startsWith("Only"));
    expect(warnings.toSorted()).toEqual(["Only 30 turns left.", "Only 60 seconds left."]);
  });
});

// [test:dungeon-run/fr-014-loading#1]
test("The game says that it is loading until the first state arrives", async ({ page }) => {
  const host = await openGame(page, { onReady: () => Promise.resolve() });
  await host.game.getByRole("button", { name: "Start the run" }).click();
  const loading = host.game.getByText("The dungeon is loading…");
  await expect(loading).toBeVisible();
  await host.emit("play.started", { mode: "paid", resumed: false, remainingMs: 870_000 });
  await expect(loading).toBeVisible();
  await host.show(VIEW);
  await expect(loading).toBeHidden();
  await expect(host.game.locator(".floor")).toBeVisible();
});
