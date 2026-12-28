import { randomBytes } from "node:crypto";

import { serve } from "@hono/node-server";
import { proofKeysSchema, settingsKind } from "@knit-arcade/api/administration";
import { createContentKinds } from "@knit-arcade/api/content";
import { createInternalApp } from "@knit-arcade/api/internal-server";
import { CMS, CMS_PLATFORM, WEB } from "@knit-arcade/browser/addresses";
import { createProofKey } from "@knit-arcade/browser/proof-key";
import { createDatabase } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { pino } from "pino";

import { startBuiltCms } from "./built-cms.ts";
import { createOperations } from "./operations.ts";

// Runs the built CMS with stores of its own and the internal listener of the platform, until Playwright stops it.
const postgres = await startPostgres();
await migrate(postgres.getConnectionUri());
const { privateKey, publicKeys } = createProofKey();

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
  proofKeys: proofKeysSchema.parse(publicKeys),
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

const cms = await startBuiltCms({ origin: CMS, platform: CMS_PLATFORM, privateKey, postgres });
process.once("SIGTERM", () => void cms.stop());
await cms.exited;
platform.close();
await database.destroy();
await cms[Symbol.asyncDispose]();
await postgres.stop();
