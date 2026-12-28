import type { MeteorView } from "@knit-arcade/meteor-rush-server/messages";
import { expect, type Page, test } from "@playwright/test";

import { fieldOf, MIDDLE, openInStandIn, DARK } from "./host-stand-in.ts";
import { compare } from "./pictures.ts";

const SECOND_MS = 1000;
/** Protected after a hit, so that everything that can decorate is there. */
const HIT: Partial<MeteorView> = { ...MIDDLE, step: 440, lives: 1, hits: 2, isProtected: true };

async function openHit(page: Page, reducedMotion: boolean) {
  const host = await openInStandIn(page, { preferences: { ...DARK, reducedMotion } });
  await page.keyboard.press("ArrowLeft");
  await host.show(MIDDLE);
  await host.show(HIT);
  await expect(host.game.getByRole("definition").first()).toHaveText("1");
  await page.waitForTimeout(100);
  return { ...host, takePicture: () => fieldOf(host.game).screenshot() };
}

// [test:meteor-rush/fr-016#1]
test.describe("With reduced motion only ship, meteors and stars move", { tag: "@desktop" }, () => {
  test("and everything else stands still, also after a hit", async ({ page }) => {
    const { show, takePicture } = await openHit(page, true);
    const picture = await takePicture();
    for (const pause of [130, 270, SECOND_MS]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one picture after the other
      await page.waitForTimeout(pause);
      // oxlint-disable-next-line eslint/no-await-in-loop -- one picture after the other
      expect(await compare(page, picture, await takePicture())).toBeUndefined();
    }
    const [falling] = MIDDLE.stars ?? [];
    await show({ ...HIT, step: 450, stars: [{ id: 3, x: falling?.x ?? 0, y: 400 }] });
    await page.waitForTimeout(200);
    expect(await compare(page, picture, await takePicture())).toBeDefined();
  });

  test("and without it, the sky moves and the ship blinks", async ({ page }) => {
    const { takePicture } = await openHit(page, false);
    const picture = await takePicture();
    await page.waitForTimeout(SECOND_MS);
    expect(await compare(page, picture, await takePicture())).toBeDefined();
  });
});
