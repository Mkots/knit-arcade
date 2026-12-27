import { expect, type Locator, test } from "@playwright/test";

import { cardOf, openInStandIn } from "./host-stand-in.ts";
import { MISMATCH } from "./views.ts";

const SIZES = [
  { width: 320, height: 480 },
  { width: 390, height: 664 },
  { width: 800, height: 480 },
  { width: 1280, height: 720 },
];
const LEAST_CARD = 56;

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (box === null) throw new Error("A part is not visible");
  return box;
}

// [test:memory-grid/fr-011#1]
test.describe("The whole board and the status fit into 320 by 480 pixels", () => {
  for (const size of SIZES) {
    test(`and into ${size.width} by ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      const host = await openInStandIn(page, { onReady: ({ start }) => start(MISMATCH) });
      const { game } = host;
      const numbers = game.getByRole("definition");
      const cards = game.getByRole("gridcell").getByRole("button");
      await expect(numbers).toHaveText(["0 of 8", "9", "2:56", "0"]);
      await expect(cards).toHaveCount(16);

      for (const part of [...(await numbers.all()), ...(await cards.all())]) {
        const { x, y, width, height } = await boxOf(part);
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(size.width);
        expect(y + height).toBeLessThanOrEqual(size.height);
      }
      for (const card of await cards.all()) {
        const { width, height } = await boxOf(card);
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(LEAST_CARD);
      }
      const isScrolledSideways = await game
        .locator("html")
        .evaluate(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth);
      expect(isScrolledSideways).toBe(false);

      await cardOf(game, 16).click();
      await expect.poll(host.selections).toEqual([{ kind: "open", card: 16 }]);
    });
  }
});
