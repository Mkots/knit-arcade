import { randomUUID } from "node:crypto";

import { findAccessibilityViolations } from "@knit-arcade/browser/accessibility";
import { OWN_WEB } from "@knit-arcade/browser/addresses";
import { createGame, publish, showPictures } from "@knit-arcade/browser/games";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { comeBack, readOverflow, showEverything } from "@knit-arcade/browser/shell";
import type { Wallet } from "@knit-arcade/contracts";
import type { Page } from "@playwright/test";

import {
  answerLobby,
  answerSite,
  describeBanner,
  describeTile,
  publishContent,
} from "./content.ts";
import { giveXp } from "./experience.ts";
import { broken, startOwnWeb } from "./own-web.ts";
import { describeQuests } from "./quests.ts";
import { describeCalendar } from "./rewards.ts";

const LOBBY = `${OWN_WEB}/`;
/** The session of nobody. The stand-in answers for whom the test wants. */
const SESSION = { name: "__Host-knit_session", value: "s".repeat(43) };

const announcements = (page: Page) => page.getByRole("region", { name: "Announcements" });
const bannerTitles = (page: Page) => announcements(page).getByRole("heading", { level: 2 });
const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const position = (page: Page) => announcements(page).locator("[aria-live]");
const builtIn = (page: Page) =>
  announcements(page).getByRole("heading", { name: "Welcome to the arcade" });

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const tournament = (name: string, startsIn: number, endsIn: number) => ({
  id: randomUUID(),
  name,
  games: [{ id: "yarn-chase", title: "Yarn Chase", offered: true }],
  startsAt: at(startsIn),
  endsAt: at(endsIn),
  entryBeads: 100,
});
const answerTournaments = {
  "/v1/tournaments": (question: URLSearchParams) => ({
    tournaments:
      question.get("state") === "running"
        ? [tournament("Weekly", -60, 600), tournament("Daily", -60, 60)]
        : [tournament("Tomorrow", 1440, 2880)],
  }),
};

const NO_TOURNAMENTS = { tournaments: [], nextCursor: null };

// [test:lobby-content/fr-009#1]
test("Running tournaments come before scheduled ones, at most four", async ({ page }) => {
  const running = [tournament("Weekly", -60, 600), tournament("Daily", -60, 60)];
  const scheduled = [
    tournament("In two days", 2880, 4320),
    tournament("Tomorrow", 1440, 2880),
    tournament("In three days", 4320, 5760),
  ];
  await using _ = await startOwnWeb({
    ...answerLobby([]),
    "/v1/tournaments": (question: URLSearchParams) => ({
      tournaments: question.get("state") === "running" ? running : scheduled,
      nextCursor: null,
    }),
  });
  await page.goto(LOBBY);
  const tournaments = section(page, "Tournaments");
  await expect(tournaments.getByRole("link")).toHaveText([
    "Daily",
    "Weekly",
    "Tomorrow",
    "In two days",
  ]);
  const first = tournaments.getByRole("listitem").first();
  await expect(first).toContainText("Yarn Chase");
  await expect(first).toContainText("Entry: 100 beads");
  await expect(first).toContainText("Ends");
  await expect(tournaments.getByRole("listitem").last()).toContainText("Starts");
  await expect(first.getByRole("link")).toHaveAttribute("href", `/tournaments/${running[1]?.id}`);
});

// [test:lobby-content/fr-009-closing#1]
test("A tournament ended a minute ago and is still being closed", async ({ page }) => {
  // The platform names only running and scheduled ones. A kept answer may still have one that has ended since.
  const questions: (string | null)[] = [];
  await using _ = await startOwnWeb({
    ...answerLobby([]),
    "/v1/tournaments": (question: URLSearchParams) => {
      questions.push(question.get("state"));
      const isRunning = question.get("state") === "running";
      return {
        tournaments: isRunning ? [tournament("Over", -60, -1), tournament("Daily", -60, 60)] : [],
        nextCursor: null,
      };
    },
  });
  await page.goto(LOBBY);
  await expect(section(page, "Tournaments").getByRole("link")).toHaveText(["Daily"]);
  expect(new Set(questions)).toEqual(new Set(["running", "scheduled"]));
});

