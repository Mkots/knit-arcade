import { defineConfig, devices } from "@playwright/test";

import {
  API,
  API_BEHIND_PROXY,
  CATALOG,
  CMS,
  COUNTER,
  DUNGEON_RUN,
  GATEWAY_KEY,
  MEMORY_GRID,
  METEOR_RUSH,
  PLAY,
  SANDBOX,
  TRACKER,
  WEB,
} from "./src/addresses.ts";
import { chooseBrowser } from "./src/browser.ts";
import { REGISTRY_FILE } from "./src/registry.ts";

const CONTAINERS_START_MS = 180_000;
const gracefulShutdown = { signal: "SIGTERM", timeout: 15_000 } as const;
const gameBuild = "--outDir node_modules/.e2e";
const browser = chooseBrowser(process.env);

export default defineConfig({
  testDir: "src",
  globalSetup: "./src/setup.ts",
  forbidOnly: process.env["CI"] !== undefined,
  retries: 0,
  // Tests register games in the same file.
  workers: 1,
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["@mkots/specknit-playwright", { sourceId: "e2e" }],
  ],
  use: {
    baseURL: WEB,
    trace: "retain-on-failure",
    ...browser,
    launchOptions: {
      ...browser.launchOptions,
      // Without a camera, a browser would refuse every page for that reason, also one that may use it.
      args: ["--use-fake-device-for-media-stream"],
    },
  },
  // The same browser as two devices. Each test runs in both, and has to pass in both. Only administrators use the CMS, and they work on a
  // desktop.
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "phone", use: devices["Pixel 7"], testIgnore: "cms/**" },
  ],
  webServer: [
    {
      name: "api",
      command: "node src/api-server.ts",
      url: `${API_BEHIND_PROXY}/health/ready`,
      timeout: CONTAINERS_START_MS,
      gracefulShutdown,
    },
    {
      name: "api-proxy",
      command: "node src/api-proxy-server.ts",
      url: `${API}/health/live`,
      gracefulShutdown,
    },
    {
      name: "cms",
      command: "node src/cms-server.ts",
      url: `${CMS}/admin/login`,
      timeout: CONTAINERS_START_MS,
      gracefulShutdown,
    },
    {
      name: "web",
      command: "pnpm --filter @knit-arcade/web start",
      // Any other page would be asked before the tests have published their games, and keep an empty catalog.
      url: `${WEB}/live`,
      env: {
        PORT: new URL(WEB).port,
        API_URL: API,
        API_INTERNAL_URL: API,
        GATEWAY_KEY,
        WEB_ORIGIN: WEB,
        GAME_MANIFESTS_FILE: REGISTRY_FILE,
        TRUSTED_GAME_ORIGINS: [SANDBOX, COUNTER, MEMORY_GRID, METEOR_RUSH, DUNGEON_RUN, WEB].join(
          ",",
        ),
        GAME_SERVER_URL: PLAY,
        WEB_TEST_PAGES: "true",
        SENTRY_DSN: TRACKER.replace("//", "//web@") + "/1",
        SENTRY_ENVIRONMENT: "test",
        RELEASE: "4f2a91c",
      },
      gracefulShutdown,
    },
    {
      // The build of a game contains the origin of the platform, so these tests need one of their own.
      name: "sandbox",
      command: `pnpm exec vite build ${gameBuild} && pnpm exec vite preview ${gameBuild} --port ${new URL(SANDBOX).port}`,
      cwd: "../../apps/game-sandbox",
      url: SANDBOX,
      env: { VITE_TRUSTED_HOST_ORIGINS: WEB },
      gracefulShutdown,
    },
    {
      name: "memory-grid",
      command: `pnpm exec vite build ${gameBuild} && pnpm exec vite preview ${gameBuild} --port ${new URL(MEMORY_GRID).port}`,
      cwd: "../../games/memory-grid",
      url: MEMORY_GRID,
      env: { VITE_TRUSTED_HOST_ORIGINS: WEB },
      gracefulShutdown,
    },
    {
      name: "meteor-rush",
      command: `pnpm exec vite build ${gameBuild} && pnpm exec vite preview ${gameBuild} --port ${new URL(METEOR_RUSH).port}`,
      cwd: "../../games/meteor-rush",
      url: METEOR_RUSH,
      env: { VITE_TRUSTED_HOST_ORIGINS: WEB },
      gracefulShutdown,
    },
    {
      name: "dungeon-run",
      command: `pnpm exec vite build ${gameBuild} && pnpm exec vite preview ${gameBuild} --port ${new URL(DUNGEON_RUN).port}`,
      cwd: "../../games/dungeon-run",
      url: DUNGEON_RUN,
      env: { VITE_TRUSTED_HOST_ORIGINS: WEB },
      gracefulShutdown,
    },
    {
      name: "catalog",
      command: `pnpm exec ladle preview --port ${new URL(CATALOG).port}`,
      cwd: "../../packages/ui",
      url: CATALOG,
      gracefulShutdown,
    },
  ],
});
