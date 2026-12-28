import { API, GATEWAY_KEY } from "@knit-arcade/browser/addresses";
import { menuButton, open, PARTS, SMALL } from "@knit-arcade/browser/shell";
import { expect, type Page, test } from "@playwright/test";

import { answer, content, failure } from "./sections.ts";

const UNTRANSLATED = "Your choices stay in this browser. They do not belong to an account.";

/** Every text of the page, every accessible name and its description. Names of languages are in their own language. */
async function readTexts(page: Page): Promise<string[]> {
  const nodes = await page.evaluate(() => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() !== null) {
      const { parentElement, textContent } = walker.currentNode;
      const isForeign = parentElement?.closest("script, style, [lang]:not(html)");
      if (isForeign === null) texts.push(textContent ?? "");
    }
    return texts;
  });
  const names = await page.evaluate(() => {
    const attributes = ["aria-label", "alt", "title", "placeholder", "content"];
    const elements = [...document.querySelectorAll('body *, meta[name="description"]')];
    return elements.flatMap((element) =>
      attributes.map((attribute) => element.getAttribute(attribute) ?? ""),
    );
  });
  return [...nodes, ...names, await page.title()];
}

/** A text can contain another one, such as the title of a page its name. */
function isUnmarked(text: string): boolean {
  const rest = text.replaceAll(/⟦[^⟦⟧]*⟧/g, "");
  return rest === text ? /\p{L}/u.test(text) : isUnmarked(rest);
}

/** What the editors wrote about the games. It has no translation into the test language. */
async function readCatalog(): Promise<string> {
  const headers = { "x-gateway-key": GATEWAY_KEY };
  return (await fetch(new URL("/v1/games", API), { headers })).text();
}

/** The texts of the platform that miss the marks of the test language. */
async function findUnmarked(page: Page): Promise<string[]> {
  const catalog = await readCatalog();
  const isEdited = (text: string) => catalog.includes(JSON.stringify(text));
  return [...new Set((await readTexts(page)).filter(isUnmarked))].filter((text) => !isEdited(text));
}

// [test:app-shell/fr-019#1]
test("Every visible text comes from the catalog, with its plural form", async ({ page }) => {
  await open(page, "/en-XA");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-XA");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("⟦Knit Arcade⟧");
  expect(await findUnmarked(page)).toEqual([]);

  // Links keep the language.
  await page.setViewportSize(SMALL);
  await page.getByRole("link", { name: "⟦Games⟧" }).click();
  await expect(page).toHaveURL("/en-XA/games");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("⟦Games⟧");
  await expect(page).toHaveTitle("⟦⟦Games⟧ – Knit Arcade⟧");

  await open(page, `/en-XA${PARTS}`);
  await expect(page.getByText("⟦1,234,567 beads⟧")).toBeVisible();
  await expect(page.getByText("⟦1 bead⟧")).toBeVisible();

  await open(page, "/settings");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("body")).not.toContainText("⟦");
});

// [test:app-shell/fr-019-fallback#1]
test("A text without a translation appears in English", async ({ page }) => {
  await open(page, "/en-XA/settings");
  await expect(page.getByText(UNTRANSLATED, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("⟦Settings⟧");
});

// [test:app-shell/fr-019-unknown#1]
test("The address starts with the language xx that is not offered", async ({ page, request }) => {
  for (const path of ["/xx", "/xx/settings", "/en/settings"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
  }
  await open(page, "/xx/settings");
  await expect(page).toHaveURL("/xx/settings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A dropped stitch");
});

// [test:app-shell/sc-003#1]
test("The pages show only marked texts in the test language", async ({ page }) => {
  await page.setViewportSize(SMALL);
  await open(page, "/en-XA/settings");
  await menuButton(page).click();
  expect(await findUnmarked(page)).toEqual([UNTRANSLATED]);

  await answer(page, "first", failure(500, "yarn_tangled"));
  await answer(page, "second", content());
  await open(page, `/en-XA${PARTS}`);
  await expect(page.getByText("⟦Something got tangled here.⟧")).toBeVisible();
  await expect(page.getByText("⟦There is no scarf yet.⟧")).toBeVisible();
  await page.getByRole("button", { name: "⟦Show a notice⟧" }).click();
  await page.context().setOffline(true);
  await expect(page.getByText("The connection is lost.")).toBeVisible();
  await page.getByRole("button", { name: "⟦Open the dialog⟧" }).click();
  await expect(page.getByRole("dialog", { name: "⟦Unravel the scarf?⟧" })).toBeVisible();
  expect(await findUnmarked(page)).toEqual([]);
});
