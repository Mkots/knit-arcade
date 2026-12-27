import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { z } from "zod";

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path");

const socketOriginSchema = z
  .url({ protocol: /^wss?$/ })
  .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path");

const environmentSchema = z
  .object({
    API_URL: originSchema,
    API_INTERNAL_URL: originSchema,
    GATEWAY_KEY: z.string().min(32),
    WEB_ORIGIN: originSchema,
    GAME_MANIFESTS_FILE: z.string().min(1),
    TRUSTED_GAME_ORIGINS: z
      .string()
      .transform((value) => value.split(",").map((origin) => origin.trim()))
      .pipe(z.array(originSchema)),
    GAME_SERVER_URL: socketOriginSchema,
    WEB_TEST_PAGES: z.enum(["true", "false"]).default("false"),
    ...reportVariables,
  })
  .refine(
    (settings) =>
      settings.WEB_TEST_PAGES === "false" || settings.SENTRY_ENVIRONMENT !== "production",
    { path: ["WEB_TEST_PAGES"], error: "Must not be true in production" },
  );

export interface WebConfig {
  /** The address of the API for browsers. */
  readonly apiUrl: string;
  /** The address of the API for this server. */
  readonly apiInternalUrl: string;
  readonly gatewayKey: string;
  /** The only origin whose pages may change something. */
  readonly webOrigin: string;
  readonly gameManifestsFile: string;
  readonly trustedGameOrigins: readonly string[];
  /** The address of the Game Server for browsers. */
  readonly gameServerUrl: string;
  /** Whether the pages and the language for tests exist. */
  readonly testPages: boolean;
  /** For the server and for the browser. */
  readonly reports: ReportSettings | undefined;
}

/** Reads the settings, or throws an error that names every invalid one without its value. */
export function readWebConfig(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): WebConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid configuration\n${z.prettifyError(parsed.error)}`);
  }
  const { data } = parsed;
  return {
    apiUrl: data.API_URL,
    apiInternalUrl: data.API_INTERNAL_URL,
    gatewayKey: data.GATEWAY_KEY,
    webOrigin: data.WEB_ORIGIN,
    gameManifestsFile: data.GAME_MANIFESTS_FILE,
    trustedGameOrigins: data.TRUSTED_GAME_ORIGINS,
    gameServerUrl: data.GAME_SERVER_URL,
    testPages: data.WEB_TEST_PAGES === "true",
    reports: readReportSettings(data),
  };
}
