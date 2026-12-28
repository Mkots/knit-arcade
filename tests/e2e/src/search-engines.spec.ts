import { randomUUID } from "node:crypto";

import { OWN_WEB, WEB } from "@knit-arcade/browser/addresses";
import { expect, test } from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";
import { z } from "zod";

import { answerLobby, answerSite, describePage, publishContent } from "./content.ts";
import { startOwnWeb } from "./own-web.ts";

/** What a program finds in the head of the open page. */
async function readHead(page: Page) {
  const all = (selector: string, attribute: string) =>
    page
      .locator(selector)
      .evaluateAll((elements, name) => elements.map((one) => one.getAttribute(name)), attribute);
  const only = async (selector: string, attribute = "content") => {
    const values = await all(selector, attribute);
    expect(values, selector).toHaveLength(1);
    return values[0] ?? "";
  };
  return {
    title: await page.title(),
    description: await only('meta[name="description"]'),
    canonical: await only('link[rel="canonical"]', "href"),
    shared: {
      url: await only('meta[property="og:url"]'),
      title: await only('meta[property="og:title"]'),
      description: await only('meta[property="og:description"]'),
      picture: await only('meta[property="og:image"]'),
    },
  };
}

const structuredSchema = z.array(
  z.object({ "@type": z.string(), name: z.string(), url: z.string() }),
);

const readStructured = async (page: Page) =>
  structuredSchema.parse(
    (await page.locator('script[type="application/ld+json"]').allTextContents()).map((text) =>
      JSON.parse(text),
    ),
  );

// [test:lobby-content/fr-018#1]
test.describe("The lobby opened with additional parameters has one canonical address without them, a title, a description and data for shared links", () => {
  test.use({ javaScriptEnabled: false });

  test("The lobby", async ({ page }) => {
    const response = await page.goto("/?utm_source=friend&page=2");
    expect(response?.headers()["x-robots-tag"]).toBeUndefined();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const head = await readHead(page);
    expect(head.canonical).toBe(`${WEB}/`);
    expect(head.shared).toEqual({
      url: head.canonical,
      title: head.title,
      description: head.description,
      picture: `${WEB}/share.png`,
    });
    expect(await readStructured(page)).toEqual([
      { "@type": "WebSite", name: "Knit Arcade", url: `${WEB}/` },
    ]);
    const picture = await page.request.get(head.shared.picture);
    expect(picture.headers()["content-type"]).toBe("image/png");
  });

  test("An editorial page", async ({ page }) => {
    const document = describePage("search-test", "How we knit", "With two needles.");
    await using _ = await publishContent({ kind: "page", document });
    const response = await page.goto("/pages/search-test?utm_source=friend");
    expect(response?.headers()["x-robots-tag"]).toBeUndefined();
    const head = await readHead(page);
    expect(head).toMatchObject({
      title: "How we knit – Knit Arcade",
      description: "What How we knit is about.",
      canonical: `${WEB}/pages/search-test`,
      shared: { title: "How we knit", url: `${WEB}/pages/search-test` },
    });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("How we knit");
    expect(await readStructured(page)).toEqual([
      { "@type": "WebPage", name: "How we knit", url: head.canonical },
    ]);
  });

  test("Every other listed page has a title and a description of its own", async ({ page }) => {
    const heads = [];
    for (const path of [
      "/",
      "/games",
      "/games/yarn-chase",
      "/tournaments",
      "/rankings",
      "/season",
    ]) {
      await page.goto(`${path}?from=friend`);
      const head = await readHead(page);
      expect(head.canonical).toBe(new URL(path, WEB).href);
      expect(head.title.length).toBeLessThanOrEqual(60);
      expect(head.description.length).toBeLessThanOrEqual(160);
      heads.push(head.title);
    }
    expect(new Set(heads).size).toBe(heads.length);
  });
});

test("Every answer that nobody may list says so", async ({ request }) => {
  const readRobots = async (path: string) => (await request.get(path)).headers()["x-robots-tag"];
  for (const path of ["/", "/games", "/games/yarn-chase", "/tournaments", "/rankings", "/season"]) {
    expect(await readRobots(path), path).toBeUndefined();
  }
  const others = [
    "/games?category=arcade",
    "/games/old-scarf",
    "/games/never-heard-of-it",
    "/pages/never-published",
    "/preview/never-created",
    "/play/yarn-chase",
    "/settings",
    "/register",
    "/account",
    "/never-heard-of-it",
    "/sitemap.xml",
    "/api/v1/games",
  ];
  for (const path of others) expect(await readRobots(path), path).toBe("noindex");
});

test("The site map and the rules for programs", { tag: "@desktop" }, async ({ request }) => {
  const rules = await request.get("/robots.txt");
  expect(rules.headers()["content-type"]).toBe("text/plain; charset=utf-8");
  expect(await rules.text()).toContain(`Sitemap: ${WEB}/sitemap.xml`);

  await using web = await startOwnWeb(undefined);
  const failed = await request.get(`${OWN_WEB}/sitemap.xml`);
  expect(failed.status()).toBe(503);
  expect(failed.headers()["retry-after"]).toBe("30");
  const tournament = randomUUID();
  const listed = { ...answerLobby([]), "/v1/site": answerSite(["help", "Help"]) };
  web.answer({
    ...listed,
    "/v1/tournaments": (question: URLSearchParams) => ({
      tournaments: question.get("state") === "scheduled" ? [{ id: tournament }] : [],
      nextCursor: null,
    }),
  });
  await expect(async () => {
    const response = await request.get(`${OWN_WEB}/sitemap.xml`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/xml; charset=utf-8");
    expect(response.headers()["cache-control"]).toBe("public, max-age=60");
    const text = await response.text();
    expect(text).toContain(`<loc>${OWN_WEB}/games/yarn-chase</loc>`);
    expect(text).toContain(`<loc>${OWN_WEB}/pages/help</loc>`);
    expect(text).toContain(`<loc>${OWN_WEB}/tournaments/${tournament}</loc>`);
  }).toPass({ timeout: 10_000 });
});