/** What a player gets in place of a guest. */
const answerPlayer = {
  "/v1/quests": describeQuests(),
  "/v1/calendar": describeCalendar(),
  "/v1/wallet": {
    beads: 4,
    stitches: 400,
    refill: { state: "available", belowBeads: 10, fillsUpTo: 500, nextAt: null },
  } satisfies Wallet,
};

// [test:lobby-content/fr-001#1]
test("A guest sees banners, tournaments, games and promo tiles in this order, without scripts", async ({
  browser,
}) => {
  const answers = { ...answerLobby(["First", "Second", "Third"], ["Hats"]), ...answerTournaments };
  await using web = await startOwnWeb(answers);
  await using context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(LOBBY);

  await expect(page.locator("main").getByRole("heading")).toHaveText([
    "Knit Arcade",
    "First",
    "Second",
    "Third",
    "Tournaments",
    "Daily",
    "Weekly",
    "Tomorrow",
    "All games",
    "Yarn Chase",
    "More from the arcade",
    "Hats",
  ]);
  const first = announcements(page).getByRole("link", { name: "Look at it" }).first();
  await expect(first).toBeInViewport();
  await expect(first).toHaveAttribute("href", "/games");
  // Nothing that would need a script.
  await expect(announcements(page).getByRole("button")).toHaveCount(0);
  await section(page, "All games").getByRole("link", { name: "Yarn Chase" }).click();
  await expect(page).toHaveURL(`${OWN_WEB}/games/yarn-chase`);

  // A player sees the same, and the day after it.
  const lobby = answerLobby(["First"], ["Hats"]);
  web.answer({
    ...lobby,
    ...answerTournaments,
    ...answerPlayer,
    "/v1/lobby": { ...lobby["/v1/lobby"], viewer: "player" },
  });
  await page.setExtraHTTPHeaders({ cookie: `${SESSION.name}=${SESSION.value}` });
  await page.goto(LOBBY);
  await expect(page.locator("main").getByRole("heading", { level: 2 })).toHaveText([
    "First",
    "Tournaments",
    "All games",
    "More from the arcade",
    "Daily quests",
    "Reward of today",
    "Free refill",
  ]);
  web.answer(undefined);
});

// [test:lobby-content/fr-004#1]
test("Without any published banner, the built-in one leads to the games", async ({ page }) => {
  await using _ = await startOwnWeb(answerLobby([]));
  await page.goto(LOBBY);
  await expect(bannerTitles(page)).toHaveText(["Welcome to the arcade"]);
  await expect(announcements(page).getByRole("button")).toHaveCount(0);
  expect(await findAccessibilityViolations(page)).toEqual([]);
  await announcements(page).getByRole("link", { name: "See the games" }).click();
  await expect(page).toHaveURL(`${OWN_WEB}/games`);
});

