import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { WEB } from "@knit-arcade/browser/addresses";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import {
  createEmail,
  expect,
  loseSession,
  registerPlayer,
  sendCredentials,
  test,
} from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import { appearanceSchema, ownProfileSchema } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import { readNickname } from "./profiles.ts";

const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const choice = (page: Page, name: string) => page.getByRole("radio", { name });
const preview = (page: Page) => page.getByRole("region", { name: "Preview" });
const save = (page: Page) => page.getByRole("button", { name: "Save your look" });

/** What everybody sees at the moment. */
async function readPublicPage(nickname: string): Promise<string> {
  const response = await fetch(`${WEB}/players/${nickname}`);
  expect(response.status).toBe(200);
  return response.text();
}

/** Asks the platform as the player of the page, and changes something if there is a body. */
async function ask(page: Page, path: string, body?: object): Promise<unknown> {
  return page.evaluate(
    async ([url, change]) => {
      const response = await fetch(url, {
        ...(change !== undefined && {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: change,
        }),
      });
      return response.json();
    },
    [`/api${path}`, body && JSON.stringify(body)] as const,
  );
}

async function openEditor(page: Page): Promise<string> {
  await registerPlayer(page);
  await open(page, "/profile");
  return readNickname(page);
}

test.afterEach(calm);

// [test:player-profile/fr-013#1]
test("A selection is previewed and then saved", async ({ page }) => {
  const nickname = await openEditor(page);
  await expect(group(page, "Avatars").getByRole("radio")).toHaveCount(3);
  await expect(group(page, "Frames").getByRole("radio")).toHaveCount(1);
  await expect(group(page, "Backgrounds").getByRole("radio")).toHaveCount(1);
  const worn = group(page, "Avatars").locator("label", { hasText: "You wear this now" });
  await expect(worn).toHaveCount(1);
  await expect(worn).toContainText("Button Fox");
  await expect(choice(page, "Button Fox")).toBeChecked();
  await expect(preview(page).getByRole("img", { name: /felt fox/ })).toBeVisible();
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");

  await group(page, "Avatars").locator("label", { hasText: "Woolly Owl" }).click();
  await expect(choice(page, "Woolly Owl")).toBeChecked();
  await expect(preview(page).getByRole("img", { name: /owl/i })).toBeVisible();
  await expect(preview(page).getByRole("img", { name: /felt fox/ })).toHaveCount(0);
  // Only the preview has changed.
  await expect(worn).toContainText("Button Fox");
  expect(await readPublicPage(nickname)).toMatch(/felt fox/);
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);

  await save(page).click();
  await expect(page.getByText("Your new look is saved.")).toBeVisible();
  await expect(worn).toContainText("Woolly Owl");
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");
  expect(await readPublicPage(nickname)).not.toMatch(/felt fox/);

  await page.getByRole("link", { name: nickname }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nickname);
  await expect(page.locator("main").getByRole("img", { name: /owl/i })).toBeVisible();
});

// [test:player-profile/fr-013-keyboard#1]
test("The editor works with the keyboard alone", async ({ page }) => {
  await openEditor(page);
  const reach = async (name: string) => {
    const focused = page.locator(":focus");
    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(focused).toHaveAccessibleName(name, { timeout: 100 });
    }).toPass({ intervals: [0] });
  };
  await reach("Button Fox You wear this now");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("input:checked").first()).toBeFocused();
  await expect(choice(page, "Button Fox")).not.toBeChecked();
  await expect(preview(page).getByRole("img", { name: /felt fox/ })).toHaveCount(0);
  await reach("Save your look");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Your new look is saved.")).toBeVisible();
  await expect(save(page)).toBeFocused();
});

// [test:player-profile/fr-013-mobile#1]
test("The editor works at 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openEditor(page);
  expect(await readOverflow(page)).toBe(0);
  const card = group(page, "Avatars").locator("label", { hasText: "Thimble Mouse" });
  await card.click();
  await expect(choice(page, "Thimble Mouse")).toBeChecked();
  const box = await card.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  await save(page).click();
  await expect(page.getByText("Your new look is saved.")).toBeVisible();
  expect(await readOverflow(page)).toBe(0);
});

// [test:player-profile/fr-013-failure#1]
test("A selection stays after saving failed, and can be saved again", async ({ page }) => {
  await openEditor(page);
  await choice(page, "Woolly Owl").check();
  await disturb("/v1/profile/appearance", "fail");
  await save(page).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Your look was not saved" }),
  ).toBeVisible();
  await expect(choice(page, "Woolly Owl")).toBeChecked();
  await expect(preview(page).getByRole("img", { name: /owl/i })).toBeVisible();
  await expect(
    group(page, "Avatars").locator("label", { hasText: "You wear this now" }),
  ).toContainText("Button Fox");
  await calm();
  await save(page).click();
  await expect(page.getByText("Your new look is saved.")).toBeVisible();
  await expect(page.getByText("Your look was not saved")).toHaveCount(0);
});

// [test:player-profile/fr-018#1]
test.describe("A guest reads what a profile offers, and comes back", () => {
  test("after creating an account and after signing in", async ({ page }) => {
    await open(page, "/profile");
    await expect(page).toHaveURL("/profile");
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: "What it has" })).toBeVisible();
    await expect(main.getByRole("radio")).toHaveCount(0);
    await expect(save(page)).toHaveCount(0);
    await expect(main.locator('a[href^="/players/"]')).toHaveCount(0);
    await expect(main.getByRole("link")).toHaveCount(2);
    expect(await findAccessibilityViolations(page)).toEqual([]);

    const email = createEmail();
    await main.getByRole("link", { name: "Create an account" }).click();
    await sendCredentials(page, { email });
    await expect(page).toHaveURL("/profile");
    await expect(choice(page, "Button Fox")).toBeChecked();

    await loseSession(page);
    await open(page, "/profile");
    await main.getByRole("link", { name: "Sign in" }).click();
    await sendCredentials(page, { email });
    await expect(page).toHaveURL("/profile");
    await expect(choice(page, "Button Fox")).toBeChecked();
  });
});

// [test:player-profile/sc-002#1]
test("A visitor sees each new appearance as soon as it is confirmed, in 100 of 100 repetitions", async ({
  page,
}) => {
  const nickname = await openEditor(page);
  const { appearance, items } = ownProfileSchema.parse(await ask(page, "/v1/profile?locale=en"));
  const avatars = items.filter(({ type }) => type === "avatar");
  expect(avatars.length).toBeGreaterThan(1);
  let seen = 0;
  for (let index = 0; index < 100; index++) {
    const next = avatars[(index + 1) % avatars.length];
    if (next === undefined) throw new Error("There is no avatar");
    const change = { ...appearance, avatarId: next.id };
    const saved = await ask(page, "/v1/profile/appearance", change);
    expect(appearanceSchema.parse(saved).avatarId).toBe(next.id);
    const markup = await readPublicPage(nickname);
    const shown = avatars.filter(({ picture }) => markup.includes(picture.url));
    if (shown.length === 1 && shown[0] === next) seen += 1;
  }
  expect(seen).toBe(100);
});
