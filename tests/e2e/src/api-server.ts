import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { createTicketKeys } from "@knit-arcade/game-tickets";
import {
  getMailpitUrls,
  getValkeyUrl,
  migrate,
  startMailpit,
  startPostgres,
  startValkey,
} from "@knit-arcade/test-services";

import { API_BEHIND_PROXY, GATEWAY_KEY, MAILBOX } from "./addresses.ts";
import { CATALOG_SETTINGS, forgetDatabase, rememberDatabase } from "./games.ts";

// Runs the built API with a database, an ephemeral store and a mail server of its own, until Playwright stops it.
const entry = fileURLToPath(new URL("../../../apps/api/dist/main.mjs", import.meta.url));

const [postgres, valkey, mailpit] = await Promise.all([
  startPostgres(),
  startValkey(),
  startMailpit(),
]);
await migrate(postgres.getConnectionUri());
await rememberDatabase(postgres.getConnectionUri());

const { smtp, mailbox } = getMailpitUrls(mailpit);
// The port of the container changes with each start, and the tests need one that they know.
const signpost = createServer(({ url = "/" }, response) => {
  response.writeHead(307, { location: new URL(url, mailbox).href }).end();
}).listen(Number(new URL(MAILBOX).port));

const api = spawn(process.execPath, [entry], {
  env: {
    DATABASE_URL: postgres.getConnectionUri(),
    VALKEY_URL: getValkeyUrl(valkey),
    API_PORT: new URL(API_BEHIND_PROXY).port,
    INTERNAL_PORT: "0",
    TICKET_PRIVATE_KEY: createTicketKeys().privateKey,
    TICKET_KEY_ID: "test",
    GAME_SERVER_CREDENTIAL: randomUUID(),
    ...CATALOG_SETTINGS,
    SMTP_URL: smtp,
    MAIL_FROM: "Knit Arcade <arcade@knit-arcade.example>",
    GATEWAY_KEY,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
const exited = once(api, "exit");

process.once("SIGTERM", () => api.kill("SIGTERM"));
await exited;
signpost.close();
await Promise.all([postgres.stop(), valkey.stop(), mailpit.stop(), forgetDatabase()]);
