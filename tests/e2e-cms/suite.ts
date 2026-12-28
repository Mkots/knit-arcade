import { CMS } from "@knit-arcade/browser/addresses";
import { CONTAINERS_START_MS, gracefulShutdown } from "@knit-arcade/browser/configure";

/** Only administrators use the CMS, and they work on a desktop. */
export const SUITE = {
  source: "e2e-cms",
  devices: ["desktop"],
  programs: [
    {
      name: "cms",
      command: "pnpm run cms",
      url: `${CMS}/admin/login`,
      timeout: CONTAINERS_START_MS,
      gracefulShutdown,
    },
  ],
} as const;
