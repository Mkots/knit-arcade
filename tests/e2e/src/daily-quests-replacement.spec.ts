import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { storePastSession } from "@knit-arcade/browser/past-sessions";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import { type Quests, questsSchema } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  answerQuests,
  describeQuests,
  describeReplacement,
  MEDIUM,
  questCard,
  quests,
  REPLACE,
} from "./quests.ts";
import { describeRefusal, goToRewards, notice } from "./rewards.ts";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Replace this quest?" });
const confirmation = (page: Page) => dialog(page).getByRole("button", { name: "Replace it" });

// [test:daily-quests/fr-014-keyboard#1]
test("A quest is replaced with the keyboard alone", async ({ page }) => {
  const email = await registerPlayer(page);
  await storePastSession(email, { chargedAt: new Date() });
  await open(page, "/rewards");
  const old = "Finish paid games, 2 in total";
  const button = quests(page).getByRole("button", { name: `Replace: ${old}` });
  await expect(button).toBeVisible();
  const focused = page.locator(":focus");
  const tabTo = async (name: string): Promise<void> => {
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
    }).toPass({ intervals: [0] });
  };
  await tabTo(`Replace: ${old}`);
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toContainText(old);
  await expect(dialog(page)).toContainText("You lose its progress: 1 of 2.");
  // The dialog appears slowly otherwise, and the page behind it is out of reach.
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await findAccessibilityViolations(page, "dialog[open]")).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(button).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await tabTo("Replace it");
  await page.keyboard.press("Enter");
  // Every other kind of an easy quest is taken or needs a favourite game.
  await expect(notice(page, "Your new quest: Give")).toBeVisible();
  await expect(focused).toHaveText(/^Give .* a try, 1 times$/);
  await expect(questCard(page, old)).toHaveCount(0);
  await expect(quests(page).getByRole("listitem")).toHaveCount(3);
  await expect(quests(page)).toContainText("You have replaced a quest today.");
  await expect(quests(page).getByRole("button")).toHaveCount(0);

  const answer = await page.request.get("/api/v1/quests?locale=en");
  const { quests: stored } = questsSchema.parse(await answer.json());
  expect(stored[0]).toMatchObject({ kind: "rare_game", progress: 0 });
});

/** Opens the question about the medium quest, whose answer is up to the test. */
async function ask(page: Page, read: () => Quests): Promise<void> {
  await registerPlayer(page);
  await answerQuests(page, read);
  await goToRewards(page);
  await quests(page)
    .getByRole("button", { name: `Replace: ${MEDIUM}` })
    .click();
}

test.describe("A replacement with a problem", () => {
  test("is repeated with the same key when its answer was lost", async ({ page }) => {
    const keys: (string | null)[] = [];
    let isBroken = true;
    let answer = describeQuests();
    await page.route(REPLACE, async (route) => {
      keys.push(await route.request().headerValue("idempotency-key"));
      if (isBroken) return route.abort();
      const [easy, medium, hard] = answer.quests;
      if (!easy || !medium || !hard) throw new Error("A quest is missing");
      const replacement = describeReplacement(medium.id);
      answer = describeQuests({
        replacementAvailable: false,
        quests: [easy, replacement.quest, hard],
      });
      return route.fulfill({ json: replacement });
    });
    await ask(page, () => answer);
    await confirmation(page).click();
    await expect(dialog(page)).toContainText("The arcade does not answer at the moment.");
    isBroken = false;
    await confirmation(page).click();
    await expect(dialog(page)).toBeHidden();
    await expect(questCard(page, "Finish paid games, 4 in total")).toContainText("0 of 4");
    expect(keys.length).toBeGreaterThan(1);
    expect(new Set(keys).size).toBe(1);
  });

  test("says why it was refused, and shows what is there now", async ({ page }) => {
    let answer = describeQuests();
    await page.route(REPLACE, async (route) => {
      answer = describeQuests({ day: "2027-01-11", replacementAvailable: false });
      await route.fulfill(describeRefusal(409, "quest_day_over"));
    });
    await ask(page, () => answer);
    await confirmation(page).click();
    await expect(dialog(page).getByRole("status")).toHaveText(
      "A new day has started, and new quests are there.",
    );
    await expect(confirmation(page)).toHaveCount(0);
    await dialog(page).getByRole("button", { name: "Keep it" }).click();
    await expect(quests(page)).toContainText("You have replaced a quest today.");
  });
});
