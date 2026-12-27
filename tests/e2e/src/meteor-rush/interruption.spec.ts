import { expect, test } from "@playwright/test";

import { fieldOf, MIDDLE, openInStandIn, PREFERENCES, stopClock } from "./host-stand-in.ts";
import { compare } from "./pictures.ts";

// [test:meteor-rush/fr-018#1]
test("A lost connection shows a pause, and the return shows the present state", async ({
  page,
}) => {
  await page.clock.install();
  const { game, show, emit, commands } = await openInStandIn(page, { mode: "paid" });
  await stopClock(page);
  await show(MIDDLE);
  await emit("play.paused", { reason: "connection", remainingMs: 60_000 });
  const pause = game.locator(".panel");
  await expect(pause.getByRole("heading", { name: "Paused" })).toBeVisible();
  await expect(pause).toContainText("Waiting for up to 60 seconds");
  await page.clock.fastForward(20_000);
  await expect(pause).toContainText("Waiting for up to 40 seconds");
  await expect(game.getByRole("definition")).toHaveText(["2", "99 s", "310"]);

  await page.keyboard.press("ArrowLeft");
  await fieldOf(game).hover({ position: { x: 5, y: 5 } });
  await page.clock.fastForward(1000);
  expect(commands()).toEqual([]);

  await emit("play.resumed", {});
  await show({ ...MIDDLE, step: 700, lives: 1, hits: 2, score: 450 });
  await expect(pause).toBeHidden();
  await expect(game.getByRole("definition")).toHaveText(["1", "85 s", "450"]);
  await page.keyboard.down("ArrowLeft");
  await page.clock.fastForward(1000);
  await expect.poll(() => commands().at(-1)).toEqual({ kind: "target", x: 0 });
});

// [test:meteor-rush/fr-018-hidden#1]
test("The tab is hidden for 5 seconds during a run", async ({ page }) => {
  const { game, show, requests } = await openInStandIn(page, {
    preferences: { ...PREFERENCES, reducedMotion: true },
  });
  const setHidden = (isHidden: boolean) =>
    game.locator("html").evaluate((_, value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: value ? "hidden" : "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);
  await page.keyboard.press("ArrowLeft");
  await show({ step: 400, score: 200 });
  await page.waitForTimeout(200);
  const before = await fieldOf(game).screenshot();
  const asked = requests.length;

  await setHidden(true);
  // The run goes on in the Game Server, which sends its states.
  for (let second = 1; second <= 5; second += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one second after the other
    await show({ step: 400 + second * 20, score: 200 + second * 10 });
    // oxlint-disable-next-line eslint/no-await-in-loop -- one second after the other
    await page.waitForTimeout(1000);
  }
  await show({ step: 501, score: 250, meteors: [{ id: 8, x: 292.5, y: 320 }] });
  await setHidden(false);

  await expect(game.getByRole("definition")).toHaveText(["3", "95 s", "250"]);
  await expect(game.locator(".panel")).toBeHidden();
  await page.waitForTimeout(300);
  const change = await compare(page, before, await fieldOf(game).screenshot());
  expect(change?.middle.x).toBeCloseTo(292.5 / 360, 1);
  expect(change?.middle.y).toBeCloseTo(0.5, 1);
  // Nothing was asked of the platform, neither a pause nor an end.
  expect(requests).toHaveLength(asked);
});

// [test:meteor-rush/fr-018-failed#1]
test("The session ends because of a technical failure", async ({ page }) => {
  const { game, show, end } = await openInStandIn(page, { mode: "paid" });
  await show(MIDDLE);
  await end("failed", null);
  const panel = game.locator(".panel");
  await expect(panel.getByRole("heading", { name: "The run was ended" })).toBeVisible();
  await expect(panel).toContainText("A technical problem stopped this run.");
  await expect(panel).not.toContainText(/\d|points|stake|beads|refund|back/i);
  await expect(panel.getByRole("button")).toHaveCount(0);
});
