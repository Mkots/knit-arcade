import type { MethodResults } from "@knit-arcade/game-protocol";
import { expect, test } from "@playwright/test";

import { openGame, startRun } from "./game-page.ts";

const QUEST = { text: "Clear 5 floors in Dungeon Run.", progress: 3, target: 5, completed: false };
const PROGRESS: MethodResults["progress.list"] = {
  quests: [QUEST],
  achievements: [
    {
      title: "Deep down",
      description: "Complete a run.",
      tier: "silver",
      progress: 1,
      target: 3,
      completed: false,
    },
  ],
};

// [test:dungeon-run/fr-018#1]
test("A quest that this run completed is shown as completed", async ({ page }) => {
  const host = await openGame(page, {
    mode: "paid",
    answers: { "progress.list": () => PROGRESS },
  });
  const { game } = host;
  const items = game.getByRole("listitem");
  await expect(items).toHaveText([
    "Clear 5 floors in Dungeon Run. 3 of 5",
    "Deep down: Complete a run. Silver, 1 of 3",
  ]);
  await startRun(host);
  await host.end("defeated", 360);
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("3 of 5");
  await host.emit("progress.updated", {
    ...PROGRESS,
    quests: [{ ...QUEST, progress: 5, completed: true }],
  });
  await expect(items.first()).toContainText("Done");
  await expect(items.last()).toContainText("1 of 3");
});

// [test:dungeon-run/fr-018-empty#1]
test("The platform names no quest and no achievement", async ({ page }) => {
  const host = await openGame(page, { mode: "demo" });
  const { game } = host;
  for (const name of ["Quests", "Achievements"]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one name after the other
    await expect(game.getByRole("heading", { name })).toBeHidden();
  }
  await expect(game.locator(".progress").locator("visible=true")).toHaveCount(0);
  await startRun(host);
  await host.end("defeated", 360);
  await expect(game.getByRole("table")).toBeVisible();
  await expect(game.locator(".progress").locator("visible=true")).toHaveCount(0);
});
