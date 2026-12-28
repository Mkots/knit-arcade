import type { MethodResults } from "@knit-arcade/game-protocol";
import { expect, type FrameLocator, test } from "@playwright/test";

import { cardOf, openInStandIn } from "./host-stand-in.ts";
import { FIRST_CARD } from "./views.ts";

const PROGRESS: MethodResults["progress.list"] = {
  quests: [
    { text: "Find 20 pairs in Memory Grid.", progress: 12, target: 20, completed: false },
    { text: "Complete an attempt.", progress: 1, target: 1, completed: true },
  ],
  achievements: [
    {
      title: "Sharp eyes",
      description: "Complete attempts with at most 3 mismatches.",
      tier: "bronze",
      progress: 4,
      target: 10,
      completed: false,
    },
  ],
};

async function openProgress(game: FrameLocator) {
  const area = game.getByRole("group").filter({ hasText: "Quests and achievements" });
  await area.getByText("Quests and achievements", { exact: true }).click();
  return area;
}

// [test:memory-grid/fr-014#1]
test("Quests and achievements show their progress and follow a change", async ({ page }) => {
  const host = await openInStandIn(page, {
    mode: "paid",
    answers: { "progress.list": () => PROGRESS },
  });
  const area = await openProgress(host.game);
  const items = area.getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("Find 20 pairs in Memory Grid.");
  await expect(items.nth(0)).toContainText("12 of 20");
  await expect(items.nth(1)).toContainText("Done");
  await expect(items.nth(2)).toContainText("Sharp eyes");
  await expect(items.nth(2)).toContainText("Bronze");
  await expect(items.nth(2)).toContainText("4 of 10");

  const [quest, ...others] = PROGRESS.quests;
  if (quest === undefined) throw new Error("There is no quest");
  await host.emit("progress.updated", {
    ...PROGRESS,
    quests: [{ ...quest, progress: 20, completed: true }, ...others],
  });
  await expect(items.nth(0)).toContainText("Done");
  await expect(cardOf(host.game, 1)).toBeEnabled();
});

// [test:memory-grid/fr-014-empty#1]
test("No quest and no achievement belongs to the game", async ({ page }) => {
  const { game } = await openInStandIn(page, { mode: "paid" });
  await expect(await openProgress(game)).toContainText("There is nothing for this game today.");
});

// [test:memory-grid/fr-014-guest#1]
test("A guest reads that progress needs an account", async ({ page }) => {
  const { game } = await openInStandIn(page, { mode: "demo" });
  await expect(await openProgress(game)).toContainText("Progress needs an account.");
});

// [test:memory-grid/fr-014-failed#1]
test("The list of progress fails during an attempt", async ({ page }) => {
  let isBroken = true;
  const host = await openInStandIn(page, {
    mode: "paid",
    answers: {
      "progress.list": () => (isBroken ? { refusal: "unavailable" } : PROGRESS),
    },
  });
  const { game } = host;
  const area = await openProgress(game);
  await expect(area.getByRole("alert")).toHaveText("The progress cannot be loaded.");
  await cardOf(game, 1).click();
  await host.show(FIRST_CARD);
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");

  isBroken = false;
  await area.getByRole("button", { name: "Try again" }).click();
  await expect(area.getByRole("listitem")).toHaveCount(3);
  await expect(cardOf(game, 1)).toHaveAccessibleName("Row 1, column 1: Sheep, open");
});
