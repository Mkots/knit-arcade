import type { KeyObject } from "node:crypto";

import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { ticketKeyIdSchema, ticketPrivateKeySchema } from "@knit-arcade/game-tickets";
import { z } from "zod";

import type { MailSettings } from "./mailer.ts";
import { type ProofKeys, proofKeysSchema } from "./modules/administration/index.ts";

const portSchema = z
  .string()
  .regex(/^\d+$/, "Must be a number")
  .transform(Number)
  .pipe(z.int().max(65_535));

const MIN_KEY_LENGTH = 32;

/** One key, or two while it is being replaced. */
const gatewayKeysSchema = z
  .string()
  .transform((value) => value.split(",").map((key) => key.trim()))
  .pipe(z.array(z.string().min(MIN_KEY_LENGTH)).min(1).max(2));

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path");

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
  API_PORT: portSchema,
  INTERNAL_HOST: z.union([z.ipv4(), z.ipv6(), z.literal("localhost")]).default("127.0.0.1"),
  INTERNAL_PORT: portSchema,
  // Without a key, no request of the CMS is accepted.
  ADMIN_PROOF_PUBLIC_KEYS: z.string().default("{}").pipe(proofKeysSchema),
  TICKET_PRIVATE_KEY: ticketPrivateKeySchema,
  TICKET_KEY_ID: ticketKeyIdSchema,
  GAME_SERVER_CREDENTIAL: z.string().min(32, "Must have at least 32 characters"),
  WEB_ORIGIN: originSchema,
  TRUSTED_GAME_ORIGINS: z
    .string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(originSchema)),
  MEDIA_PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, "")),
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
  /** Where other processes of the platform reach the API. Never public. */
  readonly internal: { readonly host: string; readonly port: number };
  /** The CMS proves itself with one of them. */
  readonly proofKeys: ProofKeys;
  /** Signs the tickets for the Game Server. */
  readonly ticketKey: { readonly privateKey: KeyObject; readonly keyId: string };
  /** What the Game Server proves itself with. */
  readonly gameServerCredential: string;
  readonly webOrigin: string;
  /** Where games may come from. */
  readonly trustedGameOrigins: readonly string[];
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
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
    internal: { host: data.INTERNAL_HOST, port: data.INTERNAL_PORT },
    ticketKey: { privateKey: data.TICKET_PRIVATE_KEY, keyId: data.TICKET_KEY_ID },
    gameServerCredential: data.GAME_SERVER_CREDENTIAL,
    proofKeys: data.ADMIN_PROOF_PUBLIC_KEYS,
    ...readCatalogSettings(data),
    gatewayKeys: data.GATEWAY_KEY,
    mail: data.SMTP_URL === "" ? undefined : { url: data.SMTP_URL, from: data.MAIL_FROM },
    logLevel: data.LOG_LEVEL,
    reports: readReportSettings(data),
  };
}

/** What decides about games, for the server and for the command that applies definitions. */
type CatalogSettings = Pick<ApiConfig, "webOrigin" | "trustedGameOrigins" | "mediaUrl">;

function readCatalogSettings(
  data: Pick<
    z.output<typeof environmentSchema>,
    "WEB_ORIGIN" | "TRUSTED_GAME_ORIGINS" | "MEDIA_PUBLIC_URL"
  >,
): CatalogSettings {
  return {
    webOrigin: data.WEB_ORIGIN,
    trustedGameOrigins: data.TRUSTED_GAME_ORIGINS,
    mediaUrl: data.MEDIA_PUBLIC_URL,
  };
}

/** Reads the settings of the command that applies definitions. */
export function readDefinitionsConfig(
  environment: Environment,
): CatalogSettings & Pick<ApiConfig, "databaseUrl"> {
  const schema = environmentSchema.pick({
    DATABASE_URL: true,
    WEB_ORIGIN: true,
    TRUSTED_GAME_ORIGINS: true,
    MEDIA_PUBLIC_URL: true,
  });
  const data = parse(schema, environment);
  return { databaseUrl: data.DATABASE_URL, ...readCatalogSettings(data) };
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
