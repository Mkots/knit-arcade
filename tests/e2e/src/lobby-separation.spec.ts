import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { WEB } from "./addresses.ts";
import { describeBanner, publishContent } from "./content.ts";
import { expect, registerPlayer, test } from "./player.ts";
import { createSharedStore } from "./shared-store.ts";
import { storePreferences } from "./shell.ts";

const LOBBY = `${WEB}/`;
const SESSION = "__Host-knit_session";

const forPlayers = {
  kind: "banner" as const,
  document: describeBanner("Only for players", { audience: "players" }),
};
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
      expect(plain.response.headers.get("vary")).toBe("Cookie");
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

test("A guest and two players get only their own lobby from one shared store in 300 requests", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  await using _ = await publishContent(forPlayers);
  const signUp = async () => {
    await using context = await browser.newContext();
    const page = await context.newPage();
    await registerPlayer(page);
    const nickname = await page.evaluate(async () => {
      const answer: unknown = await (await fetch("/api/v1/account")).json();
      return JSON.stringify(answer);
    });
    const cookies = await context.cookies();
    return {
      name: /"nickname":"([^"]+)"/.exec(nickname)?.[1] ?? "",
      headers: { cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; ") },
    };
  };
  const players = [await signUp(), await signUp()];
  const guest = { name: undefined, headers: {} };
  const askStore = createSharedStore();
  let fromStore = 0;

  for (let request = 0; request < 300; request++) {
    // A fixed order in which everybody comes after everybody else.
    const visitor = [guest, ...players][(request * 7 + Math.floor(request / 3)) % 3] ?? guest;
    const { body, isFromStore } = await askStore(LOBBY, visitor.headers);
    if (isFromStore) fromStore += 1;
    expect(isFromStore && visitor !== guest).toBe(false);
    expect(body.includes("Only for players")).toBe(visitor !== guest);
    for (const { name } of players) expect(body.includes(name)).toBe(name === visitor.name);
  }
  // Otherwise the store would have proved nothing.
  expect(fromStore).toBeGreaterThan(50);
});
