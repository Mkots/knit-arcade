import { mkdir, mkdtemp, rm, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { storeBackup } from "./archive.ts";
import { copyErrors } from "./errors.ts";
import { createName } from "./names.ts";
import { dumpPlatform } from "./platform.ts";
import { enforceRetention } from "./retention.ts";
import { run } from "./run.ts";
import type { Settings } from "./settings.ts";

const GIGABYTE = 1024 ** 3;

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
  const directory = await mkdtemp(join(tmpdir(), "backup-"));
  try {
    return await action(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Backs up everything, copies it to the other place and removes what is too old. Returns its name. */
export async function createBackup(settings: Settings): Promise<string> {
  const name = await withDirectory(async (directory) => {
    const created = await collect(settings, directory);
    await storeBackup(settings.backups, created, { directory });
    if (settings.copy) await storeBackup(settings.copy, created, { directory });
    return created;
  });
  await enforceRetention(settings.backups, new Date());
  if (settings.copy) await enforceRetention(settings.copy, new Date());
  return name;
}

/** Saves the present state before a restoration. Nothing old is removed, because the next step may need it. */
export async function savePresent(settings: Settings): Promise<string> {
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
