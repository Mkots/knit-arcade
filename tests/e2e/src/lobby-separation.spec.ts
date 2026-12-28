import { randomBytes } from "node:crypto";

import { WEB } from "@knit-arcade/browser/addresses";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import { storePreferences } from "@knit-arcade/browser/shell";
import type { Page } from "@playwright/test";

import { describeBanner, publishContent } from "./content.ts";
import { giveXp } from "./experience.ts";
import { createSharedStore } from "./shared-store.ts";

const LOBBY = `${WEB}/`;
const SESSION = "__Host-knit_session";

const forPlayers = {
  kind: "banner" as const,
  document: describeBanner("Only for players", { audience: "players" }),
};
/** Only players at exactly this level see it. */
const forLevel = (level: number) => ({
  kind: "banner" as const,
  document: describeBanner(`Only for level ${level}`, {
    audience: "players",
    levels: { from: level, to: level },
  }),
});
const playersBanner = (page: Page) => page.getByRole("heading", { name: "Only for players" });

/** The page without the instants at which it was made. */
const load = async (headers: Record<string, string>) => {
  const response = await fetch(LOBBY, { headers });
  const text = await response.text();
  return { response, body: text.replaceAll(/\b\d{13}\b/g, "now") };
};

const describePreferences = (theme: string) =>
  `knit_preferences=${encodeURIComponent(JSON.stringify({ v: 1, theme, sound: false }))}`;

// [test:lobby-content/fr-011#1]
test.describe("Guest pages may be stored and contain no preference, and pages of players may not be stored", () => {
  test("for a guest", async ({ page }) => {
    // Both pages may come from different copies of the backend, so they are compared as soon as they are equal.
    await expect(async () => {
      const plain = await load({});
      expect(plain.response.headers.get("cache-control")).toBe("public, max-age=60");
      // By the visitor, and by what the browser can decompress.
      expect(plain.response.headers.get("vary")).toBe("Cookie, Accept-Encoding");
      expect(plain.response.headers.get("x-shared-seconds")).toBeNull();
      expect(plain.response.headers.get("set-cookie")).toBeNull();
      for (const theme of ["dark", "light"]) {
        const other = await load({
          cookie: describePreferences(theme),
          "accept-language": "de",
          "sec-ch-prefers-color-scheme": theme,
        });
        expect(other.body).toBe(plain.body);
      }
    }).toPass({ timeout: 10_000 });

    // The browser applies them, before anything else runs.
    await storePreferences(page, { theme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("for a player", async ({ page }) => {
    await registerPlayer(page);
    for (const path of ["/", "/games", "/settings"]) {
      const response = await page.goto(path);
      expect(response?.headers()["cache-control"], path).toBe("private, no-store");
    }
  });

  test("for what is no page for everybody", async () => {
    for (const path of ["/settings", "/never-heard-of-it", "/api/v1/lobby"]) {
      const { headers } = await fetch(new URL(path, WEB));
      expect(headers.get("cache-control"), path).toBe("private, no-store");
    }
  });
});

// [test:lobby-content/fr-011-expired#1]
test("A request has an expired sign-in session", async () => {
  await using _ = await publishContent(forPlayers);
  // One that ended, and one that never was a session.
  for (const value of [randomBytes(32).toString("base64url"), "anything", ""]) {
    const { response, body } = await load({ cookie: `${SESSION}=${value}` });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body).toContain("Yarn Chase");
    expect(body).not.toContain("Only for players");
    expect(body).not.toContain("cannot show what belongs to you");
  }
});

// [test:lobby-content/fr-011-back#1]
test("A guest loads the lobby, signs in and goes back within 60 seconds", async ({ page }) => {
  await using _ = await publishContent(forPlayers);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Knit Arcade");
  await expect(playersBanner(page)).toHaveCount(0);
  await registerPlayer(page);

  const goBackToLobby = () =>
    expect(async () => {
      if (new URL(page.url()).pathname !== "/") await page.goBack();
      await expect(page).toHaveURL("/", { timeout: 1000 });
    }).toPass();
  await goBackToLobby();
  await expect(playersBanner(page)).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out on this device" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await goBackToLobby();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(playersBanner(page)).toHaveCount(0);
});

// [test:lobby-content/sc-001#1]
test(
  "A guest and two players get only their own lobby from one shared store in 300 requests",
  { tag: "@desktop" },
  async ({ browser }) => {
    test.setTimeout(90_000);
    // One player is at level 1 and the other one at level 3, and each level has a banner of its own.
    await using _ = await publishContent(forPlayers, forLevel(1), forLevel(3));
    const signUp = async (level: 1 | 3) => {
      await using context = await browser.newContext();
      const page = await context.newPage();
      const email = await registerPlayer(page);
      if (level === 3) await giveXp(email, ["session", 450]);
      const nickname = await page.evaluate(async () => {
        const answer: unknown = await (await fetch("/api/v1/account")).json();
        return JSON.stringify(answer);
      });
      const cookies = await context.cookies();
      return {
        level,
        name: /"nickname":"([^"]+)"/.exec(nickname)?.[1] ?? "",
        headers: { cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
      };
    };
    const players = [await signUp(1), await signUp(3)];
    const guest = { level: undefined, name: undefined, headers: {} };
    const askStore = createSharedStore();
    let fromStore = 0;

    for (let request = 0; request < 300; request++) {
      // A fixed order in which everybody comes after everybody else.
      const visitor = [guest, ...players][(request * 7 + Math.floor(request / 3)) % 3] ?? guest;
      const { body, isFromStore } = await askStore(LOBBY, visitor.headers);
      if (isFromStore) fromStore += 1;
      expect(isFromStore && visitor !== guest).toBe(false);
      expect(body.includes("Only for players")).toBe(visitor !== guest);
      for (const { name, level } of players) {
        expect(body.includes(name)).toBe(name === visitor.name);
        expect(body.includes(`Only for level ${level}`)).toBe(level === visitor.level);
      }
    }
    // Otherwise the store would have proved nothing.
    expect(fromStore).toBeGreaterThan(50);
  },
);
