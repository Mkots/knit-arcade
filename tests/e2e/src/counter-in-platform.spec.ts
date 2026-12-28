import { startCounterServers } from "@knit-arcade/browser/counter/servers";
import { expect, test } from "@playwright/test";

let servers: Awaited<ReturnType<typeof startCounterServers>>;

test.beforeEach(async () => {
  servers = await startCounterServers("demo");
});

test.afterEach(() => servers[Symbol.asyncDispose]());

test("A guest plays the demo of a real game with a real Game Server in the platform", async ({
  page,
}) => {
  await page.goto("/play/counter");
  const game = page.frameLocator('iframe[title="Counter"]');
  const status = page.getByRole("main").locator("output");
  await expect(status).toHaveText("You are playing a demo. Nothing of it is kept.");
  await expect(game.locator("#state")).toHaveText("Count: 0");
  await game.getByRole("button", { name: "Add 10" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 10");
  await game.getByRole("button", { name: "Lose" }).click();
  await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();
  await page.getByRole("button", { name: "Play another demo" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 0");
});
