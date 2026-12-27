import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { getValkeyUrl, migrate, startPostgres, startValkey } from "@knit-arcade/test-services";

import { API_BEHIND_PROXY, WEB } from "./addresses.ts";

// Runs the built API with a database and an ephemeral store of its own, until Playwright stops it.
const entry = fileURLToPath(new URL("../../../apps/api/dist/main.mjs", import.meta.url));

const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
await migrate(postgres.getConnectionUri());

const api = spawn(process.execPath, [entry], {
  env: {
    DATABASE_URL: postgres.getConnectionUri(),
    VALKEY_URL: getValkeyUrl(valkey),
    API_PORT: new URL(API_BEHIND_PROXY).port,
    WEB_ORIGIN: WEB,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
const exited = once(api, "exit");

process.once("SIGTERM", () => api.kill("SIGTERM"));
await exited;
await Promise.all([postgres.stop(), valkey.stop()]);
