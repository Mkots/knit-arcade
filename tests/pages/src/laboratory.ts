import { chromium } from "@playwright/test";

import { BROWSER_PORT, WEB } from "./addresses.ts";
import { startLaboratoryApplications } from "./applications.ts";
import type { Device } from "./budgets.ts";
import { prepareContent } from "./content.ts";
import { visitPage } from "./measure.ts";
import { startMedia } from "./media.ts";
import type { PageRun } from "./verdict.ts";

/** Pages that a guest sees. All others are measured as the prepared player. */
const FOR_GUESTS = new Set([
  "/",
  "/confirm-email",
  "/games/",
  "/games/$gameId",
  "/pages/$slug",
  "/play/$gameId",
  "/register",
  "/reset-password",
  "/sign-in",
  "/tournaments/",
  "/tournaments/$tournamentId",
]);

interface Laboratory extends AsyncDisposable {
  /** Visits the page of this route once. */
  readonly visit: (route: string, device: Device) => Promise<PageRun>;
}

/** The built applications with their content, and a browser that visits them. */
export async function openLaboratory(): Promise<Laboratory> {
  await using stack = new AsyncDisposableStack();
  const path = process.env["CHROMIUM_PATH"];
  const browser = stack.use(
    await chromium.launch({
      ...(path === undefined || path === "" ? { channel: "chrome" } : { executablePath: path }),
      args: [`--remote-debugging-port=${BROWSER_PORT}`],
    }),
  );
  stack.use(await startMedia(browser));
  const { databaseUrl, api } = stack.use(await startLaboratoryApplications());
  const { paths, cookie } = await prepareContent(databaseUrl);
  // A new process builds the ranking of the season again, with the players that no event told it about.
  await api.kill();
  await api.start();
  const opened = stack.move();
  return {
    visit: (route, device) => {
      const page = paths[route] ?? (route === "/" ? route : route.replace(/\/$/, ""));
      if (page.includes("$")) throw new Error(`The laboratory has no address for ${route}`);
      const url = new URL(page, WEB).href;
      return visitPage({ url, device, ...(!FOR_GUESTS.has(route) && { cookie }) });
    },
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
