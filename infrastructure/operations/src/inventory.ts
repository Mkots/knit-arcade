import { readFile } from "node:fs/promises";

const stacks = new URL("../../stacks/", import.meta.url);

/** The public names that lead to one service of a stack. */
export interface Route {
  readonly service: string;
  readonly names: readonly string[];
}

interface StackEntry {
  /** The name in Pier. Containers are named `pier-<name>-<service>-1`. */
  readonly name: string;
  readonly file: string;
  /** Credentials that this stack owns, with their number of random bytes. Others get a copy. */
  readonly credentials: Readonly<Record<string, number>>;
  readonly route?: Route;
}

/** The services that applications need, in the order of their creation. */
// [impl:production-infrastructure/fr-001#1]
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
    route: { service: "rustfs", names: ["s3.knit-arcade.win"] },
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
    route: { service: "rustrak", names: ["errors.knit-arcade.win"] },
  },
  {
    name: "knit-arcade-static",
    file: "static.yaml",
    credentials: {},
    route: {
      service: "caddy",
      names: ["www.knit-arcade.win", "sandbox.knit-arcade.win", "ui.knit-arcade.win"],
    },
  },
];

export function readDefinition(file: string): Promise<string> {
  return readFile(new URL(file, stacks), "utf8");
}

export interface ApplicationStack {
  readonly name: string;
  readonly file: string;
  /** Credentials that other stacks own, by the name of the owner. */
  readonly borrowed?: Readonly<Record<string, readonly string[]>>;
  /** The one-off service whose output explains a failure. */
  readonly job?: string;
  readonly route?: Route;
}

/** The names of the applications of a release, in the order of their deployment. */
export const APPLICATION_NAMES = ["api", "web", "sandbox", "ui"] as const;
export type ApplicationName = (typeof APPLICATION_NAMES)[number];

/** The stacks of each application, in their order. A failure stops before the next one. */
export const APPLICATIONS: Readonly<Record<ApplicationName, readonly ApplicationStack[]>> = {
  api: [
    {
      name: "knit-arcade-migrations",
      file: "migrations.yaml",
      borrowed: { "knit-arcade-data": ["POSTGRES_MIGRATIONS_PASSWORD"] },
      job: "migrate",
    },
    {
      name: "knit-arcade-api",
      file: "api.yaml",
      borrowed: { "knit-arcade-data": ["POSTGRES_API_PASSWORD", "VALKEY_PASSWORD"] },
      route: { service: "api", names: ["api.knit-arcade.win"] },
    },
  ],
  web: [
    {
      name: "knit-arcade-web",
      file: "web.yaml",
      route: { service: "web", names: ["knit-arcade.win"] },
    },
  ],
  sandbox: [{ name: "knit-arcade-sandbox", file: "sandbox.yaml", job: "publish" }],
  ui: [{ name: "knit-arcade-ui", file: "ui.yaml", job: "publish" }],
};

/** Puts the image of a release into the definition of its application. */
export function insertImage(definition: string, image: string): string {
  const placeholder = "{{image}}";
  if (!definition.includes(placeholder))
    throw new Error("The definition has no place for an image");
  return definition.replaceAll(placeholder, image);
}
