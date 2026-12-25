import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  describeProblem,
  enforceRetention,
  fetchBackup,
  findNextRun,
  requireDisk,
  selectExpired,
  type Storage,
  storeBackup,
} from "@knit-arcade/jobs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const NOW = new Date("2027-03-31T12:00:00Z");
const DAY = 24 * 60 * 60_000;
/** One backup at 02:15 of each of the latest days, the newest first. */
const nightly = Array.from({ length: 120 }, (_, days) => {
  const date = new Date(NOW.getTime() - days * DAY).toISOString().slice(0, 10);
  return `${date}T02-15-00Z`;
});

/** A bucket in memory. */
function createMemory(objects = new Map<string, Buffer>()) {
  const storage: Storage = {
    list: async () => [...objects].map(([key, content]) => ({ key, bytes: content.length })),
    upload: async (file, key) => void objects.set(key, await readFile(file)),
    download: async (key, file) => {
      const content = objects.get(key);
      if (content === undefined) throw new Error(`Object not found: ${key}`);
      await writeFile(file, content);
    },
    remove: async (prefix) => {
      for (const key of objects.keys()) if (key.startsWith(prefix)) objects.delete(key);
    },
    uploadAll: async () => {},
    downloadAll: async () => {},
  };
  return { objects, storage };
}

describe("The retention", () => {
  // [test:production-infrastructure/fr-032#1]
  it("keeps 7 days, 4 weeks and 3 months, and removes the rest", () => {
    const expired = new Set(selectExpired(nightly, NOW));
    const kept = nightly.filter((name) => !expired.has(name)).map((name) => name.slice(5, 10));
    const days = ["03-31", "03-30", "03-29", "03-28", "03-27", "03-26", "03-25"];
    // Sundays of the weeks before, and the last days of the months before.
    expect(kept).toEqual([...days, "03-21", "03-14", "02-28", "01-31"]);
  });

  it("counts only days that have a backup, and never removes the latest one", () => {
    const old = nightly.filter((_, index) => index >= 60 && index % 2 === 0);
    const expired = selectExpired(old, NOW);
    expect(expired).not.toContain(old[0]);
    expect(old.length - expired.length).toBeGreaterThanOrEqual(7);
    expect(selectExpired(["2020-01-01T00-00-00Z"], NOW)).toEqual([]);
  });

  it("does not let the first backup of a new server replace the good one of the same day", () => {
    const names = ["2027-03-31T02-15-00Z", "2027-03-31T09-00-00Z", "2027-03-31T11-59-00Z"];
    expect(selectExpired(names, NOW)).toEqual([]);
    const later = new Date(NOW.getTime() + 3 * DAY);
    expect(selectExpired(names, later)).toEqual([names[1], names[0]]);
  });

  // [test:production-infrastructure/fr-032-failure#1]
  it("still has every backup to keep if one cannot be removed, and reports it", async () => {
    const stored = nightly.flatMap((name) => [
      [`backups/${name}/platform.dump`, Buffer.from("dump")] as const,
      [`backups/${name}/manifest.json`, Buffer.from("{}")] as const,
    ]);
    const { objects, storage } = createMemory(new Map(stored));
    const expired = selectExpired(nightly, NOW);
    const stuck = expired[3] ?? "";
    const remove = async (key: string) => {
      if (key.includes(stuck)) throw new Error("The storage refused");
      await storage.remove(key);
    };
    await expect(enforceRetention({ ...storage, remove }, NOW)).rejects.toThrow(
      `${stuck}: The storage refused`,
    );
    const left = new Set([...objects.keys()].map((key) => key.split("/")[1]));
    const kept = nightly.filter((name) => !expired.includes(name));
    expect(left).toEqual(new Set([...kept, stuck]));
  });
});

async function read(): Promise<void> {}
async function refuse(): Promise<void> {
  throw new Error("Not a dump");
}

describe("A stored backup", () => {
  let directory: string;
  const name = "2027-03-31T02-15-00Z";
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "knit-backup-"));
    const files = ["platform.dump", "errors.tar.gz", "assets.tar.gz"];
    await Promise.all(files.map((file) => writeFile(join(directory, file), `content of ${file}`)));
  });
  afterEach(() => rm(directory, { recursive: true }));

  // [test:production-infrastructure/fr-031-corrupted#1]
  it("does not count if the storage changed a byte, or if it cannot be read", async () => {
    const { objects, storage } = createMemory();
    const upload = async (file: string, key: string) => {
      await storage.upload(file, key);
      if (key.endsWith("errors.tar.gz")) objects.set(key, Buffer.from("content of errors.tar.gx"));
    };
    await expect(storeBackup({ ...storage, upload }, name, { directory, read })).rejects.toThrow(
      "errors.tar.gz has another checksum",
    );
    await expect(storeBackup(storage, name, { directory, read: refuse })).rejects.toThrow(
      "Not a dump",
    );
    expect([...objects.keys()].filter((key) => key.endsWith("manifest.json"))).toEqual([]);
  });

  it("is the same after it was fetched", async () => {
    const { storage } = createMemory();
    await storeBackup(storage, name, { directory, read });
    const target = join(directory, "fetched");
    await fetchBackup(storage, name, { directory: target, read });
    expect(await readFile(join(target, "platform.dump"), "utf8")).toBe("content of platform.dump");
  });
});

describe("The schedule", () => {
  // [test:production-infrastructure/fr-033#1]
  it("runs at 02:15 UTC, and immediately if that is over", () => {
    const next = new Date("2027-04-01T02:15:00Z");
    expect(findNextRun(undefined, NOW)).toEqual(NOW);
    expect(findNextRun("2027-03-31T02-15-00Z", NOW)).toEqual(next);
    expect(findNextRun("2027-03-31T02-14-59Z", NOW)).toEqual(NOW);
    expect(findNextRun("2027-03-31T11-00-00Z", NOW)).toEqual(next);
  });

  it("is healthy with a backup that is up to 26 hours old", () => {
    const state = { latest: "2027-03-30T10-00-00Z", failure: null, copied: false };
    expect(describeProblem(state, NOW)).toBeUndefined();
    expect(describeProblem(state, new Date(NOW.getTime() + 1000))).toContain("2027-03-30T10:00:00");
    expect(describeProblem({ ...state, latest: null }, NOW)).toBe("There is no backup");
    expect(describeProblem({ ...state, failure: "No space" }, NOW)).toContain("No space");
  });

  it("stops before it writes with less than 10 percent or 5 GB of the disk free", () => {
    const gigabyte = 1024 ** 3;
    const full = { available: 9 * gigabyte, total: 100 * gigabyte };
    expect(() => requireDisk(full)).toThrow("Only 9.0 GB (9 percent)");
    const small = { available: 4 * gigabyte, total: 20 * gigabyte };
    expect(() => requireDisk(small)).toThrow("Only 4.0 GB (20 percent)");
    expect(() => requireDisk({ ...full, available: 10 * gigabyte })).not.toThrow();
  });
});
