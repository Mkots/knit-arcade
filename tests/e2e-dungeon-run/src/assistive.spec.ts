import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { expect, test } from "@playwright/test";

import { openGame, openRun, PREFERENCES, WITHOUT_PICTURES } from "./game-page.ts";
import { DEFEATED, FIGHT, VIEW } from "./views.ts";

// [test:dungeon-run/fr-015#1]
test.describe("A turn is described once with the health that is left", () => {
  test("in one sentence, and never again when only the time passes", async ({ page }) => {
    const { game, show } = await openRun(page);
    const told = game.locator(".told");
    await expect(told).toHaveRole("status");
    // The state after a reload does not repeat its last turn.
    await expect(told).toHaveText("");
    const changes = await told.evaluateHandle((output) => {
      const seen: string[] = [];
      new MutationObserver(() => seen.push(output.textContent ?? "")).observe(output, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      return seen;
    });
    await show(FIGHT);
    const sentence = "You hit the moth, and it is gone. A button beetle hits you. 5 health left.";
    await expect(told).toHaveText(sentence);
    await show({ ...FIGHT, secondsLeft: FIGHT.secondsLeft - 1 });
    await expect(game.locator("[data-field=time] dd")).toHaveText("8:19");
    expect(await changes.jsonValue()).toEqual([sentence]);
  });

  test("beside the floor in words", async ({ page }) => {
    const { game } = await openRun(page);
    await game.getByText("The floor in words").click();
    await expect(game.locator(".words").getByRole("listitem")).toHaveText([
      "Your hero: row 4, column 4 of 7",
      "Above: free",
      "Right: free",
      "Below: free",
      "Left: free",
      "Staircase: 3 right, 3 up",
      "Open chest: 3 left, 3 down",
      "Moth, 1 health, acts next turn: 3 up",
      "Button beetle, 2 health, rests next turn: 3 right, 3 down",
    ]);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`and nothing breaks a rule of WCAG in the ${theme} theme`, async ({ page }) => {
      const host = await openGame(page, {
        mode: "paid",
        preferences: { ...PREFERENCES, theme, reducedMotion: true },
      });
      const { game } = host;
      expect(await findAccessibilityViolations(page)).toEqual([]);
      await game.getByRole("button", { name: "How to play" }).click();
      expect(await findAccessibilityViolations(page)).toEqual([]);
      await game.getByRole("button", { name: "Skip" }).click();
      await game.getByRole("button", { name: "Start the run" }).click();
      await game.getByText("The floor in words").click();
      expect(await findAccessibilityViolations(page)).toEqual([]);
      await host.show(DEFEATED);
      await host.emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 2 });
      await expect(game.getByRole("button", { name: "Go on" })).toBeVisible();
      expect(await findAccessibilityViolations(page)).toEqual([]);
      await host.end("defeated", 360);
      await expect(game.getByRole("table")).toBeVisible();
      expect(await findAccessibilityViolations(page)).toEqual([]);
    });
  }
});

// [test:dungeon-run/fr-015-no-picture#1]
test("The browser cannot draw the picture", async ({ page }) => {
  await page.addInitScript(WITHOUT_PICTURES);
  const host = await openRun(page);
  const { game } = host;
  await expect(game.getByText("Your browser cannot draw the picture.")).toBeVisible();
  await expect(game.locator(".floor")).toBeHidden();
  await expect(game.getByText("Your hero: row 4, column 4 of 7")).toBeVisible();
  await game.getByRole("button", { name: "Up", exact: true }).click();
  await expect.poll(host.commands).toEqual([{ kind: "move", direction: "up" }]);
  const hero = { x: 3, y: 2 };
  await host.show({ ...VIEW, turn: 41, hero, lastTurn: [{ type: "stepped", direction: "up" }] });
  await expect(game.getByText("You step up. 7 health left.")).toBeVisible();
  await expect(game.getByText("Your hero: row 3, column 4 of 7")).toBeVisible();
});
