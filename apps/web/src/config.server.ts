import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { z } from "zod";

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path");

const environmentSchema = z.object({
  API_URL: originSchema,
  GAME_MANIFESTS_FILE: z.string().min(1),
  TRUSTED_GAME_ORIGINS: z
    .string()
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(originSchema)),
  ...reportVariables,
});

export interface WebConfig {
  readonly apiUrl: string;
  readonly gameManifestsFile: string;
  readonly trustedGameOrigins: readonly string[];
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
    gameManifestsFile: data.GAME_MANIFESTS_FILE,
    trustedGameOrigins: data.TRUSTED_GAME_ORIGINS,
    reports: readReportSettings(data),
  };
}
