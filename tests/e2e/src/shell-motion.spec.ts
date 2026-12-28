import { open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

import { answer } from "./sections.ts";

interface Movement {
  readonly milliseconds: number;
  readonly iterations: number | undefined;
  readonly properties: string[];
}

/** Everything that moves right now and is not tied to scrolling. */
const readMovements = (page: Page): Promise<Movement[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ timeline }) => timeline === document.timeline)
      .map((animation) => {
        const { effect } = animation;
        if (!(effect instanceof KeyframeEffect) || effect.target === null) {
          throw new Error("A movement without an element");
        }
        // A transition that turns around only takes as long as its way back, so its style has to say how long it is.
        const style = getComputedStyle(effect.target);
        const seconds =
          animation instanceof CSSTransition ? style.transitionDuration : style.animationDuration;
        const names = effect.getKeyframes().flatMap((frame) => Object.keys(frame));
        const others = new Set(["offset", "computedOffset", "easing", "composite"]);
        return {
          milliseconds: Number.parseFloat(seconds) * 1000,
          iterations: effect.getTiming().iterations,
          properties: [...new Set(names)].filter((name) => !others.has(name)),
        };
      }),
  );

/** Movements last until the test has seen them. */
async function slowDown(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send("Animation.enable");
  await session.send("Animation.setPlaybackRate", { playbackRate: 0.001 });
}

const layer = (page: Page) => page.locator(".parallax");
const card = (page: Page) => page.locator(".lift");

/** How far the layer of the parallax is from its place, at several positions of the page. */
async function readWays(page: Page): Promise<number[]> {
  const ways: number[] = [];
  for (const share of [0, 0.25, 0.5, 0.75, 1]) {
    ways.push(
      await layer(page).evaluate(async (element, part) => {
        const { top, height } = element.getBoundingClientRect();
        // From just below the window to just above it.
        scrollTo(0, scrollY + top - innerHeight + part * (innerHeight + height));
        await new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
        return new DOMMatrix(getComputedStyle(element).transform).f;
      }, share),
    );
  }
  return ways;
}

// [test:app-shell/fr-016#1]
test.describe("Movements are short, change no layout, and layers of a parallax move by at most 12 pixels", () => {
  test("The movements of the interface", async ({ page }) => {
    await answer(page, "first", () => new Promise(() => {}));
    await open(page, PARTS);
    await slowDown(page);
    await card(page).hover();
    await page.getByRole("button", { name: "Show a notice" }).click();
    await page.getByRole("button", { name: "Open the dialog", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const movements = await readMovements(page);
    expect(movements.length).toBeGreaterThanOrEqual(2);
    for (const { milliseconds, iterations, properties } of movements) {
      expect(milliseconds).toBeGreaterThanOrEqual(150);
      expect(milliseconds).toBeLessThanOrEqual(300);
      expect(iterations).toBe(1);
      expect(["opacity", "transform"]).toEqual(expect.arrayContaining(properties));
    }
    // The dialog takes input although it is still appearing.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("A card rises without moving its neighbours", async ({ page }) => {
    await open(page, PARTS);
    await card(page).scrollIntoViewIfNeeded();
    const readPlace = () =>
      card(page).evaluate((element) => ({
        height: document.documentElement.scrollHeight,
        next: element.nextElementSibling?.getBoundingClientRect().top,
      }));
    const before = await readPlace();
    const transform = card(page);
    await card(page).hover();
    await expect(transform).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -4)");
    expect(await readPlace()).toEqual(before);
  });

  test("A layer of a parallax", async ({ page }) => {
    await open(page, PARTS);
    const ways = await readWays(page);
    expect(Math.max(...ways) - Math.min(...ways)).toBeGreaterThan(4);
    for (const way of ways) expect(Math.abs(way)).toBeLessThanOrEqual(12);
    await expect(layer(page)).toHaveText("");
    await expect(layer(page).locator("a, button, input")).toHaveCount(0);
  });
});

async function expectStillness(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Show a notice" }).click();
  await card(page).hover();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(card(page)).toHaveCSS("transform", "none");
  expect(new Set(await readWays(page))).toEqual(new Set([0]));
}

// [test:app-shell/fr-017#1]
test.describe("A visitor reduces motion, and everything stands still at once", () => {
  test("with the device, also in the middle of a movement", async ({ page }) => {
    await open(page, PARTS);
    await slowDown(page);
    await page.getByRole("button", { name: "Show a notice" }).click();
    expect(await readMovements(page)).not.toHaveLength(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const notice = page.getByText("Notice 1").locator("..");
    await expect(notice).toHaveCSS("opacity", "1");
    await expect(notice).toHaveCSS("transform", "none");
    await expectStillness(page);
  });

  test("with the setting, and never against the device", async ({ page }) => {
    await open(page, "/settings");
    const reduced = page.getByRole("radio", { name: "Reduced" });
    await expect(reduced).not.toBeChecked();
    await reduced.check();
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await open(page, PARTS);
    await expectStillness(page);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/settings");
    await page.getByRole("group", { name: "Motion" }).getByText("Like the device").click();
    await open(page, PARTS);
    await expectStillness(page);
  });
});
