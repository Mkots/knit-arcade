import { expect, type Locator, test } from "@playwright/test";

import { fieldOf, LOST, MIDDLE, openInStandIn, DARK } from "./host-stand-in.ts";
import { compare } from "./pictures.ts";

const SIZES = [
  { width: 320, height: 480 },
  { width: 480, height: 320 },
  { width: 412, height: 839 },
  { width: 1280, height: 720 },
];
const LEAST_BUTTON = 44;

async function boxOf(part: Locator) {
  const box = await part.boundingBox();
  if (box === null) throw new Error("A part is not visible");
  return box;
}

// [test:meteor-rush/fr-013#1]
test.describe(
  "The whole game fits into 320 by 480 and 480 by 320 pixels",
  { tag: "@phone" },
  () => {
    for (const size of SIZES) {
      test(`and into ${size.width} by ${size.height}`, async ({ page }) => {
        await page.setViewportSize(size);
        const { game, show, emit } = await openInStandIn(page, { mode: "paid" });
        const buttons = game.getByRole("button");
        const isInside = async (part: Locator): Promise<void> => {
          const { x, y, width, height } = await boxOf(part);
          expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
          expect(x + width).toBeLessThanOrEqual(size.width);
          expect(y + height).toBeLessThanOrEqual(size.height);
        };
        const expectButtons = async (names: readonly string[]): Promise<void> => {
          await expect(buttons).toHaveText([...names]);
          for (const button of await buttons.all()) {
            await isInside(button);
            const { width, height } = await boxOf(button);
            expect(Math.min(width, height)).toBeGreaterThanOrEqual(LEAST_BUTTON);
          }
        };

        await show(MIDDLE);
        const numbers = game.getByRole("definition");
        await expect(numbers).toHaveText(["2", "99 s", "310"]);
        for (const number of await numbers.all()) await isInside(number);
        const field = await boxOf(fieldOf(game));
        await isInside(fieldOf(game));
        expect(field.width / field.height).toBeCloseTo(360 / 640, 2);
        // The status stands beside the field and never on it.
        for (const number of await numbers.all()) {
          const { x, y, width, height } = await boxOf(number);
          expect(x + width <= field.x + 1 || y + height <= field.y + 1).toBe(true);
        }
        await expectButtons(["Leave"]);
        await buttons.click();
        await expectButtons(["Play on", "Leave the run"]);
        await buttons.first().click();
        await show(LOST);
        await emit("play.continue_offered", { remainingMs: 30_000, continuesLeft: 1 });
        await expectButtons(["Continue with 1 life", "End the run"]);

        const isScrollable = await game
          .locator("html")
          .evaluate(
            ({ scrollWidth, clientWidth, scrollHeight, clientHeight }) =>
              scrollWidth > clientWidth || scrollHeight > clientHeight,
          );
        expect(isScrollable).toBe(false);
      });
    }

    test("and a meteor has another outline than a star", async ({ page }) => {
      const { game, show } = await openInStandIn(page, {
        preferences: { ...DARK, reducedMotion: true },
      });
      // The explanation of the controls goes away.
      await page.keyboard.press("ArrowLeft");
      const pictureOf = async (view: Parameters<typeof show>[0]) => {
        await show(view);
        await expect(game.getByRole("definition").last()).toHaveText(String(view.score));
        await page.waitForTimeout(200);
        return fieldOf(game).screenshot();
      };
      const empty = await pictureOf({ score: 1 });
      const meteor = await pictureOf({ score: 2, meteors: [{ id: 1, x: 90, y: 200 }] });
      const star = await pictureOf({ score: 3, stars: [{ id: 2, x: 90, y: 200 }] });
      const meteorShape = await compare(page, empty, meteor);
      const starShape = await compare(page, empty, star);
      for (const { x, y } of [meteorShape?.middle, starShape?.middle].map((place) => ({
        x: place?.x ?? 0,
        y: place?.y ?? 0,
      }))) {
        expect(x).toBeCloseTo(90 / 360, 1);
        expect(y).toBeCloseTo(200 / 640, 1);
      }
      expect(meteorShape?.roundness).toBeGreaterThan(0.75);
      expect(starShape?.roundness).toBeLessThan(0.6);
    });
  },
);
