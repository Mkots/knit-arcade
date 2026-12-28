import { dirname, resolve } from "node:path";

import type { Reason } from "@knit-arcade/contracts";
import { z } from "zod";

import type { Client } from "../client.ts";
import type { Environment, Time } from "../environment.ts";
import { CliError, toCliError } from "../errors.ts";
import { findProblem, readJson } from "../files.ts";
import type { Picture } from "./picture.ts";
import { LostConnection, type PictureFile, uploadPicture } from "./upload.ts";

const file = z.string().min(1);
const manifestSchema = z
  .array(
    z.union(
      [
        z.strictObject({
          file,
          alt: z.string().trim().min(1),
          decorative: z.literal(false).optional(),
        }),
        z.strictObject({ file, decorative: z.literal(true) }),
      ],
      "Needs `file`, and either `alt` with a text or `decorative` with true, and nothing else",
    ),
  )
  .min(1);

/** Reads the list, and checks everything that can be known before the first upload. */
export async function readManifest(
  environment: Environment,
  path: string,
): Promise<readonly PictureFile[]> {
  const parsed = manifestSchema.safeParse(await readJson(environment, path));
  if (!parsed.success)
    throw refuse(
      `${path} is no list of pictures`,
      parsed.error.issues.map(({ path: place, message }) => ({
        field: place.join("."),
        code: "invalid_value",
        message,
      })),
    );

  const directory = dirname(resolve(environment.workingDirectory, path));
  const files = parsed.data.map((entry) => ({
    path: resolve(directory, entry.file),
    name: entry.file,
    description: entry.decorative === true ? { decorative: entry.decorative } : { alt: entry.alt },
  }));
  const problems = await Promise.all(files.map(async (entry) => findProblem(entry.path)));
  const reasons = problems.flatMap((problem, index) =>
    problem === undefined
      ? []
      : [
          {
            field: `${index}.file`,
            code: "invalid_value",
            message: `${files[index]?.name ?? ""} ${problem}`,
          },
        ],
  );
  if (reasons.length > 0) throw refuse(`${path} names files that cannot be uploaded`, reasons);
  return files;
}

const refuse = (message: string, reasons: readonly Reason[]) =>
  new CliError("invalid_input", `${message}. Nothing was uploaded`, { reasons });

/** One result for each file, in the order of the list. */
// [impl:cms-cli/fr-012#1]
export async function uploadAll(
  client: Client,
  time: Time,
  files: readonly PictureFile[],
): Promise<readonly (Picture | CliError)[]> {
  const results: (Picture | CliError)[] = [];
  let obstacle: CliError | undefined;
  for (const entry of files) {
    if (obstacle !== undefined) {
      results.push(skip(obstacle));
      continue;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- a picture has up to 5 MB, and many at once would only slow each other
    const result = await uploadPicture(client, time, entry).catch(toCliError);
    results.push(result);
    if (result instanceof CliError && stopsOthers(result)) obstacle = result;
  }
  return results;
}

/** The others would fail in the same way. */
function stopsOthers(error: CliError): boolean {
  return (
    error instanceof LostConnection ||
    error.code === "unauthorized" ||
    error.code === "forbidden" ||
    error.code === "unavailable"
  );
}

/** Nothing was sent for this file, so its own result is never unknown. */
function skip({ code, message }: CliError): CliError {
  return new CliError(
    code === "unknown_result" ? "unavailable" : code,
    `Not tried after the failure before it: ${message}`,
  );
}
