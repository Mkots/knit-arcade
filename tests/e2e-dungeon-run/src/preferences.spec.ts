import { expect, test } from "@playwright/test";

import { openGame, openRun, PREFERENCES, saved } from "./game-page.ts";
import { VIEW, waitOn } from "./views.ts";

/** Counts the sounds of the game instead of listening to them. */
const SOUND_COUNTER = `
  window.sounds = 0;
  const { start } = OscillatorNode.prototype;
  OscillatorNode.prototype.start = function (...rest) {
    window.sounds += 1;
    return start.apply(this, rest);
  };
`;
const DARK = "rgb(51, 40, 31)";
const LIGHT = "rgb(240, 227, 203)";

/** One step to the right in each turn, from the column on the left. */
const stepTo = (x: number) => ({
  ...waitOn(VIEW, x),
  hero: { x, y: 3 },
  lastTurn: [{ type: "stepped" as const, direction: "right" as const }],
});

// [test:dungeon-run/fr-020#1]
test.describe("Language, theme, sound and motion change during a run", () => {
  test("as the platform says", async ({ page }) => {
    await page.addInitScript(SOUND_COUNTER);
    await page.clock.install();
    const host = await openRun(page, {
      preferences: { ...PREFERENCES, theme: "dark", locale: "fr-CA" },
    });
    const { game } = host;
    const body = game.locator("body");
    const floor = game.locator(".floor");
    const sounds = (): Promise<unknown> => body.evaluate(() => Reflect.get(window, "sounds"));
    await expect(floor).toBeVisible();
    await expect(body).toHaveCSS("background-color", DARK);
    // Nobody has translated the game into French yet.
    await expect(game.locator("html")).toHaveAttribute("lang", "en");
    await expect(game.getByRole("button", { name: "Leave the run" })).toBeVisible();

    // From here on, the time only passes when the test says so.
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    await host.show(stepTo(2));
    await expect(floor).toHaveAttribute("data-moving");
    expect(await sounds()).toBe(0);
    // The animation does not hold the next command back.
    await page.keyboard.press("ArrowRight");
    await expect.poll(host.commands).toHaveLength(1);
    await page.clock.runFor(200);
    await expect(floor).not.toHaveAttribute("data-moving");

    await host.emit("preferences.changed", {
      locale: "en-GB",
      theme: "light",
      sound: true,
      reducedMotion: true,
    });
    await expect(body).toHaveCSS("background-color", LIGHT);
    await host.show(stepTo(3));
    await expect(game.getByText("You step right.")).toBeVisible();
    await expect(game.locator("[data-field=turns] dd")).toHaveText("257");
    await expect(floor).not.toHaveAttribute("data-moving");
    expect(await sounds()).toBe(1);

    await host.emit("preferences.changed", { ...PREFERENCES, sound: false });
    await host.show(stepTo(4));
    await expect(game.locator("[data-field=turns] dd")).toHaveText("256");
    expect(await sounds()).toBe(1);
  });

  test("and without a value it is English, dark and silent", async ({ page }) => {
    await page.addInitScript(SOUND_COUNTER);
    const host = await openRun(page, { preferences: null });
    await expect(host.game.locator("html")).toHaveAttribute("lang", "en");
    await expect(host.game.locator("body")).toHaveCSS("background-color", DARK);
    await host.show(stepTo(2));
    await expect(host.game.getByText("You step right.")).toBeVisible();
    expect(await host.game.locator("body").evaluate(() => Reflect.get(window, "sounds"))).toBe(0);
  });

  test("and the tutorial of the first start can be skipped and opened again", async ({ page }) => {
    const { game, requests } = await openGame(page, {
      answers: { "storage.load": () => saved({}, 0) },
    });
    const tutorial = game.getByRole("dialog");
    await expect(tutorial).toContainText("1 of 4");
    await tutorial.getByRole("button", { name: "Skip" }).click();
    await expect(tutorial).toBeHidden();
    await expect
      .poll(() => requests.filter(({ method }) => method === "storage.save"))
      .toHaveLength(1);

    await game.getByRole("button", { name: "How to play" }).click();
    for (const title of ["Move", "Attack", "Chest", "Stairs"]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one step after the other
      await expect(tutorial.getByRole("heading", { name: title, exact: true })).toBeVisible();
      // oxlint-disable-next-line eslint/no-await-in-loop -- one step after the other
      await tutorial.getByRole("button", { name: title === "Stairs" ? "Got it" : "Next" }).click();
    }
    await expect(tutorial).toBeHidden();
  });
});
