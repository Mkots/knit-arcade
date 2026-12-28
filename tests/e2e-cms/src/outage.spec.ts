import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { COUNTER, INTERNAL_API, OWN_CMS, PROOF_KEY_FILE } from "@knit-arcade/browser/addresses";
import { startCounterServers } from "@knit-arcade/browser/counter/servers";
import { createGame, publish, showPictures } from "@knit-arcade/browser/games";
import { giveStitches } from "@knit-arcade/browser/items";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open } from "@knit-arcade/browser/shell";
import { startPostgres } from "@knit-arcade/test-services";
import type { Page } from "@playwright/test";

import { startBuiltCms } from "./built-cms.ts";
import { signInEditor, writeText } from "./editor.ts";

const LATER = 100;

/** Opens an address until it shows what was published last, because the web application keeps answers for some seconds. */
async function openFresh(page: Page, path: string, name: string): Promise<void> {
  await expect(async () => {
    await page.goto(path);
    const heading = page.getByRole("main").getByRole("heading", { name, exact: true });
    await expect(heading.first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 60_000 });
}

// [test:content-management/sc-002#1]
test("The arcade works while the CMS is stopped", async ({ browser, page, request }) => {
  test.setTimeout(240_000);
  await using stores = new AsyncDisposableStack();
  const postgres = stores.adopt(await startPostgres(), async (started) => {
    await started.stop();
  });
  const cms = stores.use(
    await startBuiltCms({
      origin: OWN_CMS,
      platform: INTERNAL_API,
      privateKey: await readFile(PROOF_KEY_FILE, "utf8"),
      postgres,
    }),
  );
  stores.use(await startCounterServers("paid"));
  await expect(async () => {
    expect((await fetch(`${OWN_CMS}/admin/login`)).status).toBe(200);
  }).toPass({ timeout: 60_000 });

  // Everything that players see below comes from the forms of this CMS.
  const gameId = `cms-counter-${test.info().project.name}`;
  const slug = `outage-${randomUUID()}`;
  const mara = await signInEditor(request, OWN_CMS);
  const phone = await mara.upload(browser, 800, 600);
  const desktop = await mara.upload(browser, 1920, 640);
  const landscape = await mara.upload(browser, 1200, 675);
  const square = await mara.upload(browser, 600, 600);

  const game = await mara.create("games", {
    gameId,
    title: "Counted Stitches",
    shortDescription: "Count to 100.",
    description: "Every stitch counts.",
    controls: "Press the buttons.",
    state: "published",
    categoryId: "arcade",
    position: 90,
    inputs: ["keyboard", "touch"],
    cover: { landscape, square },
    entryUrl: `${COUNTER}/`,
    protocolVersions: [1],
    capabilities: ["play"],
    module: { identifier: gameId, major: 1 },
    maxScore: 100,
    minDurationSeconds: 0,
  });
  const item = await mara.create("items", {
    name: "Outage Otter",
    description: "Knits without a pattern.",
    type: "avatar",
    rarity: "common",
    origin: "shop",
    picture: square,
    saleStartsAt: new Date(Date.now() - 86_400_000).toISOString(),
  });
  const banner = await mara.create("banners", {
    title: "Knitted before the outage",
    text: "It stays here.",
    button: "Look at it",
    pictures: { phone, desktop },
    target: { kind: "place", place: "games" },
    audience: "everybody",
    priority: 100,
  });
  const about = await mara.create("pages", {
    slug,
    title: "First pattern",
    description: "What stays",
    blocks: writeText("The first text."),
  });
  stores.defer(() =>
    // All tests share the platform. The CMS cannot take anything back any more.
    publish(
      createWithdrawal("item", item),
      createWithdrawal("banner", banner),
      createWithdrawal("page", about),
      { ...createGame(gameId, "Counted Stitches")({ state: "hidden" }), id: game, version: LATER },
    ),
  );
  await mara.publish("games", game, 1);
  await mara.publish("items", item, 1);
  await mara.publish("banners", banner, 1);
  await mara.publish("pages", about, 1);
  await mara.save("pages", about, 1, {
    title: "Second pattern",
    blocks: writeText("The text that was published last."),
  });
  await mara.publish("pages", about, 2);
  await mara.save("pages", about, 2, { title: "Only a draft" });

  await cms.stop();
  await expect(fetch(`${OWN_CMS}/admin/login`)).rejects.toThrow("fetch failed");

  await showPictures(page);
  await openFresh(page, "/", "Knitted before the outage");
  await openFresh(page, `/pages/${slug}`, "Second pattern");
  await expect(page.getByRole("main")).toContainText("The text that was published last.");
  await openFresh(page, `/games/${gameId}`, "Counted Stitches");
  await expect(page.getByRole("main")).toContainText("Every stitch counts.");

  await giveStitches(await registerPlayer(page), 1500);
  await open(page, `/games/${gameId}`);
  await page.getByRole("radio", { name: /50/ }).check();
  await page.getByRole("button", { name: "Play with this stake" }).click();
  const frame = page.frameLocator('iframe[title="Counted Stitches"]');
  for (let count = 0; count < 100; count += 10) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one click after the other
    await expect(frame.locator("#state")).toHaveText(`Count: ${count}`);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one click after the other
    await frame.getByRole("button", { name: "Add 10" }).click();
  }
  await expect(page.getByRole("main")).toContainText("Won75 beads");

  await open(page, "/shop");
  await page.getByRole("button", { name: "Buy Outage Otter", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Buy for/ })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "is yours now" })).toContainText(
    "Outage Otter is yours now.",
  );
});

const createWithdrawal = (kind: "item" | "banner" | "page", id: string) => ({
  kind,
  id,
  version: LATER,
  document: null,
});
