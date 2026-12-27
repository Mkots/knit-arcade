import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const PROGRAM = fileURLToPath(
  new URL("../../../apps/api/src/apply-definitions.ts", import.meta.url),
);

/** The first version of each document. */
export const define = (kind: string, documents: readonly object[]) =>
  documents.map((document) => ({ kind, id: randomUUID(), version: 1, document }));

/** Publishes with the command for development. It fails if one of the definitions is refused. */
export async function publishDefinitions(
  databaseUrl: string,
  settings: Readonly<Record<string, string>>,
  definitions: readonly object[],
): Promise<void> {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-definitions-"));
  const file = join(directory.path, "definitions.json");
  await writeFile(file, JSON.stringify(definitions));
  await promisify(execFile)(process.execPath, [PROGRAM, file], {
    env: { DATABASE_URL: databaseUrl, ...settings },
  });
}
