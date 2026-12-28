import {
  readReportSettings,
  type ReportSettings,
  reportVariables,
} from "@knit-arcade/error-reports";
import { z } from "zod";

import { importProofKey, type ProofKey } from "./platform/proof.ts";

const environmentSchema = z.object({
  CMS_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CMS_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((value) => URL.parse(value)?.origin === value, "Must be an origin without a path"),
  CMS_SECRET: z.string().min(32),
  INTERNAL_API_URL: z.url({ protocol: /^https?$/ }),
  ADMIN_PROOF_KEY_ID: z.string().regex(/^[\w-]{1,40}$/),
  ADMIN_PROOF_PRIVATE_KEY: z.string().regex(/^[\da-f]{64}$/, "Must be 64 hexadecimal digits"),
  ASSETS_ENDPOINT: z.url({ protocol: /^https?$/ }),
  ASSETS_BUCKET: z.string().min(1),
  ASSETS_ACCESS_KEY: z.string().min(1),
  ASSETS_SECRET_KEY: z.string().min(1),
  MEDIA_PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, "")),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  ...reportVariables,
});

export interface CmsSettings {
  readonly databaseUrl: string;
  /** The address of the CMS. Only its own pages may send requests that change something. */
  readonly origin: string;
  /** Signs the sign-in of administrators. */
  readonly secret: string;
  readonly platform: { readonly url: string; readonly key: ProofKey };
  readonly storage: {
    readonly endpoint: string;
    readonly bucket: string;
    readonly accessKey: string;
    readonly secretKey: string;
  };
  /** The address in front of the path of a picture, for everybody. */
  readonly mediaUrl: string;
  readonly logLevel: string;
  readonly reports: ReportSettings | undefined;
}

/** Reads the settings, or throws an error that names every invalid one without its value. */
export function readSettings(
  environment: Readonly<Record<string, string | undefined>>,
): CmsSettings {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) throw new Error(`Invalid configuration\n${z.prettifyError(parsed.error)}`);
  const { data } = parsed;
  return {
    databaseUrl: data.CMS_DATABASE_URL,
    origin: data.CMS_ORIGIN,
    secret: data.CMS_SECRET,
    platform: {
      url: data.INTERNAL_API_URL,
      key: importProofKey(data.ADMIN_PROOF_KEY_ID, data.ADMIN_PROOF_PRIVATE_KEY),
    },
    storage: {
      endpoint: data.ASSETS_ENDPOINT,
      bucket: data.ASSETS_BUCKET,
      accessKey: data.ASSETS_ACCESS_KEY,
      secretKey: data.ASSETS_SECRET_KEY,
    },
    mediaUrl: data.MEDIA_PUBLIC_URL,
    logLevel: data.LOG_LEVEL,
    reports: readReportSettings(data),
  };
}