// [test:lobby-content/fr-007#1]
test.describe("A visitor moves through the banners with the keyboard and hears the position", () => {
  test("with buttons, links and by scrolling", async ({ page }) => {
    await using _ = await startOwnWeb(answerLobby(["First", "Second", "Third"]));
    await page.goto(LOBBY);
    const region = announcements(page);
    const link = (index: number) => region.getByRole("link", { name: "Look at it" }).nth(index);
    const next = region.getByRole("button", { name: "Next announcement" });
    const previous = region.getByRole("button", { name: "Previous announcement" });
    await expect(position(page)).toHaveText("1 of 3");
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await expect(region.getByRole("listitem").nth(1)).toContainText("2 of 3");
    expect(await findAccessibilityViolations(page)).toEqual([]);

    await next.focus();
    await page.keyboard.press("Enter");
    await expect(position(page)).toHaveText("2 of 3");
    await expect(link(1)).toBeInViewport({ ratio: 1 });
    await expect(link(0)).not.toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(position(page)).toHaveText("3 of 3");
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await region.getByRole("button", { name: "Announcement 1" }).press("Enter");
    await expect(position(page)).toHaveText("1 of 3");
    await expect(region.getByRole("button", { name: "Announcement 1" })).toHaveAttribute(
      "aria-current",
      "true",
    );

    // The focus takes the banner with it.
    await link(0).focus();
    await page.keyboard.press("Tab");
    await expect(link(1)).toBeFocused();
    await expect(link(1)).toBeInViewport({ ratio: 1 });
    await expect(position(page)).toHaveText("2 of 3");

    // As a finger or a wheel does it.
    await region.getByRole("list").evaluate((list) => list.scrollBy({ left: list.clientWidth }));
    await expect(position(page)).toHaveText("3 of 3");
    await previous.click();
    await expect(position(page)).toHaveText("2 of 3");
  });

  test("and nothing moves by itself", async ({ page }) => {
    await using _ = await startOwnWeb(answerLobby(["First", "Second"]));
    await page.clock.install();
    await page.goto(LOBBY);
    await expect(position(page)).toHaveText("1 of 2");
    await page.clock.runFor("10:00");
    await expect(position(page)).toHaveText("1 of 2");
  });

  test("and a single banner has no controls", async ({ page }) => {
    await using _ = await startOwnWeb(answerLobby(["Alone"]));
    await page.goto(LOBBY);
    await expect(bannerTitles(page)).toHaveText(["Alone"]);
    await expect(page.getByRole("main").getByRole("status")).not.toBeEmpty();
    await expect(announcements(page).getByRole("button")).toHaveCount(0);
    await expect(announcements(page)).not.toContainText("1 of 1");
  });
});

// [test:lobby-content/fr-005-picture#1]
test("The picture of a banner answers with 404", async ({ page, isMobile }) => {
  await using _ = await startOwnWeb(answerLobby(["Meteor weekend"]));
  const asked: string[] = [];
  const link = announcements(page).getByRole("link", { name: "Look at it" });
  const readPlaces = async () => [await bannerTitles(page).boundingBox(), await link.boundingBox()];

  await showPictures(page);
  page.on("request", (request) => {
    const name = /\/(phone|desktop)\.webp$/.exec(request.url())?.[1];
    if (name !== undefined) asked.push(name);
  });
  await page.goto(LOBBY);
  await expect
    .poll(() =>
      announcements(page)
        .locator("picture img")
        .evaluate((image) => image.clientWidth),
    )
    .toBeGreaterThan(0);
  const withPicture = await readPlaces();
  // Only the one for the layout in use.
  expect(new Set(asked)).toEqual(new Set([isMobile ? "phone" : "desktop"]));

  await page.route("**/media/public/cms/*", (route) => route.fulfill({ status: 404 }));
  await page.goto("about:blank");
  await page.goto(LOBBY);
  await expect(bannerTitles(page)).toBeVisible();
  await expect(announcements(page).getByText("The text of Meteor weekend.")).toBeVisible();
  await expect(link).toBeVisible();
  expect(await readPlaces()).toEqual(withPicture);
});

/** The names of the pictures that the lobby loads after scrolling through it. */
async function readLoaded(page: Page) {
  const loaded = new Set<string>();
  await showPictures(page);
  page.on("request", (request) => {
    const name = /\/public\/cms\/([\w-]+)\.webp$/.exec(request.url())?.[1];
    if (name !== undefined) loaded.add(name);
  });
  await page.goto(LOBBY);
  for (const name of ["Yarn Chase", "Rewards today"])
    // oxlint-disable-next-line no-await-in-loop -- one place of the page after the other
    await page.getByRole("link", { name }).first().scrollIntoViewIfNeeded();
  await expect.poll(() => loaded.has("tile")).toBe(true);
  return loaded;
}

