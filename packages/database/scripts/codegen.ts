import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { readDatabaseUrl } from "./database-url.ts";

const { values } = parseArgs({ options: { verify: { type: "boolean", default: false } } });
const root = fileURLToPath(new URL("..", import.meta.url));

// [impl:engineering-foundation/fr-022#1]
const { status } = spawnSync(
  "kysely-codegen",
  [
    "--dialect=postgres",
    "--default-schema=public",
    "--out-file=src/generated/types.ts",
    ...(values.verify ? ["--verify"] : []),
  ],
  {
    cwd: root,
    // The connection string stays out of the process list.
    env: { ...process.env, DATABASE_URL: readDatabaseUrl() },
    stdio: "inherit",
  },
);

if (status !== 0) {
  if (values.verify)
    console.error("Run `pnpm db:migrate` and `pnpm db:codegen`, and commit the result.");
  process.exitCode = 1;
}
