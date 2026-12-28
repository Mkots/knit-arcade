import { randomUUID } from "node:crypto";

import { SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { createGame, publish } from "@knit-arcade/browser/games";
import { expect, test } from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";

const readAll = (page: Page, selector: string, attribute: string) =>
  page
    .locator(selector)
    .evaluateAll((elements, name) => elements.map((one) => one.getAttribute(name)), attribute);
const readCanonical = (page: Page) => readAll(page, 'link[rel="canonical"]', "href");

/** The structured data of the open page, as a program finds them. */
const readData = async (page: Page): Promise<unknown[]> =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).map((text) =>
    JSON.parse(text),
  );

test.use({ javaScriptEnabled: false });

// [test:game-catalog/fr-017#1]
test("A robot gets one canonical address and structured data without a rating", async ({
  page,
}) => {
  const gameId = `search-${randomUUID().slice(0, 8)}`;
  const shortDescription = "Wool & needles </script><script>document.title = 'wrong'</script>";
  const change = createGame(gameId, "Lost Stitch", { shortDescription: { en: shortDescription } });
  const address = `${WEB}/games/${gameId}`;
  const cover = `${SANDBOX}/media/public/cms/landscape.webp`;
  await publish(change());
  try {
    for (const path of [address, `${address}?utm_source=friend&page=2`]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      expect(response?.headers()["x-robots-tag"]).toBeUndefined();
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      expect(await readCanonical(page)).toEqual([address]);
      expect(await page.title()).toBe("Lost Stitch – Knit Arcade");
      expect(await readAll(page, 'meta[name="description"]', "content")).toEqual([
        shortDescription,
      ]);
      expect(await readAll(page, 'meta[property="og:image"]', "content")).toEqual([cover]);
      // Exactly these, so neither a rating nor a price.
      expect(await readData(page)).toEqual([
        {
          "@context": "https://schema.org",
          "@type": "VideoGame",
          name: "Lost Stitch",
          description: shortDescription,
          url: address,
          inLanguage: "en",
          image: [cover],
          genre: "Arcade",
          gamePlatform: "Web browser",
          playMode: "SinglePlayer",
        },
      ]);
    }
  } finally {
    await publish(change({ state: "hidden" }));
  }
});

// [test:game-catalog/fr-017-withdrawn#1]
test("A withdrawn game and a filtered catalog forbid indexing", async ({ page }) => {
  const withdrawn = await page.goto("/games/old-scarf");
  expect(withdrawn?.status()).toBe(200);
  expect(withdrawn?.headers()["x-robots-tag"]).toBe("noindex");
  expect(await readData(page)).toEqual([]);

  const filtered = await page.goto("/games?category=puzzles");
  expect(filtered?.headers()["x-robots-tag"]).toBe("noindex");
  // Whoever follows a link to a category still finds the page that is listed.
  expect(await readCanonical(page)).toEqual([`${WEB}/games`]);
  const whole = await page.goto("/games");
  expect(whole?.headers()["x-robots-tag"]).toBeUndefined();
});
