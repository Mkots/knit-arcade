import { open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Locator, test } from "@playwright/test";

import { answer, content, failure, section } from "./sections.ts";

const picture = (place: Locator, mood: string) => place.locator(`img[src*="${mood}"]`);

// [test:app-shell/fr-015#1]
test.describe("The mascot has the mood of the state and is hidden from assistive technology", () => {
  test("in every state", async ({ page, context }) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    await answer(page, "first", async (route) => {
      await promise;
      await failure(500, "internal")(route);
    });
    await answer(page, "second", content());
    await open(page, PARTS);
    await expect(picture(section(page, "first"), "thinking")).toBeVisible();
    await expect(picture(section(page, "second"), "sleeping")).toBeVisible();
    resolve();
    await expect(picture(section(page, "first"), "sad")).toBeVisible();
    await context.setOffline(true);
    const message = page.getByRole("status").filter({ hasText: "connection is lost" });
    await expect(picture(message, "sad")).toBeVisible();
  });

  test("also when the connection is lost before its picture was needed", async ({
    page,
    context,
  }) => {
    await open(page, "/settings");
    await context.setOffline(true);
    const message = page.getByRole("status").filter({ hasText: "connection is lost" });
    await expect(picture(message, "sad")).toBeVisible();
  });

  test("in all five moods", async ({ page }) => {
    await open(page, PARTS);
    const moods = page.locator("section", { has: page.getByRole("heading", { name: "Moods" }) });
    for (const mood of ["happy", "sad", "thinking", "sleeping", "cheering"]) {
      const purl = picture(moods, mood);
      await purl.scrollIntoViewIfNeeded();
      expect(await purl.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
        0,
      );
    }
    await expect(page.getByRole("img")).toHaveCount(0);
    expect(await moods.ariaSnapshot()).not.toContain("img");
  });
});

// [test:app-shell/fr-015-missing#1]
test("The picture of the mascot cannot be loaded", async ({ page }) => {
  await answer(page, "first", content());
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("There is no scarf yet.");
  const readBox = () => section(page, "first").boundingBox();
  const before = await readBox();

  await page.route("**/*.svg", (route) => route.abort());
  await open(page, PARTS);
  await expect(section(page, "first")).toContainText("There is no scarf yet.");
  await expect(section(page, "first").getByRole("link", { name: "Go to the lobby" })).toBeVisible();
  await expect(picture(section(page, "first"), "sleeping")).toHaveCSS("visibility", "hidden");
  expect(await readBox()).toEqual(before);

  // On this page the picture fails before the application starts.
  await open(page, "/");
  await expect(picture(page.getByRole("main"), "happy")).toHaveCSS("visibility", "hidden");
});
