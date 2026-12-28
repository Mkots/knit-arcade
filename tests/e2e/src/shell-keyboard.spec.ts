import { LARGE, menuButton, navigation, open, PARTS, SMALL } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

interface Focused {
  readonly name: string;
  /** Belongs to the page and not to the frame around it. */
  readonly isContent: boolean;
  readonly top: number;
  readonly left: number;
  readonly outline: number;
}

/** Walks through the page with the Tab key, until the focus comes back to the start. */
async function walk(page: Page): Promise<Focused[]> {
  const found: Focused[] = [];
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      if (element === null || element === document.body) return;
      const { top, left } = element.getBoundingClientRect();
      const name = element.getAttribute("aria-label") ?? element.textContent;
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      return {
        name: name === "" ? element.id : name,
        isContent: element.closest("main") !== null,
        top: top + scrollY,
        left,
        outline: outlineStyle === "none" ? 0 : Number.parseFloat(outlineWidth),
      };
    });
    if (focused === undefined || (step > 0 && focused.name === found[0]?.name)) return found;
    found.push(focused);
  }
  throw new Error("The focus does not come back");
}

// [test:app-shell/fr-007#1]
test.describe("A visitor jumps to the content and reaches every function of the shell with the keyboard alone", () => {
  test("The first element jumps to the content", async ({ page }) => {
    for (const path of ["/", "/settings", PARTS, "/play/sandbox"]) {
      await open(page, path);
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: "Skip to the content" });
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
    }
  });

  test("Everything in the frame has a visible focus, in the visual order", async ({ page }) => {
    for (const { size, names } of [
      {
        size: SMALL,
        names: [
          "Knit Arcade",
          "Menu",
          "Sign in",
          "Create an account",
          "Lobby",
          "Games",
          "Tournaments",
          "Rewards",
          "Profile",
        ],
      },
      {
        size: LARGE,
        names: [
          "Knit Arcade",
          "Sign in",
          "Create an account",
          "Collapse the sidebar",
          "Lobby",
          "Games",
          "Tournaments",
          "Rewards",
          "Profile",
          "Rankings",
          "Shop",
          "Wallet",
          "Settings",
        ],
      },
    ]) {
      await page.setViewportSize(size);
      await open(page, "/");
      const [skip, ...others] = (await walk(page)).filter(({ isContent }) => !isContent);
      expect(skip?.name).toBe("Skip to the content");
      expect(others.map(({ name }) => name)).toEqual(names);
      for (const { name, outline } of others) expect(outline, name).toBeGreaterThanOrEqual(2);
      for (const [index, { name, top, left }] of others.entries()) {
        const next = others[index + 1];
        if (next === undefined) continue;
        // Below, or further right in the same row, with some room for their different heights.
        expect(next.top > top + 20 || next.left > left, `${next.name} after ${name}`).toBe(true);
      }
    }
  });

  test("The menu opens, closes and leads on", async ({ page }) => {
    await page.setViewportSize(SMALL);
    await open(page, "/");
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    const rankings = page.getByRole("link", { name: "Rankings" });
    await expect(rankings).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rankings).toBeHidden();
    await expect(menuButton(page)).toBeFocused();

    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(rankings).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/shop");
  });

  test("The sidebar collapses", async ({ page }) => {
    await page.setViewportSize(LARGE);
    await open(page, "/");
    const collapse = page.getByRole("button", { name: "Collapse the sidebar" });
    await collapse.focus();
    await page.keyboard.press("Space");
    await expect(collapse).toHaveAttribute("aria-expanded", "false");
    await expect(collapse).toBeFocused();
  });

  test("The settings change", async ({ page }) => {
    await open(page, "/settings");
    await page.getByRole("group", { name: "Theme" }).getByRole("radio").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await page.getByRole("checkbox", { name: "Games may play sounds" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
  });
});

const readPosition = (page: Page): Promise<number> => page.evaluate(() => scrollY);

// [test:app-shell/fr-008#1]
test("The focus is at the heading after a change of the page, and going back restores the position", async ({
  page,
}) => {
  await open(page, PARTS);
  await page.evaluate(() => scrollTo(0, 700));
  await expect.poll(() => readPosition(page)).toBe(700);
  // The browser may scroll before it clicks, so this keeps the position that the visitor leaves.
  await page.evaluate(() => {
    document.addEventListener("click", () => sessionStorage.setItem("left-at", String(scrollY)), {
      capture: true,
      once: true,
    });
  });

  await navigation(page).getByRole("link", { name: "Games" }).click();
  const heading = page.getByRole("heading", { level: 1, name: "Games" });
  await expect(heading).toBeFocused();
  await expect(page).toHaveTitle("Games – Knit Arcade");
  await expect(page.locator('[aria-live="polite"]')).toHaveText("Games – Knit Arcade");
  expect(await readPosition(page)).toBe(0);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Every shared part" })).toBeFocused();
  const leftAt = Number(await page.evaluate(() => sessionStorage.getItem("left-at")));
  expect(leftAt).toBeGreaterThanOrEqual(700);
  await expect.poll(() => readPosition(page)).toBe(leftAt);
});

// [test:app-shell/fr-008-filter#1]
test("A visitor changes a filter, and focus and position stay", async ({ page }) => {
  await open(page, PARTS);
  const filter = page.getByRole("link", { name: "Red scarfs" });
  await page.evaluate(() => scrollTo(0, 60));
  await filter.click();
  await expect(page).toHaveURL(`${PARTS}?scarfs=red`);
  await expect(filter).toHaveAttribute("aria-current", "page");
  await expect(filter).toBeFocused();
  expect(await readPosition(page)).toBe(60);
  await expect(page.locator('[aria-live="polite"]')).toHaveText("");
});
