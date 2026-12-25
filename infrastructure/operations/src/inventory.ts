import { readFile } from "node:fs/promises";

const stacks = new URL("../../stacks/", import.meta.url);

interface StackEntry {
  /** The name in Pier. Containers are named `pier-<name>-<service>-1`. */
  readonly name: string;
  readonly file: string;
  /** Credentials that this stack owns. Others get a copy. */
  readonly credentials: readonly string[];
}

/** The services that applications need, in the order of their creation. */
export const INFRASTRUCTURE: readonly StackEntry[] = [
  {
    name: "knit-arcade-data",
    file: "data.yaml",
    credentials: [
      "POSTGRES_ADMIN_PASSWORD",
      "POSTGRES_MIGRATIONS_PASSWORD",
      "POSTGRES_API_PASSWORD",
      "POSTGRES_BACKUP_PASSWORD",
      "VALKEY_PASSWORD",
    ],
  },
];

export function readDefinition(file: string): Promise<string> {
  return readFile(new URL(file, stacks), "utf8");
}
