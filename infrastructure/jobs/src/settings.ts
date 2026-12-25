import { z } from "zod";

import { createStorage, type Storage } from "./storage.ts";

const settingsSchema = z.object({
  STORAGE_URL: z.string().min(1),
  STORAGE_USER: z.string().min(1),
  STORAGE_PASSWORD: z.string().min(1),
  ERRORS_DIRECTORY: z.string().min(1),
  BACKUP_COPY_URL: z.string().default(""),
  BACKUP_COPY_BUCKET: z.string().default(""),
  BACKUP_COPY_USER: z.string().default(""),
  BACKUP_COPY_PASSWORD: z.string().default(""),
});
const restorationSchema = z.object({
  RESTORE_DATABASE_USER: z.string().min(1),
  RESTORE_DATABASE_PASSWORD: z.string().min(1),
  RESTORE_STORAGE_USER: z.string().min(1),
  RESTORE_STORAGE_PASSWORD: z.string().min(1),
  RESTORE_ERRORS_KEYS: z
    .string()
    .min(1)
    .transform((keys) =>
      Object.fromEntries(
        keys.split(",").map((entry): [string, string] => {
          const [project = "", key = ""] = entry.split("=");
          return [project, key];
        }),
      ),
    ),
});

const BACKUPS = "knit-arcade-backups";
const ASSETS = "knit-arcade-assets";

type Environment = Readonly<Record<string, string | undefined>>;

export interface Settings {
  readonly backups: Storage;
  readonly assets: Storage;
  /** The storage at another place, if one is configured. */
  readonly copy: Storage | undefined;
  readonly errors: string;
}

/** Names what is missing, and never shows a value. */
function parse<T>(schema: z.ZodType<T>, environment: Environment): T {
  const parsed = schema.safeParse(environment);
  if (parsed.success) return parsed.data;
  const names = new Set(parsed.error.issues.map(({ path }) => path.join(".")));
  throw new Error(`Missing or not valid: ${[...names].join(", ")}`);
}

// [impl:production-infrastructure/fr-035#1]
function readCopy(settings: z.infer<typeof settingsSchema>): Storage | undefined {
  const names = [
    "BACKUP_COPY_URL",
    "BACKUP_COPY_BUCKET",
    "BACKUP_COPY_USER",
    "BACKUP_COPY_PASSWORD",
  ] as const;
  const missing = names.filter((name) => settings[name] === "");
  if (missing.length === names.length) return undefined;
  if (missing.length > 0) throw new Error(`Missing or not valid: ${missing.join(", ")}`);
  return createStorage({
    url: settings.BACKUP_COPY_URL,
    bucket: settings.BACKUP_COPY_BUCKET,
    user: settings.BACKUP_COPY_USER,
    password: settings.BACKUP_COPY_PASSWORD,
  });
}

export function readSettings(environment: Environment): Settings {
  const settings = parse(settingsSchema, environment);
  const login = {
    url: settings.STORAGE_URL,
    user: settings.STORAGE_USER,
    password: settings.STORAGE_PASSWORD,
  };
  return {
    backups: createStorage({ ...login, bucket: BACKUPS }),
    assets: createStorage({ ...login, bucket: ASSETS }),
    copy: readCopy(settings),
    errors: settings.ERRORS_DIRECTORY,
  };
}

/** Only the container of a restoration into production has these. */
export function readRestoration(environment: Environment) {
  const settings = parse(restorationSchema, environment);
  const { STORAGE_URL } = parse(settingsSchema, environment);
  return {
    login: {
      user: settings.RESTORE_DATABASE_USER,
      password: settings.RESTORE_DATABASE_PASSWORD,
    },
    assets: createStorage({
      url: STORAGE_URL,
      bucket: ASSETS,
      user: settings.RESTORE_STORAGE_USER,
      password: settings.RESTORE_STORAGE_PASSWORD,
    }),
    keys: settings.RESTORE_ERRORS_KEYS,
  };
}
