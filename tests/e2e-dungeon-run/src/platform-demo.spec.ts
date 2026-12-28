import { collectViews, startDemoServer } from "@knit-arcade/browser/demo-command";
import { viewSchema } from "@knit-arcade/dungeon-run-server/messages";
import { expect, test } from "@playwright/test";

import { playByWords } from "./words-player.ts";

let stop: () => Promise<void>;

test.beforeEach(async () => {
  stop = await startDemoServer("dungeon-run");
});

test.afterEach(() => stop());

test(
  "A guest plays the demo in the platform, and no message says anything about the next floors",
  { tag: "@phone" },
  async ({ page }) => {
    // A whole run, one turn after the other.
    test.setTimeout(240_000);
    const views = collectViews(page);
    await page.goto("/play/dungeon-run");
    const game = page.frameLocator('iframe[title="Dungeon Run"]');
    await game.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
    await game.getByRole("button", { name: "Start the run" }).click();
    await game.getByText("The floor in words").click();
    await playByWords(game);
    await expect(game.getByRole("table")).toBeVisible();
    await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();

    expect(views.length).toBeGreaterThan(5);
    for (const view of views) {
      // The schema takes everything away that it does not know, also inside of the parts.
      const known = viewSchema.parse(view);
      expect(view).toEqual(known);
      const onThisFloor = [2, 3, 3, 4, 4][known.floor - 1] ?? 0;
      expect(known.monsters.filter(({ kind }) => kind === "moth").length).toBeLessThanOrEqual(
        onThisFloor,
      );
      expect(known.walls).toHaveLength(8);
    }
  },
);
