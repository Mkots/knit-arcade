import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { z } from "zod";

import type { MailSettings } from "./mailer.ts";

const MIN_KEY_LENGTH = 32;

/** One key, or two while it is being replaced. */
const gatewayKeysSchema = z
  .string()
  .transform((value) => value.split(",").map((key) => key.trim()))
  .pipe(z.array(z.string().min(MIN_KEY_LENGTH)).min(1).max(2));

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
  API_PORT: z
    .string()
    .regex(/^\d+$/, "Must be a number")
    .transform(Number)
    .pipe(z.int().max(65_535)),
  WEB_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path"),
  GATEWAY_KEY: gatewayKeysSchema,
  SMTP_URL: z.union([z.literal(""), z.url({ protocol: /^smtps?$/ })]).default(""),
  MAIL_FROM: z.string().default(""),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  ...reportVariables,
});

const apiSchema = environmentSchema.refine(
  ({ SMTP_URL: url, MAIL_FROM: from }) => (url === "") === (from === ""),
  { path: ["MAIL_FROM"], error: "SMTP_URL and MAIL_FROM belong together" },
);

interface ApiConfig {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly port: number;
  readonly webOrigin: string;
  /** The web application proves itself with one of them. */
  readonly gatewayKeys: readonly string[];
  /** Without them, no email leaves the platform. */
  readonly mail: MailSettings | undefined;
  readonly logLevel: string;
  readonly reports: ReportSettings | undefined;
}

type Environment = Readonly<Record<string, string | undefined>>;

/** Reads the settings, or throws an error that names every invalid one without its value. */
// [impl:engineering-foundation/fr-003#1]
export function readConfig(environment: Environment): ApiConfig {
  const data = parse(apiSchema, environment);
  return {
    databaseUrl: data.DATABASE_URL,
    valkeyUrl: data.VALKEY_URL,
    port: data.API_PORT,
    webOrigin: data.WEB_ORIGIN,
    gatewayKeys: data.GATEWAY_KEY,
    mail: data.SMTP_URL === "" ? undefined : { url: data.SMTP_URL, from: data.MAIL_FROM },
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
