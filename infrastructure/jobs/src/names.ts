import type { Storage } from "./storage.ts";

const MANIFEST = /^backups\/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z)\/manifest\.json$/;
const OBJECT = /^backups\/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z)\//;

/** The name of a backup is its time, without characters that a path or a shell treats specially. */
export function createName(time: Date): string {
  return `${time.toISOString().slice(0, 19).replaceAll(":", "-")}Z`;
}

export function readTime(name: string): Date {
  const [date = "", time = ""] = name.split("T");
  const parsed = new Date(`${date}T${time.replaceAll("-", ":")}`);
  if (Number.isNaN(parsed.getTime())) throw new Error(`${name} is not the name of a backup`);
  return parsed;
}

/** Names what an interrupted backup or removal left, from the oldest to the newest. */
export async function listIncomplete(storage: Pick<Storage, "list">): Promise<string[]> {
  const complete = new Set(await listBackups(storage));
  const names = (await storage.list()).flatMap(({ key }) => OBJECT.exec(key)?.[1] ?? []);
  return [...new Set(names)].filter((name) => !complete.has(name)).toSorted();
}

/** Names the complete backups, from the oldest to the newest. */
export async function listBackups(storage: Pick<Storage, "list">): Promise<string[]> {
  const objects = await storage.list();
  return objects.flatMap(({ key }) => MANIFEST.exec(key)?.[1] ?? []).toSorted();
}
