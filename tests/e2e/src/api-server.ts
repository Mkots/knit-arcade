import { spawn } from "node:child_process";
import { once } from "node:events";
import { rm, writeFile } from "node:fs/promises";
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

import {
  API_BEHIND_PROXY,
  GAME_SERVER_CREDENTIAL,
  GATEWAY_KEY,
  INTERNAL_API,
  MAILBOX,
  PROOF_KEY_FILE,
  TICKET_KEYS_FILE,
} from "./addresses.ts";
import { createProofKey } from "./cms/built-cms.ts";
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
const ticketKeys = createTicketKeys();
await writeFile(TICKET_KEYS_FILE, JSON.stringify({ test: ticketKeys.publicKey }));

const proofKey = createProofKey();
await writeFile(PROOF_KEY_FILE, proofKey.privateKey);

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
    INTERNAL_HOST: "localhost",
    INTERNAL_PORT: new URL(INTERNAL_API).port,
    TICKET_PRIVATE_KEY: ticketKeys.privateKey,
    TICKET_KEY_ID: "test",
    GAME_SERVER_CREDENTIAL,
    ADMIN_PROOF_PUBLIC_KEYS: proofKey.publicKeys,
    ...CATALOG_SETTINGS,
    SMTP_URL: smtp,
    MAIL_FROM: "Knit Arcade <arcade@knit-arcade.example>",
    GATEWAY_KEY,
    LOG_LEVEL: "warn",
  },
  stdio: "inherit",
});
const exited = once(api, "exit");

/** The files with secrets do not stay in the directory of the repository. */
const forget = () =>
  Promise.all([
    forgetDatabase(),
    rm(TICKET_KEYS_FILE, { force: true }),
    rm(PROOF_KEY_FILE, { force: true }),
  ]);
let forgotten: Promise<unknown> | undefined;
process.once("SIGTERM", () => {
  // At once, because Playwright does not wait for the end of a slow stop.
  forgotten = forget();
  api.kill("SIGTERM");
});
await exited;
signpost.close();
await Promise.all([postgres.stop(), valkey.stop(), mailpit.stop(), forgotten ?? forget()]);
