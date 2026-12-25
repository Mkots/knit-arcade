import { mkdir, mkdtemp, readdir, rm, stat, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { fetchBackup, storeBackup } from "./archive.ts";
import { copyErrors } from "./errors.ts";
import { createName, listBackups } from "./names.ts";
import { dumpPlatform } from "./platform.ts";
import { enforceRetention } from "./retention.ts";
import { run } from "./run.ts";
import type { Settings } from "./settings.ts";

const GIGABYTE = 1024 ** 3;
const DAY = 24 * 60 * 60_000;
const PREFIX = "backup-";

/** Stops before anything is written if the disk is almost full. The same limits hold for a deployment. */
export function requireDisk({ available, total }: { available: number; total: number }): void {
  const share = available / total;
  if (share >= 0.1 && available >= 5 * GIGABYTE) return;
  const free = (available / GIGABYTE).toFixed(1);
  throw new Error(
    `Only ${free} GB (${Math.floor(share * 100)} percent) of the disk are free, 5 GB and 10 percent are needed`,
  );
}

/** Gives the action an empty directory, and removes it afterwards. */
export async function withDirectory<T>(action: (directory: string) => Promise<T>): Promise<T> {
  const { bavail, blocks, bsize } = await statfs(tmpdir());
  requireDisk({ available: bavail * bsize, total: blocks * bsize });
  await removeLeftovers(tmpdir());
  const directory = await mkdtemp(join(tmpdir(), PREFIX));
  try {
    return await action(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** A container that was killed leaves its directory in the volume. A younger one can belong to a task that still runs. */
export async function removeLeftovers(parent: string, now = Date.now()): Promise<void> {
  const names = (await readdir(parent)).filter((name) => name.startsWith(PREFIX));
  await Promise.all(
    names.map(async (name) => {
      const path = join(parent, name);
      const entry = await stat(path).catch(() => undefined);
      if (entry && now - entry.mtimeMs > DAY) await rm(path, { recursive: true, force: true });
    }),
  );
}

/** Copies a backup to the other place if it is not there, and removes what is too old at both. Can be repeated. */
export async function maintainBackups({ backups, copy }: Settings, name: string): Promise<void> {
  try {
    await enforceRetention(backups, new Date());
  } finally {
    if (copy) {
      if (!(await listBackups(copy)).includes(name)) {
        await withDirectory(async (directory) => {
          await fetchBackup(backups, name, { directory });
          await storeBackup(copy, name, { directory });
        });
      }
      await enforceRetention(copy, new Date());
    }
  }
}

/** Backs up everything into the storage of the server, and returns its name. Removes nothing. */
export async function createBackup(settings: Settings): Promise<string> {
  return withDirectory(async (directory) => {
    const name = await collect(settings, directory);
    await storeBackup(settings.backups, name, { directory });
    return name;
  });
}

async function collect({ assets, errors }: Settings, directory: string): Promise<string> {
  const name = createName(new Date());
  await dumpPlatform(join(directory, "platform.dump"));
  await copyErrors(errors, join(directory, "errors.tar.gz"), join(directory, "errors"));
  const files = join(directory, "assets");
  await mkdir(files);
  await assets.downloadAll(files);
  await run("tar", ["-czf", join(directory, "assets.tar.gz"), "-C", files, "."]);
  return name;
}
