import { spawn } from "node:child_process";
import { once } from "node:events";
import { rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import { getValkeyUrl, migrate, startPostgres, startValkey } from "@knit-arcade/test-services";

import {
  API_BEHIND_PROXY,
  GAME_SERVER_CREDENTIAL,
  GATEWAY_KEY,
  INTERNAL_API,
  TICKET_KEYS_FILE,
} from "./addresses.ts";
import { CATALOG_SETTINGS, forgetDatabase, rememberDatabase } from "./games.ts";

// Runs the built API with a database and an ephemeral store of its own, until Playwright stops it.
const entry = fileURLToPath(new URL("../../../apps/api/dist/main.mjs", import.meta.url));

const [postgres, valkey] = await Promise.all([startPostgres(), startValkey()]);
await migrate(postgres.getConnectionUri());
await rememberDatabase(postgres.getConnectionUri());
const ticketKeys = createTicketKeys();
await writeFile(TICKET_KEYS_FILE, JSON.stringify({ test: ticketKeys.publicKey }));

const api = spawn(process.execPath, [entry], {
  env: {
    DATABASE_URL: postgres.getConnectionUri(),
    VALKEY_URL: getValkeyUrl(valkey),
    API_PORT: new URL(API_BEHIND_PROXY).port,
    INTERNAL_HOST: "localhost",
    INTERNAL_PORT: new URL(INTERNAL_API).port,
    TICKET_PRIVATE_KEY: ticketKeys.privateKey,
    TICKET_KEY_ID: "test",
    GAME_SERVER_CREDENTIAL,
    ...CATALOG_SETTINGS,
    GATEWAY_KEY,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
const exited = once(api, "exit");

/** The files with secrets do not stay in the directory of the repository. */
const forget = () => Promise.all([forgetDatabase(), rm(TICKET_KEYS_FILE, { force: true })]);
let forgotten: Promise<unknown> | undefined;
process.once("SIGTERM", () => {
  // At once, because Playwright does not wait for the end of a slow stop.
  forgotten = forget();
  api.kill("SIGTERM");
});
await exited;
await Promise.all([postgres.stop(), valkey.stop(), forgotten ?? forget()]);
