import { randomUUID } from "node:crypto";

import { SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { registerGame } from "@knit-arcade/browser/registry";
import { expect, type Frame, type Page, test } from "@playwright/test";
import { z } from "zod";

const platformStatus = (page: Page) => page.getByRole("main").getByRole("status");
const sandbox = (page: Page) => page.frameLocator('iframe[title="Game Sandbox"]');

async function openSandbox(page: Page): Promise<void> {
  await page.goto("/play/sandbox");
  await expect(platformStatus(page)).toHaveText("Connected");
}

function findSandboxFrame(page: Page): Frame {
  const frame = page.frames().find((candidate) => candidate.url().startsWith(SANDBOX));
  if (frame === undefined) throw new Error("There is no frame of the sandbox");
  return frame;
}

/** Sends a message as the game, and resolves with the next message of the platform. */
async function exchange(game: Frame, message: unknown): Promise<unknown> {
  return game.evaluate(
    async ([content, platform]) => {
      const answer = Promise.withResolvers<unknown>();
      window.addEventListener("message", ({ data }) => answer.resolve(data), { once: true });
      window.parent.postMessage(content, platform);
      return answer.promise;
    },
    [message, WEB] as const,
  );
}

/** Counts the listeners that a game connection could leave behind. */
const LISTENER_COUNTER = `
  const listeners = new Set();
  const { addEventListener, removeEventListener } = window;
  window.addEventListener = (type, listener, ...rest) => {
    if (type === "message") listeners.add(listener);
    addEventListener.call(window, type, listener, ...rest);
  };
  window.removeEventListener = (type, listener, ...rest) => {
    if (type === "message") listeners.delete(listener);
    removeEventListener.call(window, type, listener, ...rest);
  };
  window.countMessageListeners = () => listeners.size;
`;

/** Asks as the game for the session that the platform gives it. */
async function readSession(page: Page): Promise<unknown> {
  return exchange(findSandboxFrame(page), {
    protocol: "knit-arcade",
    version: 1,
    kind: "request",
    id: "again",
    method: "handshake",
    payload: { supportedVersions: [1], requestedCapabilities: ["diagnostics"] },
  });
}

// [test:engineering-foundation/fr-010-browser#1]
test.describe("A game from another origin", () => {
  test("connects", async ({ page }) => {
    await openSandbox(page);
    expect(new URL(findSandboxFrame(page).url()).origin).toBe(SANDBOX);
    await expect(sandbox(page).getByRole("status")).toHaveText("Connected with version 1");

    await sandbox(page).getByRole("button", { name: "Ping the platform" }).click();
    await expect(sandbox(page).getByRole("status")).toHaveText("The platform answered");
  });

  test("keeps its session when it reloads", async ({ page }) => {
    await openSandbox(page);
    const before = await readSession(page);
    expect(before).toMatchObject({ ok: true, result: { sessionId: expect.any(String) } });

    const reconnected = page.waitForEvent("console", (entry) =>
      entry.text().startsWith("Connected"),
    );
    await sandbox(page)
      .locator("html")
      .evaluate(() => window.location.reload());
    await reconnected;
    const { result } = z.object({ result: z.unknown() }).parse(before);
    expect(await readSession(page)).toMatchObject({ ok: true, result });
  });
});

// [test:engineering-foundation/fr-011-browser#1]
test("A game in an unsupported version is ended with a reason", async ({ page }) => {
  const told = page.waitForEvent("console", (entry) => entry.text().startsWith("Not connected"));
  await page.goto("/play/futuristic");
  await expect(platformStatus(page)).toHaveText("The game does not fit this version of the arcade");
  expect((await told).text()).toBe("Not connected: unsupported_version");
  await expect(page.locator("iframe")).toHaveCount(0);
});

// [test:engineering-foundation/fr-020-browser#2]
test("The address of a game only tells it the origin of the platform", async ({ page }) => {
  await openSandbox(page);
  const address = new URL(findSandboxFrame(page).url());
  expect(`${address.origin}${address.pathname}`).toBe(`${SANDBOX}/`);
  expect([...address.searchParams]).toEqual([["knit-host", WEB]]);
  expect(address.hash).toBe("");
});

// [test:engineering-foundation/fr-012-browser#1]
test("An invalid message is refused, and the connection stays usable", async ({ page }) => {
  await openSandbox(page);
  const invalid = { protocol: "knit-arcade", kind: "request", id: "broken", version: "one" };
  expect(await exchange(findSandboxFrame(page), invalid)).toMatchObject({
    kind: "response",
    correlationId: "broken",
    ok: false,
    error: { code: "invalid_message" },
  });

  await sandbox(page).getByRole("button", { name: "Ping the platform" }).click();
  await expect(sandbox(page).getByRole("status")).toHaveText("The platform answered");
  await expect(platformStatus(page)).toHaveText("Connected");
});

// [test:engineering-foundation/fr-016-handshake#1]
test("The platform gives up on a silent game", async ({ page }) => {
  await page.clock.install();
  await page.route(`${SANDBOX}/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Silent</title>" }),
  );
  await page.goto("/play/sandbox");
  await expect(page.locator("iframe")).toBeAttached();
  await expect(platformStatus(page)).toHaveText("Connecting…");

  await page.clock.fastForward("00:11");
  await expect(platformStatus(page)).toHaveText("The game did not answer in time");
  await expect(page.locator("iframe")).toHaveCount(0);
});

// [test:engineering-foundation/fr-018-browser#1]
test.describe("The end of a game", () => {
  test("tells the game, and removes everything of it", async ({ page }) => {
    await page.addInitScript({ content: LISTENER_COUNTER });
    const countListeners = () => page.evaluate("window.countMessageListeners()");

    await openSandbox(page);
    expect(await countListeners()).toBe(1);

    const farewell = page.waitForEvent("console", (entry) => entry.text().startsWith("Session"));
    await page.getByRole("button", { name: "Close the game" }).click();
    expect((await farewell).text()).toBe("Session ended: closed");
    await expect(platformStatus(page)).toHaveText("The game is closed");
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(await countListeners()).toBe(0);
  });

  test("also reaches the game when the visitor follows a link", async ({ page }) => {
    await openSandbox(page);
    const farewell = page.waitForEvent("console", (entry) => entry.text().startsWith("Session"));
    await page.getByRole("link", { name: "Knit Arcade" }).click();
    expect((await farewell).text()).toBe("Session ended: closed");
    await expect(page).toHaveURL("/");
    await expect(page.locator("iframe")).toHaveCount(0);
  });
});

// [test:engineering-foundation/fr-019#1]
test("A game can be registered while the platform runs", async ({ page }) => {
  const id = `late-${randomUUID()}`;
  expect((await page.goto(`/play/${id}`))?.status()).toBe(404);

  await registerGame(id);
  await page.goto(`/play/${id}`);
  await expect(platformStatus(page)).toHaveText("Connected");
});

// [test:engineering-foundation/fr-019-refused#1]
test.describe("The platform refuses a game", () => {
  test("whose manifest is invalid", async ({ page }) => {
    await page.goto("/play/incomplete");
    await expect(page.getByRole("heading")).toHaveText("This game cannot be opened");
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("whose origin is not trusted", async ({ page }) => {
    await page.goto("/play/stranger");
    await expect(platformStatus(page)).toHaveText(
      "This game comes from a place that the arcade does not trust",
    );
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("whose origin is that of the platform", async ({ page }) => {
    await page.goto("/play/insider");
    await expect(platformStatus(page)).toHaveText(
      "This game must not share the address of the arcade",
    );
    await expect(page.locator("iframe")).toHaveCount(0);
  });
});

// [test:engineering-foundation/sc-001#1]
test("A game is connected within 5 seconds", async ({ page }) => {
  const startedAt = performance.now();
  await openSandbox(page);
  expect(performance.now() - startedAt).toBeLessThan(5000);
});
