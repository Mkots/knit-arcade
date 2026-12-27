import type { KeyObject } from "node:crypto";

import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { ticketKeyIdSchema, ticketPrivateKeySchema } from "@knit-arcade/game-tickets";
import { z } from "zod";

const portSchema = z
  .string()
  .regex(/^\d+$/, "Must be a number")
  .transform(Number)
  .pipe(z.int().max(65_535));

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
  API_PORT: portSchema,
  INTERNAL_HOST: z.union([z.ipv4(), z.ipv6(), z.literal("localhost")]).default("127.0.0.1"),
  INTERNAL_PORT: portSchema,
  TICKET_PRIVATE_KEY: ticketPrivateKeySchema,
  TICKET_KEY_ID: ticketKeyIdSchema,
  GAME_SERVER_CREDENTIAL: z.string().min(32, "Must have at least 32 characters"),
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  ...reportVariables,
});

interface ApiConfig {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly port: number;
  /** Where other processes of the platform reach the API. Never public. */
  readonly internal: { readonly host: string; readonly port: number };
  /** Signs the tickets for the Game Server. */
  readonly ticketKey: { readonly privateKey: KeyObject; readonly keyId: string };
  /** What the Game Server proves itself with. */
  readonly gameServerCredential: string;
  readonly webOrigin: string;
  readonly logLevel: string;
  readonly reports: ReportSettings | undefined;
}

type Environment = Readonly<Record<string, string | undefined>>;

/** Reads the settings, or throws an error that names every invalid one without its value. */
// [impl:engineering-foundation/fr-003#1]
export function readConfig(environment: Environment): ApiConfig {
  const data = parse(environmentSchema, environment);
  return {
    databaseUrl: data.DATABASE_URL,
    valkeyUrl: data.VALKEY_URL,
    port: data.API_PORT,
    internal: { host: data.INTERNAL_HOST, port: data.INTERNAL_PORT },
    ticketKey: { privateKey: data.TICKET_PRIVATE_KEY, keyId: data.TICKET_KEY_ID },
    gameServerCredential: data.GAME_SERVER_CREDENTIAL,
    webOrigin: data.WEB_ORIGIN,
    logLevel: data.LOG_LEVEL,
    reports: readReportSettings(data),
  };
}

/** Reads the settings of the migrations, which need neither Valkey nor an address. */
export function readMigrationConfig(
  environment: Environment,
): Pick<ApiConfig, "databaseUrl" | "logLevel"> {
  const schema = environmentSchema.pick({ DATABASE_URL: true, LOG_LEVEL: true });
  const data = parse(schema, environment);
  return { databaseUrl: data.DATABASE_URL, logLevel: data.LOG_LEVEL };
}

function parse<Schema extends z.ZodType>(
  schema: Schema,
  environment: Environment,
): z.output<Schema> {
  const parsed = schema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid configuration\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
