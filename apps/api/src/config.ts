import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { z } from "zod";

import { type ProofKeys, proofKeysSchema } from "./modules/administration/index.ts";

const portSchema = z
  .string()
  .regex(/^\d+$/, "Must be a number")
  .transform(Number)
  .pipe(z.int().max(65_535));

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
  API_PORT: portSchema,
  // Only this machine reaches the internal listener, unless somebody chooses another address.
  INTERNAL_HOST: z.string().min(1).default("127.0.0.1"),
  INTERNAL_PORT: z.string().default("4001").pipe(portSchema),
  // Without a key, no request of the CMS is accepted.
  ADMIN_PROOF_PUBLIC_KEYS: z.string().default("{}").pipe(proofKeysSchema),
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
  readonly internal: { readonly host: string; readonly port: number };
  readonly proofKeys: ProofKeys;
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
    proofKeys: data.ADMIN_PROOF_PUBLIC_KEYS,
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