// [test:content-management/fr-023#1]
test("A phone loads the smaller version of a cover, and a desktop the cover itself", async ({
  page,
  isMobile,
}) => {
  await using _ = await startOwnWeb(answerLobby(["Meteor weekend"], ["Rewards today"]));
  const loaded = await readLoaded(page);
  expect(loaded.has("landscape-640x360")).toBe(isMobile);
  expect(loaded.has("landscape")).toBe(!isMobile);
});

// [test:content-management/fr-023-without#1]
test("A picture without a smaller version is loaded itself", async ({ page }) => {
  await using _ = await startOwnWeb(answerLobby(["Meteor weekend"], ["Rewards today"]));
  await readLoaded(page);
  const tile = page.getByRole("listitem").filter({ hasText: "Rewards today" }).locator("img");
  await expect
    .poll(() => tile.evaluate((image: HTMLImageElement) => image.currentSrc))
    .toMatch(/\/tile\.webp$/);
});

/** How far the picture and the text are from their places in the banner, while it passes through the window. */
async function readWays(page: Page) {
  await page.goto(LOBBY);
  return announcements(page).evaluate(async (region) => {
    const find = (selector: string) => {
      const element = region.querySelector(selector);
      if (element === null) throw new Error(`No ${selector}`);
      return element;
    };
    const [layer, title, link] = [find(".parallax"), find("h2"), find("a")];
    const frame = layer.parentElement?.parentElement;
    if (!frame) throw new Error("No frame");
    const ways = [];
    const end = document.documentElement.scrollHeight - innerHeight;
    for (const part of [0, 0.25, 0.5, 0.75, 1]) {
      scrollTo(0, part * end);
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      const { top, bottom } = frame.getBoundingClientRect();
      const box = layer.getBoundingClientRect();
      ways.push({
        picture: new DOMMatrix(getComputedStyle(layer).transform).f,
        title: Math.round(title.getBoundingClientRect().top - top),
        link: Math.round(link.getBoundingClientRect().top - top),
        isCovered: box.top <= top + 0.5 && box.bottom >= bottom - 0.5,
      });
    }
    return ways;
  });
}

// [test:lobby-content/fr-005-motion#1]
test.describe("A visitor scrolls past a banner, once without and once with reduced motion", () => {
  const tiles = ["One", "Two", "Three", "Four"];

  test("without it", async ({ page }) => {
    await using _ = await startOwnWeb(answerLobby(["First", "Second"], tiles));
    const ways = await readWays(page);
    const pictures = ways.map(({ picture }) => picture);
    for (const way of pictures) expect(Math.abs(way)).toBeLessThanOrEqual(12);
    expect(Math.max(...pictures) - Math.min(...pictures)).toBeGreaterThan(2);
    expect(new Set(ways.map(({ title, link }) => `${title} ${link}`)).size).toBe(1);
    // No gap appears in the frame.
    expect(ways.every(({ isCovered }) => isCovered)).toBe(true);
  });

  test("with it", async ({ page }) => {
    await using _ = await startOwnWeb(answerLobby(["First", "Second"], tiles));
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(new Set((await readWays(page)).map(({ picture }) => picture))).toEqual(new Set([0]));
  });
});

// [test:lobby-content/sc-003#1]
test("Everything in the lobby is reachable at 320 pixels with the keyboard only", async ({
  page,
}) => {
  const lobby = answerLobby(["First", "Second"], ["Hats"]);
  const answers = {
    ...lobby,
    // Players see everything that guests see, and their day.
    "/v1/lobby": { ...lobby["/v1/lobby"], viewer: "player" },
    ...answerPlayer,
    ...answerTournaments,
    "/v1/site": answerSite(["privacy", "Privacy"], ["help", "Help"], ["other", "Not here"]),
  };
  await using _ = await startOwnWeb(answers);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.setExtraHTTPHeaders({ cookie: `${SESSION.name}=${SESSION.value}` });
  await page.goto(LOBBY);
  await expect(position(page)).toBeVisible();
  expect(await readOverflow(page)).toBe(0);

  const reached: string[] = [];
  await page.locator("main").focus();
  await expect(async () => {
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toBeInViewport();
    reached.push((await focused.getAttribute("aria-label")) ?? (await focused.innerText()));
    expect(reached).toContain("Privacy");
  }).toPass({ intervals: [0] });
  expect(reached).toEqual([
    "Look at it",
    "Look at it",
    "Previous announcement",
    "Announcement 1",
    "Announcement 2",
    "Next announcement",
    "Daily",
    "Weekly",
    "Tomorrow",
    "Yarn Chase",
    "Hats",
    "All about your quests",
    "Claim it in the calendar",
    "Take the refill",
    "Help",
    "Privacy",
  ]);
});

