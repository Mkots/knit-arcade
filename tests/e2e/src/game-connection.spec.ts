import { randomUUID } from "node:crypto";

import { expect, type Frame, type Page, test } from "@playwright/test";

import { SANDBOX, WEB } from "./addresses.ts";
import { registerGame } from "./registry.ts";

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

// [test:engineering-foundation/fr-010-browser#1]
test("A game from another origin connects", async ({ page }) => {
  await openSandbox(page);
  expect(new URL(findSandboxFrame(page).url()).origin).toBe(SANDBOX);
  await expect(sandbox(page).getByRole("status")).toHaveText("Connected with version 1");

  await sandbox(page).getByRole("button", { name: "Ping the platform" }).click();
  await expect(sandbox(page).getByRole("status")).toHaveText("The platform answered");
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
test("Closing a game tells the game, and removes everything of it", async ({ page }) => {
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
  await page.goto("/play/sandbox", { waitUntil: "commit" });
  await expect(platformStatus(page)).toHaveText("Connected", { timeout: 5000 });
});
