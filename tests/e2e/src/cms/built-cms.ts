import { spawn } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { createActiveAdministrator, migrateCms, readSettings, startCms } from "@knit-arcade/cms";
import { createCmsRole, type startPostgres, startStorage } from "@knit-arcade/test-services";

import { ADMINISTRATORS, emailOf, passwordOf } from "./administrators.ts";

const application = fileURLToPath(new URL("../../../../apps/cms/", import.meta.url));
const KEY_ID = "cms-1";

const toHexadecimal = (value = "") => Buffer.from(value, "base64url").toString("hex");

/** With the private key, a CMS proves its administrators to the platform that knows the public one. */
export function createProofKey() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    privateKey: toHexadecimal(privateKey.export({ format: "jwk" }).d),
    /** As the platform reads its setting. */
    publicKeys: JSON.stringify({ [KEY_ID]: toHexadecimal(publicKey.export({ format: "jwk" }).x) }),
  };
}

interface BuiltCmsOptions {
  readonly origin: string;
  /** The internal listener of the platform. */
  readonly platform: string;
  readonly privateKey: string;
  readonly postgres: Awaited<ReturnType<typeof startPostgres>>;
}

/** Runs the built CMS as a process with a storage of its own. All administrators exist. */
export async function startBuiltCms({ origin, platform, privateKey, postgres }: BuiltCmsOptions) {
  const storage = await startStorage();
  const environment = {
    CMS_DATABASE_URL: await createCmsRole(postgres),
    CMS_ORIGIN: origin,
    CMS_SECRET: randomBytes(32).toString("hex"),
    INTERNAL_API_URL: platform,
    ADMIN_PROOF_KEY_ID: KEY_ID,
    ADMIN_PROOF_PRIVATE_KEY: privateKey,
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

  const cms = spawn(
    "node_modules/.bin/srvx",
    ["--prod", "-s", "../client", "dist/server/server.js"],
    {
      cwd: application,
      env: {
        ...environment,
        PATH: process.env["PATH"],
        NODE_ENV: "production",
        PORT: new URL(origin).port,
      },
      stdio: "inherit",
    },
  );
  const exited = once(cms, "exit");
  return {
    exited,
    /** Ends only the process, as an outage does. */
    stop: async () => {
      cms.kill("SIGTERM");
      await exited;
    },
    [Symbol.asyncDispose]: async () => {
      cms.kill("SIGTERM");
      await exited;
      await storage[Symbol.asyncDispose]();
    },
  };
}
