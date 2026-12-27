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
      ADMIN_PROOF_PRIVATE_KEY: 32,
      CMS_SECRET: 32,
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
      STORAGE_CMS_USER: 10,
      STORAGE_CMS_PASSWORD: 20,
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
      ERRORS_CMS_KEY: 16,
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
        "meteor.knit-arcade.win",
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

/** Every application of the repository, in the order of their deployment. */
export const KNOWN_APPLICATIONS = [
  "api",
  "game-server",
  "cms",
  "web",
  "sandbox",
  "memory-grid",
  "meteor-rush",
  "dungeon-run",
  "ui",
  "jobs",
] as const;
export type ApplicationName = (typeof KNOWN_APPLICATIONS)[number];

/** The betas of Payload that the owner accepted for production. Each one needs a decision of the owner. */
const ACCEPTED_BETAS: readonly string[] = ["4.0.0-beta.15"];

/**
 * The applications of a release. The CMS stays out of it while its Payload is a beta that nobody accepted. The others do not
 * wait for that, and a CMS that already runs stays as it is.
 */
export function selectReleased(
  payloadVersion: string,
  acceptedBetas: readonly string[] = ACCEPTED_BETAS,
): readonly ApplicationName[] {
  const isAllowed =
    /^\d+\.\d+\.\d+$/.test(payloadVersion) || acceptedBetas.includes(payloadVersion);
  return KNOWN_APPLICATIONS.filter((name) => name !== "cms" || isAllowed);
}

/** The exact version that the workspace pins for every package of Payload. */
export async function readPayloadVersion(): Promise<string> {
  const workspace = await readFile(
    new URL("../../../pnpm-workspace.yaml", import.meta.url),
    "utf8",
  );
  const version = /^ {2}payload: (\S+)$/m.exec(workspace)?.[1];
  if (version === undefined) throw new Error("The workspace pins no version of Payload");
  return version;
}

export const APPLICATION_NAMES = selectReleased(await readPayloadVersion());

/** Payload reads all of its settings, also for its migrations. */
const CMS_CREDENTIALS = {
  "knit-arcade-data": ["POSTGRES_CMS_PASSWORD", "ADMIN_PROOF_PRIVATE_KEY", "CMS_SECRET"],
  "knit-arcade-storage": ["STORAGE_CMS_USER", "STORAGE_CMS_PASSWORD"],
} as const;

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
      // Whoever has the private key could act as any administrator.
      derived: {
        ADMIN_PROOF_PUBLIC_KEY: {
          owner: "knit-arcade-data",
          credential: "ADMIN_PROOF_PRIVATE_KEY",
          derive: derivePublicKey,
        },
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
  cms: [
    {
      name: "knit-arcade-cms-migrations",
      file: "cms-migrations.yaml",
      borrowed: CMS_CREDENTIALS,
      job: "migrate",
    },
    {
      name: "knit-arcade-cms",
      file: "cms.yaml",
      borrowed: { ...CMS_CREDENTIALS, "knit-arcade-errors": ["ERRORS_CMS_KEY"] },
      route: { service: "cms", names: ["cms.knit-arcade.win"] },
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
  "meteor-rush": [{ name: "knit-arcade-meteor-rush", file: "meteor-rush.yaml", job: "publish" }],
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
          "ERRORS_CMS_KEY",
        ],
      },
    },
  ],
};

/** Every stack that production has after a release. */
export const STACKS: readonly (StackEntry | ApplicationStack)[] = [
  ...INFRASTRUCTURE,
  ...APPLICATION_NAMES.flatMap((name) => APPLICATIONS[name]),
];

/** Every public name of production. */
export const PUBLIC_NAMES: readonly string[] = STACKS.flatMap(({ route }) => route?.names ?? []);

/** Puts the image of a release into the definition of its application. */
export function insertImage(definition: string, image: string): string {
  const placeholder = "{{image}}";
  if (!definition.includes(placeholder))
    throw new Error("The definition has no place for an image");
  return definition.replaceAll(placeholder, image);
}
