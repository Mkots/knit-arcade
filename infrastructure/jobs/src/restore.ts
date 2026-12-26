import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

import { fetchBackup } from "./archive.ts";
import { createBackup, withDirectory } from "./backup.ts";
import { replaceErrors, unpackErrors } from "./errors.ts";
import { listBackups, readTime } from "./names.ts";
import { replacePlatform, restoreIsolated } from "./platform.ts";
import { run } from "./run.ts";
import type { readRestoration, Settings } from "./settings.ts";

/** Restores into nothing but this container, and says what the backup has. */
// [impl:production-infrastructure/fr-034#1]
export async function checkRestoration(settings: Settings, name: string) {
  return withDirectory(async (directory) => {
    await open(settings, name, directory);
    const platform = await restoreIsolated(
      join(directory, "platform.dump"),
      join(directory, "postgres"),
    );
    const events = await unpackErrors(join(directory, "errors.tar.gz"), join(directory, "errors"));
    const assets = await unpackAssets(directory);
    return { ...platform, events, assets: assets.count };
  });
}

/** Replaces the data of production. The API and the error tracking are stopped by the operation that starts this. */
export async function restoreProduction(
  settings: Settings,
  name: string,
  { login, assets, keys }: ReturnType<typeof readRestoration>,
): Promise<{ readonly saved: string }> {
  return withDirectory(async (directory) => {
    // Everything that can be refused is checked before the first change.
    await open(settings, name, directory);
    const errors = join(directory, "errors");
    await unpackErrors(join(directory, "errors.tar.gz"), errors);
    const files = await unpackAssets(directory);
    // Nothing old is removed, because the next step may need it.
    const saved = await createBackup(settings);

    await replacePlatform(join(directory, "platform.dump"), directory, login);
    await replaceErrors(errors, settings.errors, keys);
    if (files.count > 0) await assets.uploadAll(files.directory);
    return { saved };
  });
}

/** Reads from the other place what the storage of the server does not have. */
async function open({ backups, copy }: Settings, name: string, directory: string): Promise<void> {
  readTime(name);
  for (const storage of [backups, copy]) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the second one is only asked if it is needed
    if (storage && (await listBackups(storage)).includes(name)) {
      return fetchBackup(storage, name, { directory });
    }
  }
  throw new Error(`There is no backup ${name}`);
}

async function unpackAssets(directory: string) {
  const target = join(directory, "assets");
  await mkdir(target);
  await run("tar", ["-xzf", join(directory, "assets.tar.gz"), "-C", target]);
  const entries = await readdir(target, { recursive: true, withFileTypes: true });
  return { directory: target, count: entries.filter((entry) => entry.isFile()).length };
}
