import { readFile } from "node:fs/promises";

const stacks = new URL("../../stacks/", import.meta.url);

interface StackEntry {
  /** The name in Pier. Containers are named `pier-<name>-<service>-1`. */
  readonly name: string;
  readonly file: string;
  /** Credentials that this stack owns, with their number of random bytes. Others get a copy. */
  readonly credentials: Readonly<Record<string, number>>;
}

/** The services that applications need, in the order of their creation. */
export const INFRASTRUCTURE: readonly StackEntry[] = [
  {
    name: "knit-arcade-data",
    file: "data.yaml",
    credentials: {
      POSTGRES_ADMIN_PASSWORD: 32,
      POSTGRES_MIGRATIONS_PASSWORD: 32,
      POSTGRES_API_PASSWORD: 32,
      POSTGRES_BACKUP_PASSWORD: 32,
      VALKEY_PASSWORD: 32,
    },
  },
  {
    name: "knit-arcade-storage",
    file: "storage.yaml",
    credentials: {
      STORAGE_ADMIN_USER: 10,
      STORAGE_ADMIN_PASSWORD: 20,
      STORAGE_BACKUP_USER: 10,
      STORAGE_BACKUP_PASSWORD: 20,
    },
  },
  {
    name: "knit-arcade-errors",
    file: "errors.yaml",
    credentials: {
      ERRORS_SESSION_SECRET: 64,
      ERRORS_OWNER_PASSWORD: 24,
      // Rustrak prescribes the length of the token and of the keys.
      ERRORS_API_TOKEN: 20,
      ERRORS_WEB_KEY: 16,
      ERRORS_API_KEY: 16,
      ERRORS_SANDBOX_KEY: 16,
    },
  },
  { name: "knit-arcade-static", file: "static.yaml", credentials: {} },
];

export function readDefinition(file: string): Promise<string> {
  return readFile(new URL(file, stacks), "utf8");
}

/** Puts the image of a release into the definition of its application. */
export function insertImage(definition: string, image: string): string {
  const placeholder = "{{image}}";
  if (!definition.includes(placeholder))
    throw new Error("The definition has no place for an image");
  return definition.replaceAll(placeholder, image);
}
