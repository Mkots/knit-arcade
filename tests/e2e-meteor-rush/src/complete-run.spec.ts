import { DEMO_PAGE, startDemoCommand } from "@knit-arcade/browser/demo-command";
import { expect, type Page, test } from "@playwright/test";

import { fieldOf } from "./host-stand-in.ts";
import { watchRun } from "./run-in-progress.ts";

const RUN_MS = 125_000;
const LEFT = 0.1;
const RIGHT = 0.9;
type Run = ReturnType<typeof watchRun>;

const middleOf = async (page: Page) => {
  const box = await fieldOf(page.frameLocator("iframe")).boundingBox();
  if (box === null) throw new Error("There is no field");
  return (share: number) => ({ x: box.x + box.width * share, y: box.y + box.height / 2 });
};

const isLeft = ({ shipX }: Run) => expect.poll(shipX).toBeLessThan(60);
const isRight = ({ shipX }: Run) => expect.poll(shipX).toBeGreaterThan(300);

/** From the page into the game, and to both ends of the field. */
async function playByKeys(page: Page, run: Run): Promise<void> {
  const leave = page.frameLocator("iframe").getByRole("button", { name: "Leave", exact: true });
  for (let stops = 0; stops < 5; stops += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
    await page.keyboard.press("Tab");
    // oxlint-disable-next-line eslint/no-await-in-loop -- one key after the other
    if (await leave.evaluate((button) => button.matches(":focus"))) break;
  }
  await page.keyboard.down("ArrowLeft");
  await isLeft(run);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.down("d");
  await isRight(run);
  await page.keyboard.up("d");
}

async function playByMouse(page: Page, run: Run): Promise<void> {
  const at = await middleOf(page);
  await page.mouse.move(at(LEFT).x, at(LEFT).y);
  await isLeft(run);
  await page.mouse.move(at(RIGHT).x, at(RIGHT).y);
  await isRight(run);
}

async function playByTouch(page: Page, run: Run): Promise<void> {
  const at = await middleOf(page);
  const browser = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove", share: number) =>
    browser.send("Input.dispatchTouchEvent", { type, touchPoints: [at(share)] });
  await touch("touchStart", LEFT);
  await isLeft(run);
  await touch("touchMove", RIGHT);
  await isRight(run);
  await browser.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

let stop: () => Promise<void>;

test.beforeEach(async () => {
  stop = await startDemoCommand("meteor-rush");
});

test.afterEach(() => stop());

// [test:meteor-rush/sc-003#1]
test.describe("A run is played to its result with one kind of input alone", () => {
  test("with the keyboard", { tag: "@desktop" }, async ({ page }) => {
    await playToTheResult(page, playByKeys);
    await expect(page.frameLocator("iframe").locator(".panel h2")).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.frameLocator("iframe").locator(".panel")).toBeHidden();
  });

  test("with a mouse on a desktop, and with touch on a phone", async ({ page, hasTouch }) => {
    await playToTheResult(page, hasTouch ? playByTouch : playByMouse);
    const again = page.frameLocator("iframe").getByRole("button", { name: "Play another demo" });
    await (hasTouch ? again.tap() : again.click());
    await expect(page.frameLocator("iframe").locator(".panel")).toBeHidden();
  });
});

async function playToTheResult(
  page: Page,
  play: (page: Page, run: Run) => Promise<void>,
): Promise<void> {
  test.setTimeout(RUN_MS + 60_000);
  const run = watchRun(page);
  await page.goto(DEMO_PAGE);
  const game = page.frameLocator("iframe");
  await expect.poll(run.shipX).toBe(180);
  await play(page, run);
  // Nobody has to win here. A ship that stays in its place is hit sooner or later.
  const result = game.locator(".panel");
  await expect(result).toContainText(/\d+ of 2400 points/, { timeout: RUN_MS });
  expect(run.views().at(-1)?.step).toBeGreaterThan(0);
}
