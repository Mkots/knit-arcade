import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { type TicketPublicKeys, ticketPublicKeysSchema } from "@knit-arcade/game-tickets";
import { z } from "zod";

const isOrigin = (value: string): boolean => URL.parse(value)?.origin === value;

const environmentSchema = z.object({
  GAME_SERVER_PORT: z
    .string()
    .regex(/^\d+$/, "Must be a number")
    .transform(Number)
    .pipe(z.int().max(65_535)),
  PLATFORM_ORIGINS: z
    .string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .refine((origins) => origins.every(isOrigin), "Must be origins, separated by commas"),
  INTERNAL_API_URL: z
    .url({ protocol: /^https?$/ })
    .refine(isOrigin, "Must be an address without a path"),
  GAME_SERVER_CREDENTIAL: z.string().min(32, "Must have at least 32 characters"),
  TICKET_PUBLIC_KEYS: ticketPublicKeysSchema,
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  ...reportVariables,
});

export interface GameServerConfig {
  readonly port: number;
  /** The origins whose pages may connect. */
  readonly platformOrigins: readonly string[];
  readonly internalApiUrl: string;
  readonly credential: string;
  readonly ticketKeys: TicketPublicKeys;
  readonly logLevel: string;
  readonly reports: ReportSettings | undefined;
}

/** Reads the settings, or throws an error that names every invalid one without its value. */
export function readConfig(
  environment: Readonly<Record<string, string | undefined>>,
): GameServerConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid configuration\n${z.prettifyError(parsed.error)}`);
  }
  const { data } = parsed;
  return {
    port: data.GAME_SERVER_PORT,
    platformOrigins: data.PLATFORM_ORIGINS,
    internalApiUrl: data.INTERNAL_API_URL,
    credential: data.GAME_SERVER_CREDENTIAL,
    ticketKeys: data.TICKET_PUBLIC_KEYS,
    logLevel: data.LOG_LEVEL,
    reports: readReportSettings(data),
  };
}
