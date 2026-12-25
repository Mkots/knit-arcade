import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { z } from "zod";

import { run } from "./run.ts";
import type { Storage } from "./storage.ts";

const OBJECTS = ["platform.dump", "errors.tar.gz", "assets.tar.gz"] as const;

const manifestSchema = z.object({
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  objects: z.record(
    z.enum(OBJECTS),
    z.object({ sha256: z.string().regex(/^[\da-f]{64}$/), bytes: z.number().int().nonnegative() }),
  ),
});
type Manifest = z.infer<typeof manifestSchema>;

/** Opens each object of a directory as a restoration would. */
type Read = (directory: string) => Promise<void>;

async function readObjects(directory: string): Promise<void> {
  await run("pg_restore", ["--list", join(directory, "platform.dump")]);
  await run("tar", ["-tzf", join(directory, "errors.tar.gz")]);
  await run("tar", ["-tzf", join(directory, "assets.tar.gz")]);
}

/** Stores the objects of a directory. It only becomes a backup after everything was read back. */
// [impl:production-infrastructure/fr-031#1]
export async function storeBackup(
  storage: Storage,
  name: string,
  { directory, read = readObjects }: { readonly directory: string; readonly read?: Read },
): Promise<void> {
  const manifest: Manifest = {
    version: 1,
    createdAt: new Date().toISOString(),
    objects: {
      "platform.dump": await measure(join(directory, "platform.dump")),
      "errors.tar.gz": await measure(join(directory, "errors.tar.gz")),
      "assets.tar.gz": await measure(join(directory, "assets.tar.gz")),
    },
  };
  for (const object of OBJECTS) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one large upload after the other needs less memory
    await storage.upload(join(directory, object), `backups/${name}/${object}`);
  }
  const copy = join(directory, "read-back");
  await fetchObjects(storage, name, { manifest, directory: copy, read });

  const file = join(directory, "manifest.json");
  await writeFile(file, JSON.stringify(manifest, undefined, 2));
  await storage.upload(file, `backups/${name}/manifest.json`);
}

/** Downloads a backup, and throws if a byte of it differs from what was stored. */
export async function fetchBackup(
  storage: Storage,
  name: string,
  { directory, read = readObjects }: { readonly directory: string; readonly read?: Read },
): Promise<void> {
  await mkdir(directory, { recursive: true });
  const file = join(directory, "manifest.json");
  await storage.download(`backups/${name}/manifest.json`, file);
  const manifest = manifestSchema.parse(JSON.parse(await readFile(file, "utf8")));
  await fetchObjects(storage, name, { manifest, directory, read });
}

async function fetchObjects(
  storage: Storage,
  name: string,
  {
    manifest,
    directory,
    read,
  }: { readonly manifest: Manifest; readonly directory: string; readonly read: Read },
): Promise<void> {
  await mkdir(directory, { recursive: true });
  for (const object of OBJECTS) {
    const file = join(directory, object);
    /* oxlint-disable eslint/no-await-in-loop -- as above */
    await storage.download(`backups/${name}/${object}`, file);
    const { sha256 } = await measure(file);
    /* oxlint-enable eslint/no-await-in-loop */
    if (sha256 !== manifest.objects[object].sha256) {
      throw new Error(`The backup ${name} is damaged: ${object} has another checksum`);
    }
  }
  await read(directory);
}

async function measure(file: string) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return { sha256: hash.digest("hex"), bytes: (await stat(file)).size };
}
