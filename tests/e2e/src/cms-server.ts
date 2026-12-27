import { spawn } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { serve } from "@hono/node-server";
import { proofKeysSchema, settingsKind } from "@knit-arcade/api/administration";
import { createContentKinds } from "@knit-arcade/api/content";
import { createInternalApp } from "@knit-arcade/api/internal-server";
import { createActiveAdministrator, migrateCms, readSettings, startCms } from "@knit-arcade/cms";
import { createDatabase } from "@knit-arcade/database";
import { createCmsRole, migrate, startPostgres, startStorage } from "@knit-arcade/test-services";
import { pino } from "pino";

import { CMS, CMS_PLATFORM, WEB } from "./addresses.ts";
import { ADMINISTRATORS, emailOf, passwordOf } from "./cms/administrators.ts";
import { createOperations } from "./cms/operations.ts";

// Runs the built CMS with stores of its own and the internal listener of the platform, until Playwright stops it.
const application = fileURLToPath(new URL("../../../apps/cms/", import.meta.url));

const [postgres, storage] = await Promise.all([startPostgres(), startStorage()]);
await migrate(postgres.getConnectionUri());

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const toHexadecimal = (value = "") => Buffer.from(value, "base64url").toString("hex");
const environment = {
  CMS_DATABASE_URL: await createCmsRole(postgres),
  CMS_ORIGIN: CMS,
  CMS_SECRET: randomBytes(32).toString("hex"),
  INTERNAL_API_URL: CMS_PLATFORM,
  ADMIN_PROOF_KEY_ID: "cms-1",
  ADMIN_PROOF_PRIVATE_KEY: toHexadecimal(privateKey.export({ format: "jwk" }).d),
  ASSETS_ENDPOINT: storage.endpoint,
  ASSETS_BUCKET: storage.bucket,
  ASSETS_ACCESS_KEY: storage.accessKey,
  ASSETS_SECRET_KEY: storage.secretKey,
  LOG_LEVEL: "warn",
};

const settings = readSettings(environment);
await migrateCms(settings);
const preparation = await startCms({ settings });
for (const name of ADMINISTRATORS) {
  // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
  await createActiveAdministrator(preparation.payload, {
    name,
    email: emailOf(name),
    password: passwordOf(name),
    role: "Owner",
  });
}
await preparation.stop();

const database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
const app = createInternalApp({
  database,
  logger: pino({ level: "warn" }),
  clock: () => new Date(),
  kinds: [
    settingsKind,
    ...createContentKinds({ clock: () => new Date(), random: randomBytes, webOrigin: WEB }),
  ],
  operations: createOperations(),
  proofKeys: proofKeysSchema.parse(
    JSON.stringify({ "cms-1": toHexadecimal(publicKey.export({ format: "jwk" }).x) }),
  ),
  reportError: (error) => console.error(error),
});

let gate = Promise.withResolvers<void>();
gate.resolve();
let losesAnswers = false;
const platform = serve({
  hostname: "127.0.0.1",
  port: Number(new URL(CMS_PLATFORM).port),
  fetch: async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/test/close") {
      gate = Promise.withResolvers();
      return new Response();
    }
    if (pathname === "/test/lose-answers") {
      losesAnswers = true;
      return new Response();
    }
    if (pathname === "/test/open") {
      losesAnswers = false;
      gate.resolve();
      return new Response();
    }
    await gate.promise;
    const response = await app.fetch(request);
    // The work is done, and nobody hears about it.
    return losesAnswers ? new Response("{}", { status: 503 }) : response;
  },
});

const cms = spawn(
  "node_modules/.bin/srvx",
  ["--prod", "-s", "../client", "dist/server/server.js"],
  {
    cwd: application,
    env: {
      ...environment,
      PATH: process.env["PATH"],
      NODE_ENV: "production",
      PORT: new URL(CMS).port,
    },
    stdio: "inherit",
  },
);
const exited = once(cms, "exit");
process.once("SIGTERM", () => cms.kill("SIGTERM"));
await exited;
platform.close();
await database.destroy();
await Promise.all([postgres.stop(), storage[Symbol.asyncDispose]()]);
