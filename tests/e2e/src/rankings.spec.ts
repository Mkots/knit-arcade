import { boundsOf, seasonBefore, seasonOf } from "@knit-arcade/api/seasons";
import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { OWN_WEB, WEB } from "@knit-arcade/browser/addresses";
import { calm, disturb } from "@knit-arcade/browser/api-proxy";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { open, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { SeasonRanking } from "@knit-arcade/contracts";
import type { Locator, Page } from "@playwright/test";

import { answerSite } from "./content.ts";
import { giveXp } from "./experience.ts";
import { startOwnWeb } from "./own-web.ts";

const running = seasonOf(new Date());
const { endsAt } = boundsOf(running);
const last = seasonBefore(running);

const nameOf = (seasonId: string): string =>
  new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    boundsOf(seasonId).startsAt,
  );
const part = (page: Page, name: string): Locator => page.getByRole("region", { name, exact: true });

test.afterEach(calm);

type Entry = SeasonRanking["entries"][number];

const describeEntry = (place: number, isOwn = false): Entry => ({
  place,
  player: { nickname: `ThreadbareHedgehog${1000 + place}`, avatar: null, frame: null },
  level: 60,
  xp: 9_000_000 - place,
  isOwn,
});

/** Everything that the page asks for, with a season that the test decides about. */
const describeAnswers = (
  state: SeasonRanking["season"]["state"],
  { entries, own }: Pick<SeasonRanking, "entries" | "own">,
) => {
  const id = state === "running" ? running : last;
  return {
    "/v1/site": answerSite(),
    "/v1/games": { games: [], categories: [] },
    "/v1/leaderboards/season": {
      season: { id, state, endsAt: boundsOf(id).endsAt.toISOString() },
      entries,
      own,
    } satisfies SeasonRanking,
    "/v1/leaderboards/games/yarn-chase": {
      gameId: "yarn-chase",
      season: { id: running, endsAt: endsAt.toISOString() },
      entries: [],
      own: null,
    },
  };
};

// [test:leaderboards/fr-010#1]
test("A ranking without entries says what leads to a place", async ({ page }) => {
  await using _ = await startOwnWeb(describeAnswers("running", { entries: [], own: null }));
  await open(page, `${OWN_WEB}/rankings`);
  const season = part(page, nameOf(running));
  await expect(season).toContainText("Nobody has a place yet.");
  await expect(season).toContainText("every game played for beads gives XP");
  await expect(season.getByRole("link", { name: "Look at the games" })).toBeVisible();
  await expect(season.getByRole("table")).toHaveCount(0);

  await open(page, `${OWN_WEB}/rankings?game=yarn-chase`);
  const game = part(page, "Best scores");
  await expect(game).toContainText("Nobody has a score in this season yet.");
  await expect(game).toContainText("plays this game for beads first takes the first place");
  await expect(game.getByRole("link", { name: "Go to the game" })).toBeVisible();
});

// [test:leaderboards/fr-010-unavailable#1]
test("A ranking cannot be read, and only its section says so and offers another try", async ({
  page,
}) => {
  await disturb("/v1/leaderboards/season", "fail");
  const response = await page.goto("/rankings");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["x-robots-tag"]).toBe("noindex");
  const section = part(page, "Running season");
  await expect(section).toContainText("The arcade cannot reach this part at the moment.");
  await expect(page.getByRole("link", { name: "About the running season" })).toBeVisible();

  // The ranking of a game is another one, and works.
  const choices = page.getByRole("navigation", { name: "Which ranking" });
  await choices.getByRole("link", { name: "Yarn Chase" }).click();
  await expect(part(page, "Best scores in Yarn Chase")).toContainText("Only your best score");
  await choices.getByRole("link", { name: "Season" }).click();
  await expect(section).toContainText("The arcade cannot reach this part at the moment.");
  await calm();
  await section.getByRole("button", { name: "Try again" }).click();
  await expect(part(page, nameOf(running))).toContainText("This ranking follows from XP");
});

// [test:leaderboards/fr-015#1]
test("Both rankings explain in one sentence what counts, and until when", async ({ page }) => {
  const bestScore =
    "Only your best score of the season counts here, and neither your stake nor the number of your attempts.";
  for (const [path, name, rule] of [
    [
      "/rankings",
      nameOf(running),
      "This ranking follows from XP, so what you spend and how long you play both matter.",
    ],
    ["/rankings?game=yarn-chase", "Best scores in Yarn Chase", bestScore],
    ["/games/yarn-chase", "Best scores of this season", bestScore],
  ] as const) {
    await open(page, path);
    const section = part(page, name);
    await expect(section.getByText(rule, { exact: true })).toBeVisible();
    await expect(section).toContainText("The season runs until");
    await expect(section.locator("time")).toHaveAttribute("datetime", endsAt.toISOString());
  }
  await part(page, "Best scores of this season")
    .getByRole("link", { name: "See the whole ranking" })
    .click();
  await expect(page).toHaveURL("/rankings?game=yarn-chase");
});

