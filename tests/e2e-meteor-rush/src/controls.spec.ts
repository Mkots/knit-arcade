import { expect, type Page, test } from "@playwright/test";

import { fieldOf, openInStandIn } from "./host-stand-in.ts";

const AT_ONCE_MS = 100;

async function measureField(page: Page) {
  const box = await fieldOf(page.frameLocator("iframe")).boundingBox();
  if (box === null) throw new Error("There is no field");
  return { at: (share: number) => box.x + box.width * share, y: box.y + box.height / 2 };
}

// [test:meteor-rush/fr-012#1]
test.describe("The ship is steered with keys, a mouse and a finger", () => {
  test("with the arrow keys and with A and D", async ({ page }) => {
    const { commands, game } = await openInStandIn(page, { isFocused: false });
    // A key only reaches the game when its frame has the focus, and the game says so.
    await expect(game.getByText("Click the field, then hold ← → or A D")).toBeVisible();
    await fieldOf(game).focus();
    await expect(game.getByText("Hold ← → or A D", { exact: true })).toBeVisible();
    for (const [index, [key, x]] of [
      ["ArrowLeft", 0],
      ["ArrowRight", 360],
      ["a", 0],
      ["d", 360],
    ].entries()) {
      /* oxlint-disable eslint/no-await-in-loop -- one key after the other */
      await page.keyboard.down(String(key));
      await expect.poll(() => commands().slice(2 * index)).toEqual([{ kind: "target", x }]);
      await page.keyboard.up(String(key));
      await expect.poll(() => commands().slice(2 * index + 1)).toEqual([{ kind: "stop" }]);
      /* oxlint-enable eslint/no-await-in-loop */
    }
  });

  test("with a mouse, and with keys again at any time", async ({ page }) => {
    const { commands } = await openInStandIn(page);
    const { at, y } = await measureField(page);
    await page.mouse.move(at(0.25), y);
    await expect
      .poll(() => commands().at(-1))
      .toEqual({ kind: "target", x: expect.closeTo(90, 0) });
    await page.waitForTimeout(AT_ONCE_MS);
    await page.mouse.move(at(0.75), y);
    await expect
      .poll(() => commands().at(-1))
      .toEqual({ kind: "target", x: expect.closeTo(270, 0) });
    await page.keyboard.down("ArrowLeft");
    await expect.poll(() => commands().at(-1)).toEqual({ kind: "target", x: 0 });
    await page.keyboard.up("ArrowLeft");
    await expect.poll(() => commands().at(-1)).toEqual({ kind: "stop" });
    await page.mouse.move(at(0.5), y);
    await expect
      .poll(() => commands().at(-1))
      .toEqual({ kind: "target", x: expect.closeTo(180, 0) });
  });

  test("with a finger, which does not scroll the page", async ({ page }) => {
    const { game, commands } = await openInStandIn(page);
    const { at, y } = await measureField(page);
    const browser = await page.context().newCDPSession(page);
    await browser.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const touch = (type: "touchStart" | "touchMove", x: number, height: number) =>
      browser.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y: height }] });
    await touch("touchStart", at(0.25), y);
    await expect
      .poll(() => commands().at(-1))
      .toEqual({ kind: "target", x: expect.closeTo(90, 0) });
    // Also upwards, as somebody would scroll.
    for (const step of [1, 2, 3, 4, 5]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- a finger is at one place after the other
      await touch("touchMove", at(0.25 + step / 10), y - step * 20);
    }
    await expect
      .poll(() => commands().at(-1))
      .toEqual({ kind: "target", x: expect.closeTo(270, 0) });
    await browser.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const scrolled = await game.locator("html").evaluate(({ scrollTop }) => scrollTop);
    expect(scrolled + (await page.evaluate(() => window.scrollY))).toBe(0);
  });
});