const today = (page: Page) => section(page, "Your day");

// [test:lobby-content/fr-010#1]
test.describe("A player sees quests, calendar and refill of today, and a guest sees no daily block", () => {
  test("at the real platform, and nothing is claimed", async ({ page }) => {
    await page.goto("/");
    await expect(section(page, "All games")).toBeVisible();
    await expect(today(page)).toHaveCount(0);

    await registerPlayer(page);
    await page.goto("/");
    const parts = today(page).getByRole("region");
    await expect(parts).toHaveCount(3);
    await expect(section(page, "Daily quests").getByRole("listitem")).toHaveCount(3);
    await expect(section(page, "Daily quests")).toContainText("0 of 1,000");
    await expect(section(page, "Reward of today")).toContainText("has a reward for you");
    await expect(section(page, "Free refill")).toContainText(
      "A free refill is possible once a day",
    );
    await today(page).getByRole("link", { name: "Claim it in the calendar" }).click();
    await expect(page).toHaveURL("/rewards");
    // Only now the player claims it.
    await page.getByRole("button", { name: /^Claim / }).click();
    await expect(page.getByText("Claimed", { exact: true })).toBeVisible();
    await page.goto("/");
    await expect(section(page, "Reward of today")).toContainText("You have the reward of today.");
  });

  test("and each part fails and recovers alone", async ({ page }) => {
    const { name, value } = SESSION;
    const lobby = answerLobby(["First"]);
    const answers = {
      ...lobby,
      ...answerPlayer,
      "/v1/lobby": { ...lobby["/v1/lobby"], viewer: "player" },
    };
    await using web = await startOwnWeb({ ...answers, "/v1/quests": broken });
    await page.setExtraHTTPHeaders({ cookie: `${name}=${value}` });
    await page.goto(LOBBY);
    await expect(section(page, "Free refill").getByRole("link")).toHaveText("Take the refill");
    await expect(section(page, "Reward of today").getByRole("link")).toHaveText(
      "Claim it in the calendar",
    );
    const quests = section(page, "Daily quests");
    await expect(quests).toContainText("The arcade cannot reach this part at the moment.");
    web.answer(answers);
    await quests.getByRole("button", { name: "Try again" }).click();
    await expect(quests.getByRole("listitem")).toHaveCount(3);
    await expect(quests).toContainText("720 of 1,550");
    await showEverything(page);
    expect(await findAccessibilityViolations(page)).toEqual([]);
  });
});

// [test:lobby-content/fr-009-empty#1]
test("No tournament is running or scheduled", async ({ page }) => {
  const answers = { ...answerLobby([]), "/v1/tournaments": NO_TOURNAMENTS };
  await using _ = await startOwnWeb(answers);
  await page.goto(LOBBY);
  const tournaments = section(page, "Tournaments");
  await expect(tournaments).toContainText("No tournament is running or planned");
  await tournaments.getByRole("link", { name: "All tournaments" }).click();
  await expect(page).toHaveURL(`${OWN_WEB}/tournaments`);
});

