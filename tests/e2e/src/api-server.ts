import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import { getValkeyUrl, migrate, startPostgres, startValkey } from "@knit-arcade/test-services";

import { API_BEHIND_PROXY, DATABASE_FILE, GATEWAY_KEY, WEB } from "./addresses.ts";

// Runs the built API with a database and an ephemeral store of its own, until Playwright stops it.
const entry = fileURLToPath(new URL("../../../apps/api/dist/main.mjs", import.meta.url));

const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
await migrate(postgres.getConnectionUri());
await writeFile(DATABASE_FILE, postgres.getConnectionUri());

const api = spawn(process.execPath, [entry], {
  env: {
    DATABASE_URL: postgres.getConnectionUri(),
    VALKEY_URL: getValkeyUrl(valkey),
    API_PORT: new URL(API_BEHIND_PROXY).port,
    INTERNAL_PORT: "0",
    TICKET_PRIVATE_KEY: createTicketKeys().privateKey,
    TICKET_KEY_ID: "test",
    GAME_SERVER_CREDENTIAL: randomUUID(),
    WEB_ORIGIN: WEB,
    GATEWAY_KEY,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
const exited = once(api, "exit");

process.once("SIGTERM", () => api.kill("SIGTERM"));
await exited;
await rm(DATABASE_FILE);
await Promise.all([postgres.stop(), valkey.stop()]);
