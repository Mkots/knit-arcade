import { z } from "zod";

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
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
});

interface ApiConfig {
  readonly databaseUrl: string;
  readonly valkeyUrl: string;
  readonly port: number;
  readonly webOrigin: string;
  readonly logLevel: string;
}

/** Reads the settings, or throws an error that names every invalid one without its value. */
// [impl:engineering-foundation/fr-003#1]
export function readConfig(environment: Readonly<Record<string, string | undefined>>): ApiConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid configuration\n${z.prettifyError(parsed.error)}`);
  }
  const { data } = parsed;
  return {
    databaseUrl: data.DATABASE_URL,
    valkeyUrl: data.VALKEY_URL,
    port: data.API_PORT,
    webOrigin: data.WEB_ORIGIN,
    logLevel: data.LOG_LEVEL,
  };
}
