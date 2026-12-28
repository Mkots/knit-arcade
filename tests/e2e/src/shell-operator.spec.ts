import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { API, GATEWAY_KEY, OWN_WEB } from "@knit-arcade/browser/addresses";
import { expect, test } from "@knit-arcade/browser/player";
import {
  navigation,
  open,
  PAGES,
  PARTS,
  readOverflow,
  showEverything,
} from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { answerSite } from "./content.ts";
import { broken, startOwnWeb } from "./own-web.ts";
import { answer, failure, section } from "./sections.ts";

const NOTICE = "The arcade closes at <b>noon</b> for new wool.";
const ADDRESS = "purl@example.com";

const notice = (page: Page) => page.getByRole("region", { name: "Notice from the arcade" });
const contact = (page: Page) => page.getByRole("link", { name: ADDRESS });

const readAnswer = async (path: string): Promise<unknown> =>
  (await fetch(new URL(path, API), { headers: { "x-gateway-key": GATEWAY_KEY } })).json();

/** Without the settings of the operator, everything else that the pages need. */
const answerGames = async () => ({
  "/v1/games": await readAnswer("/v1/games"),
  "/v1/games/yarn-chase": await readAnswer("/v1/games/yarn-chase"),
});

// [test:app-shell/fr-021#1]
test("The notice of the operator is above the content of every page", async ({ page }) => {
  test.setTimeout(60_000);
  const site = { ...answerSite(), notice: NOTICE, contactAddress: ADDRESS };
  await using _ = await startOwnWeb(
    { ...(await answerGames()), "/v1/site": site },
    { testPages: true },
  );
  for (const path of [...PAGES, "/games/yarn-chase", "/play/yarn-chase", "/nothing-here"]) {
    await open(page, OWN_WEB + path);
    // The text as it was written, and not as a part of the page.
    await expect(notice(page), path).toHaveText(NOTICE);
    const { y = Infinity, height = 0 } = (await notice(page).boundingBox()) ?? {};
    const content = await page.locator("main").boundingBox();
    expect(y + height, path).toBeLessThanOrEqual(content?.y ?? 0);
    expect(await readOverflow(page), path).toBe(0);
  }

  await open(page, `${OWN_WEB}/settings`);
  await expect(contact(page)).toHaveAttribute("href", `mailto:${ADDRESS}`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await showEverything(page);
  expect(await findAccessibilityViolations(page)).toEqual([]);

  // Only next to a failure that nobody can explain.
  await answer(page, "first", failure(500, "yarn_tangled"));
  await answer(page, "second", failure(404, "not_found"));
  await open(page, OWN_WEB + PARTS);
  await expect(section(page, "first")).toContainText("Something got tangled here.");
  await expect(section(page, "first").getByRole("link", { name: ADDRESS })).toBeVisible();
  await expect(section(page, "second")).toContainText("This is not here any more.");
  await expect(contact(page)).toHaveCount(1);
});

// [test:app-shell/fr-021-missing#1]
test.describe("The settings of the operator cannot be read, and the page works without notice and address", () => {
  for (const [name, site] of [
    ["without an answer", broken],
    ["with an answer that never comes", () => new Promise(() => {})],
    ["with an answer that nobody understands", { notice: 7 }],
    ["with settings that have neither", answerSite()],
  ] as const) {
    test(name, async ({ page }) => {
      await using _ = await startOwnWeb(
        { ...(await answerGames()), "/v1/site": site },
        { testPages: true },
      );
      const start = Date.now();
      await open(page, `${OWN_WEB}/settings`);
      expect(Date.now() - start).toBeLessThan(4000);
      await expect(page.getByRole("radio", { name: "Dark" })).toBeEnabled();
      await expect(notice(page)).toHaveCount(0);
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);

      await navigation(page).getByRole("link", { name: "Games" }).click();
      await expect(page.getByRole("heading", { name: "Yarn Chase" })).toBeVisible();
      await answer(page, "first", failure(500, "yarn_tangled"));
      await open(page, OWN_WEB + PARTS);
      await expect(section(page, "first")).toContainText("Something got tangled here.");
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    });
  }
});
