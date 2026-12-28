import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";

import { answerBoosters, describeBoosters, goToRewards } from "./rewards.ts";

const boosters = (page: Page) => page.getByRole("region", { name: "Your boosters" });
const values = (page: Page) => boosters(page).getByRole("definition");

const XP_END = "2027-01-11T09:31:00.000Z";
const LOYALTY_END = "2027-01-12T18:00:00.000Z";

// [test:daily-rewards/fr-016#1]
test.describe("A player sees what is boosted and until when", () => {
  for (const { name, change, xp, loyalty } of [
    { name: "without a booster", change: {}, xp: undefined, loyalty: undefined },
    {
      name: "with one kind",
      change: { xp: { endsAt: XP_END } },
      xp: XP_END,
      loyalty: undefined,
    },
    {
      name: "with both kinds",
      change: { xp: { endsAt: XP_END }, loyalty: { endsAt: LOYALTY_END } },
      xp: XP_END,
      loyalty: LOYALTY_END,
    },
  ]) {
    test(name, async ({ page }) => {
      await registerPlayer(page);
      await answerBoosters(page, () => describeBoosters(change));
      await goToRewards(page);
      await expect(boosters(page).getByRole("term")).toHaveText(["XP", "Stitches"]);
      for (const [index, end] of [xp, loyalty].entries()) {
        const value = values(page).nth(index);
        if (end === undefined) {
          await expect(value).toHaveText("Not boosted now");
        } else {
          await expect(value).toContainText("1.5 times as many until");
          await expect(value.locator("time")).toHaveAttribute("datetime", end);
        }
      }
      await expect(boosters(page)).toContainText(
        "A booster counts for games that you pay for while it is active",
      );
    });
  }

  test("and it disappears when it ends", async ({ page }) => {
    await registerPlayer(page);
    let answer = describeBoosters({
      now: "2027-01-11T09:30:58.500Z",
      xp: { endsAt: XP_END },
    });
    await answerBoosters(page, () => answer);
    await goToRewards(page);
    await expect(values(page).first()).toContainText("1.5 times as many until");
    answer = describeBoosters({ now: XP_END });
    await expect(values(page).first()).toHaveText("Not boosted now");
  });
});