// [test:lobby-content/fr-013#1]
test("One failed section offers to try again and recovers alone", async ({ page }) => {
  const answers = answerLobby(["First"], ["Hats"]);
  await using web = await startOwnWeb({ ...answers, "/v1/games": broken });
  const response = await page.goto(LOBBY);
  expect(response?.status()).toBe(200);
  const games = section(page, "All games");
  await expect(games).toContainText("The arcade cannot reach this part at the moment.");
  await expect(bannerTitles(page)).toHaveText(["First"]);
  await expect(section(page, "More from the arcade")).toContainText("Hats");

  // Meanwhile there is another banner, which this page has not asked for.
  web.answer({ ...answerLobby(["Newer"]), "/v1/games": answers["/v1/games"] });
  await games.getByRole("button", { name: "Try again" }).click();
  await expect(games.getByRole("link", { name: "Yarn Chase" })).toBeVisible();
  await expect(bannerTitles(page)).toHaveText(["First"]);
  await expect(page.locator("main").getByRole("heading")).toHaveText([
    "Knit Arcade",
    "First",
    "All games",
    "Yarn Chase",
    "More from the arcade",
    "Hats",
  ]);
});

const answerLate = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 5000, { tournaments: [] });
  });

// [test:lobby-content/fr-013-slow#1]
test("The tournaments answer after 5 seconds", async ({ page }) => {
  const answers = { ...answerLobby(["First"], ["Hats"]), "/v1/tournaments": answerLate };
  await using web = await startOwnWeb(answers);
  const start = performance.now();
  const response = await page.request.get(LOBBY);
  expect(performance.now() - start).toBeLessThan(4000);
  expect(response.status()).toBe(200);
  // The return of the tournaments has to be visible at once.
  expect(response.headers()["cache-control"]).toBe("private, no-store");

  await page.goto(LOBBY);
  await expect(bannerTitles(page)).toHaveText(["First"]);
  await expect(section(page, "All games")).toContainText("Yarn Chase");
  await expect(section(page, "More from the arcade")).toContainText("Hats");
  const tournaments = section(page, "Tournaments");
  await expect(tournaments).toContainText("The arcade cannot reach this part at the moment.");
  web.answer({ ...answers, ...answerTournaments });
  await tournaments.getByRole("button", { name: "Try again" }).click();
  await expect(tournaments.getByRole("link")).toHaveText(["Daily", "Weekly", "Tomorrow"]);
});

// [test:lobby-content/fr-014#1]
test(
  "The backend is down: a guest sees the last content with a remark, and a player the built-in banner with a message",
  { tag: "@desktop" },
  async ({ page }) => {
    test.setTimeout(90_000);
    const remark = page.getByText("what you see here may be out of date");
    // Without the tournaments, the page would never be complete.
    const answers = { ...answerLobby(["For guests"], ["Hats"]), "/v1/tournaments": NO_TOURNAMENTS };
    await using web = await startOwnWeb(answers);
    // Not with the page, whose browser would keep what it got for a minute.
    await fetch(LOBBY);
    web.answer(undefined);
    await expect(async () => {
      const response = await fetch(LOBBY);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }).toPass({ timeout: 40_000 });

    await page.goto(LOBBY);
    await expect(bannerTitles(page)).toHaveText(["For guests"]);
    await expect(section(page, "More from the arcade")).toContainText("Hats");
    await expect(remark).toBeVisible();

    const { name, value } = SESSION;
    const setSession = (cookie: string) => page.setExtraHTTPHeaders({ cookie });
    await setSession(`${name}=${value}`);
    await page.goto(LOBBY);
    await expect(builtIn(page)).toBeVisible();
    await expect(page.locator("main")).not.toContainText("For guests");
    await expect(announcements(page)).toContainText("cannot show what belongs to you right now");
    // The games follow their own rules.
    await expect(section(page, "All games")).toContainText("Yarn Chase");

    web.answer(answerLobby(["Back again"]));
    await announcements(page).getByRole("button", { name: "Try again" }).click();
    await expect(bannerTitles(page)).toHaveText(["Back again"]);
  },
);

