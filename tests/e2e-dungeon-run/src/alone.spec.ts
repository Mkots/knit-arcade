import { DEMO_PAGE, startDemoCommand } from "@knit-arcade/browser/demo-command";
import { expect, test } from "@playwright/test";

import { playByWords } from "./words-player.ts";

let stop: () => Promise<void>;

test.beforeEach(async () => {
  stop = await startDemoCommand("dungeon-run");
});

test.afterEach(() => stop());

// [test:dungeon-run/sc-003#1]
test("The demo works while the platform is off", { tag: "@desktop" }, async ({ page }) => {
  // A whole run, one turn after the other.
  test.setTimeout(240_000);
  const hosts = new Set<string>();
  page.on("request", (request) => {
    // The pictures are a part of the game.
    if (request.url().startsWith("http")) hosts.add(new URL(request.url()).host);
  });
  page.on("websocket", (socket) => hosts.add(new URL(socket.url()).host));
  await page.route(
    ({ protocol, hostname }) => protocol.startsWith("http") && hostname !== "127.0.0.1",
    (route) => route.abort("internetdisconnected"),
  );

  await page.goto(DEMO_PAGE);
  const game = page.frameLocator("iframe");
  await game.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
  await game.getByRole("button", { name: "Start the run" }).click();
  await game.getByText("The floor in words").click();
  await playByWords(game);
  await expect(game.getByRole("table")).toBeVisible();
  await expect(page.locator("#state")).toContainText(/^Ended: (completed|defeated), score \d+/);

  await game.getByRole("button", { name: "Another attempt" }).click();
  await expect(game.locator("[data-field=floor] dd")).toHaveText("1 of 5");
  await expect(game.locator("[data-field=turns] dd")).toHaveText("300");
  await expect(page.locator("#state")).toHaveText("Playing a demo");
  // The page, the client and the Game Server of this command.
  expect([...hosts].toSorted()).toEqual(["127.0.0.1:4103", "127.0.0.1:4110", "127.0.0.1:4111"]);
});
