import { SANDBOX } from "@knit-arcade/browser/addresses";
import { showPictures } from "@knit-arcade/browser/games";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";

import { answerCalendar, calendar, dayCard, describeCalendar, goToRewards } from "./rewards.ts";

const createPicture = (name: string) => ({
  url: `${SANDBOX}/media/public/cms/${name}.webp`,
  width: 1600,
  height: 600,
  alt: null,
});

// [test:daily-rewards/fr-018#1]
test.describe("A month", () => {
  test("without a theme shows the default one, and everything can be used", async ({ page }) => {
    await registerPlayer(page);
    await answerCalendar(page, describeCalendar);
    await goToRewards(page);
    await expect(calendar(page, "The pocket calendar")).toContainText(
      "Purl has sewn a pocket for each day of the month.",
    );
    const picture = calendar(page).locator("img").first();
    await expect(picture).toHaveAttribute("src", "/calendar/default.webp");
    await expect
      .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(1600);
    await expect(calendar(page).getByText("A pocket from Purl")).toHaveCount(31);
    await expect(dayCard(page, "January 9").locator('[style*="default.webp"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Claim January 10" })).toBeVisible();
  });

  test("with a theme shows it, and the default for each part that it lacks", async ({ page }) => {
    await showPictures(page);
    await registerPlayer(page);
    const answer = describeCalendar({
      theme: {
        title: "Winter Wool",
        description: "A warm start into the year.",
        picture: createPicture("winter"),
      },
      days: {
        10: { text: "A new thread" },
        11: { picture: createPicture("mitten") },
      },
    });
    await answerCalendar(page, () => answer);
    await goToRewards(page);
    const winter = calendar(page, "Winter Wool");
    await expect(winter).toContainText("A warm start into the year.");
    await expect(winter).not.toContainText("Purl has sewn");
    await expect(winter.locator("img").first()).toHaveAttribute("src", /winter\.webp$/);

    const [text, picture] = [dayCard(page, "January 10"), dayCard(page, "January 11")];
    await expect(text).toContainText("A new thread");
    await expect(text.locator('[style*="default.webp"]')).toBeVisible();
    await expect(picture).toContainText("A pocket from Purl");
    await expect(picture.locator("img")).toHaveAttribute("src", /mitten\.webp$/);
    // What a day is worth stays the same.
    await expect(text).toContainText("80 stitches");
    await expect(page.getByRole("button", { name: "Claim January 10" })).toBeVisible();
  });
});