test("The backend is down and nothing was kept", async ({ page }) => {
  await using _ = await startOwnWeb(undefined);
  const response = await page.goto(LOBBY);
  expect(response?.status()).toBe(503);
  expect(response?.headers()["retry-after"]).toBe("30");
  await expect(builtIn(page)).toBeVisible();
  await expect(announcements(page)).toContainText("cannot show its announcements right now");
  expect((await page.request.get(`${OWN_WEB}/live`)).status()).toBe(200);
});

// [test:lobby-content/fr-002-level#1]
test("A player reaches level 10 while the lobby is open, with a banner for levels 10 to 20", async ({
  page,
}) => {
  const levels = { from: 10, to: 20 };
  await using _ = await publishContent({
    kind: "banner",
    document: describeBanner("For level ten", { audience: "players", levels, priority: 100 }),
  });
  const banner = announcements(page).getByRole("heading", { name: "For level ten" });
  const email = await registerPlayer(page);
  await giveXp(email, ["session", 3599]);
  await page.goto("/");
  await expect(announcements(page)).toBeVisible();
  await expect(banner).toHaveCount(0);

  await giveXp(email, ["session", 1]);
  // Coming back to the page asks for what may be outdated.
  await comeBack(page);
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(banner).toBeVisible();
});

// [test:lobby-content/fr-004-target#1]
test("The only banner leads to a game that was hidden an hour ago", async ({ page }) => {
  // Of its own for each run, since the identifier of a game is never given to another one.
  const id = `lost-button-${randomUUID().slice(0, 8)}`;
  const change = createGame(id, "Lost Button");
  await publish(change());
  const target = { kind: "game", id };
  await using _ = await publishContent({
    kind: "banner",
    document: describeBanner("Find the button", { target }),
  });
  await registerPlayer(page);
  await page.goto("/");
  await expect(bannerTitles(page)).toHaveText(["Find the button"]);
  await expect(announcements(page).getByRole("link")).toHaveAttribute("href", `/games/${id}`);

  await publish(change({ state: "hidden" }));
  await page.goto("/");
  await expect(bannerTitles(page)).toHaveText(["Welcome to the arcade"]);
});

// [test:lobby-content/fr-008#1]
test("Four of five promo tiles are shown, and without any the section is left out", async ({
  page,
}) => {
  await registerPlayer(page);
  const tiles = section(page, "More from the arcade");
  {
    const entries = [1, 2, 3, 4, 5].map((number) => ({
      kind: "promotion" as const,
      document: describeTile(`Tile ${number}`, {
        priority: number,
        target: { kind: "place", id: "rewards" },
      }),
    }));
    await using _ = await publishContent(...entries);
    await showPictures(page);
    await page.goto("/");
    await expect(tiles.getByRole("heading", { level: 3 })).toHaveText([
      "Tile 5",
      "Tile 4",
      "Tile 3",
      "Tile 2",
    ]);
    await tiles.getByRole("link", { name: "Tile 5" }).click();
    await expect(page).toHaveURL("/rewards");
  }
  await page.goto("/");
  await expect(section(page, "All games")).toBeVisible();
  await expect(tiles).toHaveCount(0);
});

// [test:lobby-content/sc-002#1]
test(
  "A new banner reaches players at the next load and guests within 90 seconds without a restart",
  { tag: "@desktop" },
  async ({ page, playwright }) => {
    test.setTimeout(120_000);
    const guest = await playwright.request.newContext();
    const loadAsGuest = async () =>
      (await guest.get(new URL("/", test.info().project.use.baseURL).href)).text();
    await loadAsGuest();
    await registerPlayer(page);
    await using _ = await publishContent({
      kind: "banner",
      document: describeBanner("Fresh from the needles"),
    });
    await page.goto("/");
    await expect(bannerTitles(page)).toHaveText(["Fresh from the needles"]);
    // A browser may keep the page for 60 seconds, so the server has 30, and some more for the request.
    await expect(async () => {
      expect(await loadAsGuest()).toContain("Fresh from the needles");
    }).toPass({ timeout: 35_000 });
    await guest.dispose();
  },
);
