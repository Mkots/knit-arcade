import { fileURLToPath } from "node:url";

import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

import {
  API,
  API_BEHIND_PROXY,
  CATALOG,
  COUNTER,
  DUNGEON_RUN,
  GATEWAY_KEY,
  MEMORY_GRID,
  METEOR_RUSH,
  PLAY,
  SANDBOX,
  TRACKER,
  WEB,
} from "./addresses.ts";
import { chooseBrowser } from "./browser.ts";
import { REGISTRY_FILE } from "./registry.ts";

type Program = Extract<PlaywrightTestConfig["webServer"], readonly unknown[]>[number];

export const CONTAINERS_START_MS = 180_000;
export const gracefulShutdown = { signal: "SIGTERM", timeout: 15_000 } as const;
const locate = (path: string): string =>
  fileURLToPath(new URL(`../../../${path}`, import.meta.url));

/** The build of a game contains the origin of the platform, so these tests need one of their own. */
function serveGame(name: string, directory: string, url: string): Program {
  const build = "--outDir node_modules/.e2e";
  return {
    name,
    command: `pnpm exec vite build ${build} && pnpm exec vite preview ${build} --port ${new URL(url).port}`,
    cwd: locate(directory),
    url,
    env: { VITE_TRUSTED_HOST_ORIGINS: WEB },
    gracefulShutdown,
  };
}

/** What every suite needs: the API with its stores, a proxy in front of it, and the web application. */
const PLATFORM: readonly Program[] = [
  {
    name: "api",
    command: "node src/api-server.ts",
    cwd: locate("tests/browser"),
    url: `${API_BEHIND_PROXY}/health/ready`,
    timeout: CONTAINERS_START_MS,
    gracefulShutdown,
  },
  {
    name: "api-proxy",
    command: "node src/api-proxy-server.ts",
    cwd: locate("tests/browser"),
    url: `${API}/health/live`,
    gracefulShutdown,
  },
  {
    name: "web",
    command: "pnpm --filter @knit-arcade/web start",
    cwd: locate("tests/browser"),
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
];

const EXTRAS = {
  sandbox: serveGame("sandbox", "apps/game-sandbox", SANDBOX),
  "memory-grid": serveGame("memory-grid", "games/memory-grid", MEMORY_GRID),
  "meteor-rush": serveGame("meteor-rush", "games/meteor-rush", METEOR_RUSH),
  "dungeon-run": serveGame("dungeon-run", "games/dungeon-run", DUNGEON_RUN),
  catalog: {
    name: "catalog",
    command: `pnpm exec ladle preview --port ${new URL(CATALOG).port}`,
    cwd: locate("packages/ui"),
    url: CATALOG,
    gracefulShutdown,
  },
} satisfies Record<string, Program>;

interface Suite {
  /** The name of its reports. */
  readonly source: string;
  /** What runs besides the platform. */
  readonly programs: readonly (keyof typeof EXTRAS | Program)[];
  /** Without it, the tests run on both. */
  readonly devices?: readonly Device[];
}

/**
 * What a test says about when it runs. Without one of these, it runs automatically on both devices.
 * `@desktop` and `@phone` leave the other device to the manual run, and `@manual` leaves both to it.
 */
const TAGS = { desktop: /@desktop\b/, phone: /@phone\b/, manual: /@manual\b/ } as const;
const OTHER = { desktop: "phone", phone: "desktop" } as const;
const DEVICES = { desktop: "Desktop Chrome", phone: "Pixel 7" } as const;

type Device = keyof typeof DEVICES;

/** The same browser as two devices. Together, the automatic and the manual run have each test once on each device. */
function describeDevice(name: Device, isManual: boolean) {
  const left = [TAGS[OTHER[name]], TAGS.manual];
  return {
    name,
    use: devices[DEVICES[name]],
    ...(isManual ? { grep: left } : { grepInvert: left }),
  };
}

function configure(
  { source, programs, devices: names = ["desktop", "phone"] }: Suite,
  isManual: boolean,
): PlaywrightTestConfig {
  const browser = chooseBrowser(process.env);
  const extras = programs.map((program) =>
    typeof program === "string" ? EXTRAS[program] : program,
  );
  return defineConfig({
    testDir: "src",
    globalSetup: fileURLToPath(new URL("./setup.ts", import.meta.url)),
    forbidOnly: process.env["CI"] !== undefined,
    retries: 0,
    // Tests register games in the same file.
    workers: 1,
    reporter: [
      ["list"],
      ["html", { open: "never" }],
      isManual
        ? ["json", { outputFile: locate(`reports/campaigns/${source}.json`) }]
        : [fileURLToPath(import.meta.resolve("@mkots/specknit-playwright")), { sourceId: source }],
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
    projects: names.map((name) => describeDevice(name, isManual)),
    webServer: [...PLATFORM, ...extras],
  });
}

/** The tests of a suite that CI runs by itself. Their results are evidence for the requirements. */
export const configureAutomatic = (suite: Suite): PlaywrightTestConfig => configure(suite, false);

/** The tests that only the owner starts. They repeat or extend what the automatic ones already prove. */
export const configureManual = (suite: Suite): PlaywrightTestConfig => configure(suite, true);
