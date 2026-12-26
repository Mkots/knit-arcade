import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { Pier } from "./pier.ts";
import type { Run } from "./run.ts";

/** Where the owner of the token and the error tracking are. */
const STACK = "knit-arcade-errors";
const ADDRESS = "https://errors.knit-arcade.win";

interface UploadOptions {
  /** Has one directory for each application, named like it. */
  readonly directory: string;
  readonly token: string;
  readonly run: Run;
  readonly address?: string;
}

/** Gives the error tracking the source maps, so that a report names the lines that people wrote. */
export async function uploadMaps({
  directory,
  token,
  run,
  address = ADDRESS,
}: UploadOptions): Promise<string[]> {
  const applications = await readdir(directory);
  for (const application of applications) {
    // The program starts in the directory of this package.
    const script = ["--filter=@knit-arcade/operations", "run", "maps:upload"];
    const path = resolve(join(directory, application));
    // oxlint-disable-next-line eslint/no-await-in-loop -- there are two
    await run("pnpm", [...script, path], {
      environment: {
        SENTRY_URL: address,
        SENTRY_AUTH_TOKEN: token,
        // Rustrak has no organizations and accepts every name.
        SENTRY_ORG: "knit-arcade",
        SENTRY_PROJECT: `knit-arcade-${application}`,
        SENTRY_CLI_NO_TELEMETRY: "1",
      },
    });
  }
  return applications;
}

export async function readUploadToken(pier: Pier, mask: (value: string) => void): Promise<string> {
  const stack = await pier.findStack(STACK);
  const { ERRORS_API_TOKEN: token = "" } =
    stack === undefined ? {} : await pier.readEnvironment(stack.id);
  if (token === "") throw new Error("The error tracking has no token. Run pnpm infra:bootstrap");
  mask(token);
  return token;
}
