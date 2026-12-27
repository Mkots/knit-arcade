import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { derivePublicKey } from "@knit-arcade/game-tickets";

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
      POSTGRES_CMS_PASSWORD: 32,
      VALKEY_PASSWORD: 32,
      // No store uses these. They are here because only a stack that exists before the applications can own a credential.
      TICKET_PRIVATE_KEY: 32,
      GAME_SERVER_CREDENTIAL: 32,
      GATEWAY_KEY: 32,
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
      STORAGE_RESTORE_USER: 10,
      STORAGE_RESTORE_PASSWORD: 20,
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
      ERRORS_GAME_SERVER_KEY: 16,
    },
    route: { service: "rustrak", names: ["errors.knit-arcade.win"] },
  },
  {
    name: "knit-arcade-static",
    file: "static.yaml",
    credentials: {},
    route: {
      service: "caddy",
      names: [
        "www.knit-arcade.win",
        "sandbox.knit-arcade.win",
        "memory.knit-arcade.win",
        "dungeon.knit-arcade.win",
        "ui.knit-arcade.win",
      ],
    },
  },
];

/** The services of a definition that always run, with their limit for memory in megabytes. */
export function findServices(definition: string): { name: string; megabytes: number }[] {
  return definition
    .split(/\n(?= {2}\w)/)
    .filter((service) => service.includes("restart: unless-stopped"))
    .map((service) => ({
      name: /^ {2}([\w-]+):$/m.exec(service)?.[1] ?? "",
      megabytes: Number(/mem_limit: (\d+)m/.exec(service)?.[1] ?? 0),
    }));
}

export async function readDefinition(file: string): Promise<string> {
  return insertConfigHash(await readFile(new URL(file, stacks), "utf8"));
}

/** Compose does not notice that a config has another content. This puts its hash into the services that use it. */
export function insertConfigHash(definition: string): string {
  const configs = definition.slice(definition.indexOf("\nconfigs:\n"));
  const hash = createHash("sha256").update(configs).digest("hex");
  return definition.replaceAll("{{configs}}", hash);
}

interface DerivedValue {
  readonly owner: string;
  readonly credential: string;
  readonly derive: (credential: string) => string;
}

export interface ApplicationStack {
  readonly name: string;
  readonly file: string;
  /** Credentials that other stacks own, by the name of the owner. */
  readonly borrowed?: Readonly<Record<string, readonly string[]>>;
  /** Values that are made of a credential which the stack must not have, by their name. */
  readonly derived?: Readonly<Record<string, DerivedValue>>;
  /** The one-off service whose output explains a failure. */
  readonly job?: string;
  readonly route?: Route;
}

/** The names of the applications of a release, in the order of their deployment. */
export const APPLICATION_NAMES = [
  "api",
  "game-server",
  "web",
  "sandbox",
  "memory-grid",
  "dungeon-run",
  "ui",
  "jobs",
] as const;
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
      borrowed: {
        "knit-arcade-data": [
          "POSTGRES_API_PASSWORD",
          "VALKEY_PASSWORD",
          "TICKET_PRIVATE_KEY",
          "GAME_SERVER_CREDENTIAL",
          "GATEWAY_KEY",
        ],
        "knit-arcade-errors": ["ERRORS_API_KEY"],
      },
      route: { service: "api", names: ["api.knit-arcade.win"] },
    },
  ],
  "game-server": [
    {
      name: "knit-arcade-game-server",
      file: "game-server.yaml",
      borrowed: {
        "knit-arcade-data": ["GAME_SERVER_CREDENTIAL"],
        "knit-arcade-errors": ["ERRORS_GAME_SERVER_KEY"],
      },
      // Whoever has the private key could start paid sessions.
      derived: {
        TICKET_PUBLIC_KEY: {
          owner: "knit-arcade-data",
          credential: "TICKET_PRIVATE_KEY",
          derive: derivePublicKey,
        },
      },
      route: { service: "game-server", names: ["play.knit-arcade.win"] },
    },
  ],
  web: [
    {
      name: "knit-arcade-web",
      file: "web.yaml",
      borrowed: {
        "knit-arcade-data": ["GATEWAY_KEY"],
        "knit-arcade-errors": ["ERRORS_WEB_KEY"],
      },
      route: { service: "web", names: ["knit-arcade.win"] },
    },
  ],
  sandbox: [
    {
      name: "knit-arcade-sandbox",
      file: "sandbox.yaml",
      borrowed: { "knit-arcade-errors": ["ERRORS_SANDBOX_KEY"] },
      job: "publish",
    },
  ],
  "memory-grid": [{ name: "knit-arcade-memory-grid", file: "memory-grid.yaml", job: "publish" }],
  "dungeon-run": [{ name: "knit-arcade-dungeon-run", file: "dungeon-run.yaml", job: "publish" }],
  ui: [{ name: "knit-arcade-ui", file: "ui.yaml", job: "publish" }],
  jobs: [
    {
      name: "knit-arcade-jobs",
      file: "jobs.yaml",
      // Only a restoration gets more than the credentials for backups, see `task.yaml`.
      borrowed: {
        "knit-arcade-data": ["POSTGRES_BACKUP_PASSWORD", "POSTGRES_MIGRATIONS_PASSWORD"],
        "knit-arcade-storage": [
          "STORAGE_BACKUP_USER",
          "STORAGE_BACKUP_PASSWORD",
          "STORAGE_RESTORE_USER",
          "STORAGE_RESTORE_PASSWORD",
        ],
        "knit-arcade-errors": [
          "ERRORS_WEB_KEY",
          "ERRORS_API_KEY",
          "ERRORS_SANDBOX_KEY",
          "ERRORS_GAME_SERVER_KEY",
        ],
      },
    },
  ],
};

/** Every public name of production. */
export const PUBLIC_NAMES: readonly string[] = [
  ...INFRASTRUCTURE,
  ...Object.values(APPLICATIONS).flat(),
].flatMap(({ route }) => route?.names ?? []);

/** Puts the image of a release into the definition of its application. */
export function insertImage(definition: string, image: string): string {
  const placeholder = "{{image}}";
  if (!definition.includes(placeholder))
    throw new Error("The definition has no place for an image");
  return definition.replaceAll(placeholder, image);
}
