import { expect, type FrameLocator, test } from "@playwright/test";

import { fieldOf, MIDDLE, openInStandIn, PREFERENCES } from "./host-stand-in.ts";
import { compare } from "./pictures.ts";

/** The time in which a change has to arrive. */
const timeout = 1000;

/** Notes the sounds that a visitor would hear, and lets the browser decide whether they are allowed. */
const LISTENER = `
  window.heard = 0;
  const { start } = OscillatorNode.prototype;
  OscillatorNode.prototype.start = function (...rest) {
    if (this.context.state === "running") window.heard += 1;
    return start.apply(this, rest);
  };
`;
const heardIn = (game: FrameLocator) => () =>
  game.locator("html").evaluate(() => Number(Reflect.get(window, "heard")));

// [test:meteor-rush/fr-015#1]
test("Language, theme and sound follow the platform during a run", async ({ page }) => {
  await page.addInitScript(LISTENER);
  const { game, show, emit, requests } = await openInStandIn(page);
  const heard = heardIn(game);
  const root = game.locator("html");
  await page.keyboard.press("ArrowLeft");
  await show(MIDDLE);
  await expect(root).toHaveAttribute("lang", "en");
  await expect(game.locator("body")).toHaveCSS("background-color", "rgb(33, 25, 19)");
  await page.waitForTimeout(200);
  const dark = await fieldOf(game).screenshot();
  await show({ ...MIDDLE, step: 421, collected: 3 });
  expect(await heard()).toBe(0);
  const asked = requests.length;

  await emit("preferences.changed", { ...PREFERENCES, locale: "de", theme: "light", sound: true });
  await expect(game.locator("body")).toHaveCSS("background-color", "rgb(251, 244, 230)", {
    timeout,
  });
  // The first state after the change can be heard, and the field has the colours of the theme.
  await expect
    .poll(async () => {
      await show({ ...MIDDLE, step: 422, collected: 3 });
      await show({ ...MIDDLE, step: 423, collected: 4 });
      return heard();
    })
    .toBeGreaterThan(0);
  const light = await fieldOf(game).screenshot();
  expect((await compare(page, dark, light))?.roundness).toBeGreaterThan(0.4);
  await expect(root).toHaveAttribute("lang", "en");
  await expect(game.getByRole("definition")).toHaveText(["2", "99 s", "310"]);

  await emit("preferences.changed", { ...PREFERENCES, sound: false });
  const before = await heard();
  await show({ ...MIDDLE, step: 424, collected: 5 });
  await expect(game.locator("body")).toHaveCSS("background-color", "rgb(33, 25, 19)", { timeout });
  expect(await heard()).toBe(before);
  // The run was not interrupted by any of it.
  expect(requests).toHaveLength(asked);
});

// [test:meteor-rush/fr-015-blocked#1]
test("The browser refuses sound before the first input", async ({ page }) => {
  await page.addInitScript(LISTENER);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  page.on("console", (line) => line.type() === "error" && errors.push(line.text()));
  const { game, show } = await openInStandIn(page, {
    preferences: { ...PREFERENCES, sound: true },
  });
  const heard = heardIn(game);
  await show({ step: 100, collected: 1 });
  await expect(game.getByRole("definition").nth(1)).toHaveText("115 s");
  expect(await heard()).toBe(0);

  await page.keyboard.press("ArrowLeft");
  let collected = 1;
  await expect
    .poll(async () => {
      collected += 1;
      await show({ step: 100 + collected, collected });
      return heard();
    })
    .toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
