import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { OWN_WEB, WEB } from "@knit-arcade/browser/addresses";
import { showPictures } from "@knit-arcade/browser/games";
import { giveStitches } from "@knit-arcade/browser/items";
import { leaveBeads } from "@knit-arcade/browser/ledger";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { answerSite } from "./content.ts";
import { startOwnWeb } from "./own-web.ts";
import { addSettledSession, answerProfile, readNickname } from "./profiles.ts";

const PLAYER = "WoollyFox0042";
const OWN_PROFILE = `${OWN_WEB}/players/${PLAYER}`;
const UNAVAILABLE = { status: "unavailable" } as const;

const site = { "/v1/site": answerSite() };
const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** Opens the own profile of a new player, and returns their nickname. */
async function openOwnProfile(page: Page): Promise<string> {
  await open(page, "/profile");
  return readNickname(page);
}

test.describe("The page of a player", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`shows everything that a profile has, in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await showPictures(page);
      await using _ = await startOwnWeb({ ...site, ...answerProfile(PLAYER) });
      await open(page, OWN_PROFILE);

      await expect(heading(page)).toHaveText(PLAYER);
      await expect(page.getByText("In the arcade since January 2027")).toBeVisible();
      for (const place of ["avatar", "frame", "background"]) {
        await expect(page.getByRole("img", { name: `The picture of the ${place}` })).toBeVisible();
      }
      await expect(section(page, "Level")).toContainText("Level 12 in Spring Wool");
      const games = section(page, "Games").getByRole("listitem");
      await expect(games.first()).toContainText(/Sessions\s*1,204/);
      await expect(games.first()).toContainText(/Best score\s*98,000/);
      await expect(games.first().getByRole("link", { name: "Yarn Chase" })).toBeVisible();
      await expect(games.last()).toContainText("Old Scarf");
      await expect(games.last().getByRole("link")).toHaveCount(0);
      const tournaments = section(page, "Tournaments");
      await expect(tournaments).toContainText("Place 1 of 4");
      await expect(tournaments).toContainText("Feb 28, 2027");
      await expect(section(page, "Achievements")).toContainText(/First Stitch\s*Gold/);
      expect(await findAccessibilityViolations(page)).toEqual([]);

      await page.setViewportSize({ width: 320, height: 568 });
      expect(await readOverflow(page)).toBe(0);

      await tournaments.getByRole("link", { name: "Page 2" }).click();
      await expect(page).toHaveURL(`${OWN_PROFILE}?page=2`);
    });
  }

  test("is a neutral one for a nickname that nobody has", async ({ page }) => {
    const response = await page.goto("/players/WoollyFox0000");
    expect(response?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  });
});

// [test:player-profile/fr-014#1]
test("Search engines are told not to index a profile, and find none in the site map", async ({
  page,
}) => {
  await registerPlayer(page);
  const nickname = await openOwnProfile(page);
  for (const path of [`/players/${nickname}`, `/players/${nickname}?page=2`, "/profile"]) {
    await page.goto(path);
    const robots = page.locator('meta[name="robots"]');
    await expect(robots, path).toHaveCount(1);
    await expect(robots, path).toHaveAttribute("content", "noindex");
  }
  const sitemap = await page.request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).not.toMatch(/\/players|\/profile/);
});

// [test:player-profile/fr-015#1]
test("A failed part offers another try while the others are shown, and does not look empty", async ({
  page,
}) => {
  const failed = {
    level: UNAVAILABLE,
    games: UNAVAILABLE,
    tournaments: UNAVAILABLE,
    achievements: UNAVAILABLE,
  };
  const parts = [
    ["level", "Level"],
    ["games", "Games"],
    ["tournaments", "Tournaments"],
    ["achievements", "Achievements"],
  ] as const;
  await showPictures(page);
  await using web = await startOwnWeb({ ...site });
  for (const [field, name] of parts) {
    web.answer({ ...site, ...answerProfile(PLAYER, { [field]: failed[field] }) });
    await open(page, OWN_PROFILE);
    await expect(heading(page)).toHaveText(PLAYER);
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(retry).toHaveCount(1);
    await expect(section(page, name)).toContainText("cannot reach this part");
    await expect(section(page, name)).not.toContainText(/No .* yet/);
    expect(await findAccessibilityViolations(page)).toEqual([]);

    web.answer({ ...site, ...answerProfile(PLAYER) });
    await section(page, name).getByRole("button", { name: "Try again" }).click();
    await expect(retry).toHaveCount(0);
    await expect(section(page, name)).not.toContainText("cannot reach this part");
  }
});

// [test:player-profile/fr-015-loading#1]
test("A slow profile shows a placeholder", async ({ page }) => {
  await registerPlayer(page);
  const nickname = await openOwnProfile(page);
  const { promise: isReleased, resolve: release } = Promise.withResolvers<void>();
  await page.route("**/_serverFn/**", async (route) => {
    await isReleased;
    await route.continue();
  });
  await page.getByRole("link", { name: nickname }).click();
  await expect(heading(page)).toHaveText("Player");
  await expect(page.locator("main [aria-busy=true]")).toContainText("Loading…");
  release();
  await expect(heading(page)).toHaveText(nickname);
  await expect(page.locator("main [aria-busy=true]")).toHaveCount(0);
});

// [test:player-profile/fr-015-picture#1]
test("A missing picture is replaced by a neutral one of the same size", async ({ page }) => {
  await using web = await startOwnWeb({ ...site, ...answerProfile(PLAYER) });
  const avatar = page.getByRole("img", { name: /^The picture of the avatar/ });
  await showPictures(page);
  await open(page, OWN_PROFILE);
  await expect(avatar).toHaveJSProperty("tagName", "IMG");
  const size = await avatar.boundingBox();

  await page.route("**/media/public/cms/avatar.webp", (route) => route.fulfill({ status: 404 }));
  await open(page, OWN_PROFILE);
  const neutral = page.getByRole("img", {
    name: "The picture of the avatar. This picture is not here right now",
  });
  await expect(neutral).toBeVisible();
  expect(await neutral.boundingBox()).toEqual(size);
  await expect(heading(page)).toHaveText(PLAYER);

  // Nobody knows the items at the moment.
  const appearance = { avatar: null, frame: null, background: null };
  web.answer({ ...site, ...answerProfile(PLAYER, { appearance }) });
  await open(page, OWN_PROFILE);
  await expect(page.getByRole("img", { name: "This picture is not here right now" })).toHaveCount(
    3,
  );
  await expect(heading(page)).toHaveText(PLAYER);
  await expect(section(page, "Level")).toContainText("Level 12");
});

// [test:player-profile/sc-001#1]
test("No private value is in the answer or on the page", async ({ page, browser }) => {
  const email = await registerPlayer(page);
  const nickname = await openOwnProfile(page);
  await leaveBeads(email, 7_351_246);
  await giveStitches(email, 8_462_357);
  const accountId = await addSettledSession(email, { stake: 100, spend: 6284, payout: 9517 });
  const cookies = await page.context().cookies();
  const session = cookies.find(({ name }) => name === "__Host-knit_session");
  expect(session).toBeDefined();
  const privateValues = [
    email,
    email.split("@")[0] ?? email,
    accountId,
    session?.value ?? "",
    "7351246",
    "7,351,246",
    "8462357",
    "8,462,357",
    "6284",
    "6,284",
    "9517",
    "9,517",
  ];

  await using guest = await browser.newContext();
  const visitor = await guest.newPage();
  const answer = await (await fetch(`${WEB}/api/v1/players/${nickname}`)).text();
  const markup = await (await fetch(`${WEB}/players/${nickname}`)).text();
  expect(answer).toContain(nickname);
  expect(markup).toContain(nickname);
  for (const value of privateValues) {
    expect(answer).not.toContain(value);
    expect(markup).not.toContain(value);
  }
  for (const reader of [visitor, page]) {
    await open(reader, `${WEB}/players/${nickname}`);
    // The session is there, but not what it cost.
    await expect(section(reader, "Games")).toContainText(/Yarn Chase\s*Sessions\s*1/);
    const shown = await reader.locator("main").evaluate(({ outerHTML }) => outerHTML);
    for (const value of privateValues) expect(shown).not.toContain(value);
  }
});
