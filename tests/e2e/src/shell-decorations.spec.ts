import { open, PARTS } from "@knit-arcade/browser/shell";
import { expect, type Locator, type Page, test } from "@playwright/test";

const card = (page: Page) => page.locator("main .stitched.lift");
const band = (page: Page) => page.locator(".knitted-band");
const line = (page: Page) => page.locator(".yarn-line").first();

const readEdge = (place: Locator) =>
  place.evaluate((element) => {
    const { display, borderTopStyle, borderTopWidth, top, pointerEvents, content } =
      getComputedStyle(element, "::before");
    return { display, borderTopStyle, borderTopWidth, top, pointerEvents, content };
  });

const readShape = (place: Locator) =>
  place.evaluate((element) => {
    const { maskImage, height, pointerEvents } = getComputedStyle(element);
    return { maskImage, height, pointerEvents };
  });

const readColor = (place: Locator) =>
  place.evaluate((element) => getComputedStyle(element).backgroundColor);

// [test:app-shell/fr-022#1]
test.describe("Cards, header and dividers have their knitted decoration in both themes, hidden from assistive technology", () => {
  test("with the same shapes in other colors", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, PARTS);
    await expect(band(page)).toHaveCount(1);
    await expect(page.locator("header + .knitted-band")).toHaveCount(1);
    const readShapes = async () => [
      await readEdge(card(page)),
      await readShape(band(page)),
      await readShape(line(page)),
    ];
    const readColors = async () => [await readColor(band(page)), await readColor(line(page))];
    const light = { shapes: await readShapes(), colors: await readColors() };
    expect(light.shapes).toEqual([
      expect.objectContaining({ borderTopStyle: "dashed", top: "8px", pointerEvents: "none" }),
      expect.objectContaining({ height: "8px", pointerEvents: "none" }),
      expect.objectContaining({ height: "8px", pointerEvents: "none" }),
    ]);

    await page.emulateMedia({ colorScheme: "dark" });
    expect(await readShapes()).toEqual(light.shapes);
    const dark = await readColors();
    for (const [index, color] of dark.entries()) expect(color).not.toBe(light.colors[index]);

    for (const element of [band(page), line(page)]) {
      await expect(element).toHaveAttribute("aria-hidden", "true");
      await expect(element).toHaveText("");
    }
    // An empty content is not read to anybody.
    expect((await readEdge(card(page))).content).toBe('""');
  });

  test("in a dialog, too", async ({ page }) => {
    await open(page, PARTS);
    await page.getByRole("button", { name: "Open the dialog", exact: true }).click();
    const edge = await readEdge(page.locator("dialog .stitched"));
    expect(edge).toMatchObject({ borderTopStyle: "dashed", display: "block" });
  });

  test("without touching a text or taking a click", async ({ page }) => {
    await open(page, PARTS);
    const button = card(page).getByRole("button");
    const [outer, inner] = [await card(page).boundingBox(), await button.boundingBox()];
    // The stitches are from 8 to 10 pixels away from the edge.
    expect((inner?.x ?? 0) - (outer?.x ?? 0)).toBeGreaterThanOrEqual(10);
    expect((inner?.y ?? 0) - (outer?.y ?? 0)).toBeGreaterThanOrEqual(10);
    await button.click();
    await expect(button).toBeFocused();
  });
});

// [test:app-shell/fr-022-forced#1]
test("The device forces its own colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, PARTS);
  await expect(band(page)).toBeHidden();
  await expect(line(page)).toBeHidden();
  expect((await readEdge(card(page))).display).toBe("none");

  await expect(card(page)).toContainText("A card with a stitched edge");
  const field = page.getByRole("textbox", { name: "A field" });
  await expect(field).toHaveCSS("border-top-style", "solid");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => {
    const focused = document.activeElement;
    return focused === null ? "" : getComputedStyle(focused).outlineStyle;
  });
  expect(outline).toBe("solid");
  await card(page).getByRole("button").click();
  await expect(card(page).getByRole("button")).toBeFocused();
});
