import { defineConfig, devices } from "@playwright/test";

const chromium = process.env["CHROMIUM_PATH"];

// Looks at the real production from outside. Its result says nothing about this repository, so the gate does not know it.
export default defineConfig({
  testDir: "src",
  // The network between here and there is not under test.
  retries: 2,
  reporter: "list",
  use: {
    baseURL: "https://knit-arcade.win",
    ...devices["Desktop Chrome"],
    // For machines that have a browser already.
    ...(chromium === undefined ? {} : { launchOptions: { executablePath: chromium } }),
  },
});