// [test:leaderboards/fr-016#1]
test.describe("A ranking is usable for everybody", () => {
  test("The table is announced as a table, and the own row has a text, with the keyboard alone", async ({
    page,
  }) => {
    // More than others get in these tests, so that the row is among the first places.
    await giveXp(await registerPlayer(page), ["session", 50_000]);
    const table = page.getByRole("table", { name: "The first places" });
    const own = table.getByRole("row").filter({ hasText: "You" });
    await expect(async () => {
      await open(page, "/rankings");
      await expect(own).toHaveCount(1, { timeout: 1000 });
    }).toPass();
    const isWide = (page.viewportSize()?.width ?? 0) >= 640;
    await expect(table.getByRole("columnheader")).toHaveText(
      isWide ? ["Place", "Player", "Level", "XP"] : ["Place", "Player", "XP"],
    );
    await expect(own.getByRole("cell").last()).toHaveText("50,000");
    const nickname = (await own.getByRole("link").textContent()) ?? "";
    await showEverything(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      expect(await findAccessibilityViolations(page, "main"), colorScheme).toEqual([]);
    }

    await expect(async () => {
      await page.keyboard.press("Tab");
      await expect(own.getByRole("link")).toBeFocused({ timeout: 100 });
    }).toPass({ intervals: [0] });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/players/${nickname}`);
  });

  test("The ranking fits into 320 pixels without scrolling sideways", async ({ page }) => {
    await using _ = await startOwnWeb(
      describeAnswers("running", {
        entries: Array.from({ length: 100 }, (_entry, index) => describeEntry(index + 1)),
        own: {
          place: 12_345,
          neighbours: [12_343, 12_344, 12_345, 12_346, 12_347].map((place) =>
            describeEntry(place, place === 12_345),
          ),
        },
      }),
    );
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, `${OWN_WEB}/rankings`);
    const [first, neighbours] = [
      page.getByRole("table", { name: "The first places" }),
      page.getByRole("table", { name: "Your place" }),
    ];
    await expect(first.getByRole("row")).toHaveCount(101);
    await expect(first.getByRole("row").nth(1)).toContainText("Level 60");
    await expect(neighbours.getByRole("row").filter({ hasText: "You" })).toContainText("12,345");
    expect(await readOverflow(page)).toBe(0);
    // The check takes a link for too small while the bar at the bottom covers a part of it.
    await page.setViewportSize({ width: 320, height: 12_000 });
    expect(await findAccessibilityViolations(page, "main")).toEqual([]);
  });
});

test("A past season says whether its places are final, and keeps the place of a former player", async ({
  page,
}) => {
  const entries: Entry[] = [
    describeEntry(1),
    { place: 2, player: null, level: null, xp: null, isOwn: false },
    describeEntry(3),
  ];
  const own = { place: null, neighbours: [] };
  await using web = await startOwnWeb(describeAnswers("provisional", { entries, own }));
  await open(page, `${OWN_WEB}/rankings?season=${last}`);
  const season = part(page, nameOf(last));
  await expect(season).toContainText("The places are provisional and can still change.");
  await expect(season).not.toContainText("The season runs until");
  web.answer(describeAnswers("final", { entries, own }));
  await page.reload();
  await expect(season).toContainText("these places are final");
  await expect(season).toContainText("You had no place in this season.");
  const formerPlayer = season.getByRole("row").nth(2);
  await expect(formerPlayer.getByRole("rowheader")).toHaveText("Former player");
  await expect(formerPlayer.getByRole("link")).toHaveCount(0);

  web.answer(describeAnswers("final", { entries: [], own: null }));
  await page.reload();
  await expect(season).toContainText("Nobody had a place in this season.");
});

// [test:leaderboards/fr-018#1]
test("The season ranking may be listed with one address, and the ranking of a game or a season asked for by name may not", async ({
  page,
}) => {
  const listed = await page.goto("/rankings?utm_source=friend");
  expect(listed?.headers()["x-robots-tag"]).toBeUndefined();
  expect(listed?.headers()["cache-control"]).toBe("private, no-store");
  await expect(page).toHaveTitle("Rankings – Knit Arcade");
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveAttribute("href", `${WEB}/rankings`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    /^The first 100 players of the running season/,
  );

  for (const [query, status] of [
    ["game=yarn-chase", 200],
    [`season=${running}`, 200],
    ["game=never-heard-of-it", 404],
    ["season=2026-13", 404],
  ] as const) {
    const other = await page.goto(`/rankings?${query}`);
    expect(other?.status(), query).toBe(status);
    expect(other?.headers()["x-robots-tag"], query).toBe("noindex");
    await expect(canonical).toHaveCount(0);
  }
});
