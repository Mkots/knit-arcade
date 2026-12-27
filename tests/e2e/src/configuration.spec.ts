import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

const web = fileURLToPath(new URL("../../../apps/web", import.meta.url));

// [test:engineering-foundation/fr-003-web#1]
test.describe("The web application does not start with invalid settings", () => {
  for (const [name, script] of [
    ["as a build", "start"],
    ["in development", "dev"],
  ] as const) {
    test(name, () => {
      const settings = {
        API_URL: "secret-host",
        API_INTERNAL_URL: "secret-host",
        GATEWAY_KEY: "secret-key",
        WEB_ORIGIN: "secret-host",
        GAME_MANIFESTS_FILE: "",
        TRUSTED_GAME_ORIGINS: "secret-list",
        GAME_SERVER_URL: "secret-server",
      };
      const { status, stdout, stderr } = spawnSync("pnpm", ["run", script], {
        cwd: web,
        env: { ...process.env, ...settings, PORT: "3299" },
        encoding: "utf8",
        timeout: 20_000,
      });
      const output = stdout + stderr;
      expect(status).toBe(1);
      for (const setting of Object.keys(settings)) expect(output).toContain(setting);
      expect(output).not.toMatch(/secret-(?:host|key|list|server)/);
    });
  }
});
