import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { OWN_WEB, SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { showPictures } from "@knit-arcade/browser/games";
import { expect, test } from "@knit-arcade/browser/player";
import { readOverflow } from "@knit-arcade/browser/shell";
import type { EditorialPage } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  answerLobby,
  answerSite,
  createPreview,
  describeBanner,
  describePage,
  describeTile,
} from "./content.ts";
import { startOwnWeb } from "./own-web.ts";

const footer = (page: Page) => page.getByRole("contentinfo");

/** One with everything that the text of a page can have. */
const help: EditorialPage = {
  slug: "help",
  title: "Help",
  description: "How everything works.",
  blocks: [
    { kind: "heading", level: 2, content: [{ text: "Beads" }] },
    {
      kind: "paragraph",
      content: [
        { text: "You " },
        { text: "never", bold: true },
        { text: " pay with " },
        { text: "money", italic: true },
        { text: ". <script>document.title = 'wrong'</script> Look at " },
        { text: "the games", path: "/games" },
        { text: " or " },
        { text: "a pattern", href: "https://example.com/pattern?size=1" },
        { text: "." },
      ],
    },
    { kind: "heading", level: 3, content: [{ text: "How to start" }] },
    {
      kind: "list",
      ordered: true,
      items: [[{ text: "Pick a game" }], [{ text: "Play it", bold: true }]],
    },
    { kind: "list", ordered: false, items: [[{ text: "No hurry" }]] },
    {
      kind: "picture",
      picture: {
        url: `${SANDBOX}/media/public/cms/help.webp`,
        width: 600,
        height: 400,
        alt: "Purl with a book",
      },
    },
  ],
  updatedAt: "2027-01-10T09:00:00.000Z",
};

test("A page with every element is readable, and the footer leads to it", async ({ page }) => {
  await using _ = await startOwnWeb({
    ...answerLobby([]),
    "/v1/pages/help": help,
    "/v1/site": answerSite(["terms", "Terms"], ["help", "Help"], ["other", "Something else"]),
  });
  await showPictures(page);
  await page.goto(`${OWN_WEB}/`);
  await expect(footer(page).getByRole("link")).toHaveText(["Help", "Terms"]);
  await footer(page).getByRole("link", { name: "Help" }).click();

  const text = page.getByRole("article");
  await expect(text.getByRole("heading", { level: 1 })).toHaveText("Help");
  await expect(page).toHaveTitle("Help – Knit Arcade");
  await expect(text.getByRole("heading", { level: 2 })).toHaveText("Beads");
  await expect(text.getByRole("heading", { level: 3 })).toHaveText("How to start");
  await expect(text.locator("strong")).toHaveText(["never", "Play it"]);
  await expect(text.locator("em")).toHaveText("money");
  await expect(text.locator("ol > li")).toHaveText(["Pick a game", "Play it"]);
  await expect(text.locator("ul > li")).toHaveText("No hurry");
  await expect(text.getByRole("img", { name: "Purl with a book" })).toBeVisible();
  // Shown as the text that it is.
  await expect(text).toContainText("<script>document.title = 'wrong'</script>");
  const outside = text.getByRole("link", { name: "a pattern" });
  await expect(outside).toHaveAttribute("href", "https://example.com/pattern?size=1");
  await expect(outside).toHaveAttribute("rel", "noopener");
  // To the end, where the bar at the bottom covers no link in part.
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await page.setViewportSize({ width: 320, height: 568 });
  expect(await readOverflow(page)).toBe(0);

  await text.getByRole("link", { name: "the games" }).click();
  await expect(page).toHaveURL(`${OWN_WEB}/games`);
});

test("Pages work without the information for every page", async ({ page }) => {
  const { "/v1/site": _site, ...answers } = answerLobby(["First"]);
  await using _ = await startOwnWeb({ ...answers, "/v1/pages/help": help });
  await page.goto(`${OWN_WEB}/pages/help`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Help");
  await expect(footer(page)).toHaveCount(0);
  await page.goto(`${OWN_WEB}/`);
  await expect(page.getByRole("heading", { name: "First" })).toBeVisible();
});

test("A missing page is missing, and during an outage nobody knows", async ({ page }) => {
  await using web = await startOwnWeb(answerLobby([]));
  for (const slug of ["never-published", "Not a page"]) {
    const response = await page.goto(`${OWN_WEB}/pages/${encodeURIComponent(slug)}`);
    expect(response?.status()).toBe(404);
    await expect(page.locator("main")).toContainText("There is nothing at this address.");
  }
  web.answer(undefined);
  const response = await page.goto(`${OWN_WEB}/pages/help`);
  expect(response?.status()).toBe(503);
  expect(response?.headers()["retry-after"]).toBe("30");
  await expect(page.locator("main")).toContainText("cannot show this page right now");
});

async function openPreview(page: Page, url: string) {
  expect(url.startsWith(`${WEB}/preview/`)).toBe(true);
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  expect(response?.headers()).toMatchObject({
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex",
    "referrer-policy": "no-referrer",
  });
  await expect(page.locator("main")).toContainText("Preview, not public");
  await expect(page.locator("main")).toContainText("This link works until");
}

async function expectNowhereElse(page: Page, text: string) {
  for (const path of ["/", "/sitemap.xml", "/games", "/pages/draft"]) {
    expect(await (await page.request.get(path)).text(), path).not.toContain(text);
  }
}

// [test:lobby-content/fr-020#1]
test.describe("A draft is only visible through its preview, which says that it is one", () => {
  test("for a banner whose time has not come", async ({ page }) => {
    const change = { audience: "players", startsAt: "2030-01-01T00:00:00.000Z" };
    const url = await createPreview("banner", describeBanner("Secret weekend", change));
    await openPreview(page, url);
    const banners = page.getByRole("region", { name: "Announcements" });
    await expect(banners.getByRole("heading").first()).toHaveText("Secret weekend");
    await expect(page.getByRole("heading", { name: "All games" })).toBeVisible();
    await expectNowhereElse(page, "Secret weekend");

    // Another link is no link.
    const other = url.slice(0, -2) + (url.at(-2) === "A" ? "B" : "A") + url.slice(-1);
    expect((await page.goto(other))?.status()).toBe(404);
    await expect(page.locator("main")).toContainText("There is nothing at this address.");
  });

  test("for a promo tile", async ({ page }) => {
    await openPreview(page, await createPreview("promotion", describeTile("Secret hats")));
    await expect(page.getByRole("heading", { level: 3, name: "Secret hats" })).toBeVisible();
    await expectNowhereElse(page, "Secret hats");
  });

  test("for a page", async ({ page }) => {
    const draft = describePage("draft", "Secret plans", "Nobody knows this yet.");
    await openPreview(page, await createPreview("page", draft));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Secret plans");
    await expect(page.locator("main")).toContainText("Nobody knows this yet.");
    await expectNowhereElse(page, "Secret plans");
    expect((await page.request.get("/pages/draft")).status()).toBe(404);
  });
});
