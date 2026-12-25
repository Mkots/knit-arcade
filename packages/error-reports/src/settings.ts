import { z } from "zod";

/** Where the reports of an application go, and what they say about its origin. Visitors may know all of it. */
export const reportSettingsSchema = z.object({
  /** The address of the project in the error tracking, with its public key. */
  dsn: z.url({ protocol: /^https?$/ }),
  environment: z.string().min(1),
  /** The commit that was built. */
  release: z.string().min(1),
});

export type ReportSettings = z.output<typeof reportSettingsSchema>;

/** The variables of a server. An empty or missing address turns the reports off. */
export const reportVariables = {
  SENTRY_DSN: z.union([z.literal(""), reportSettingsSchema.shape.dsn]).default(""),
  SENTRY_ENVIRONMENT: reportSettingsSchema.shape.environment.default("development"),
  RELEASE: reportSettingsSchema.shape.release.default("unknown"),
};

export function readReportSettings(variables: {
  readonly SENTRY_DSN: string;
  readonly SENTRY_ENVIRONMENT: string;
  readonly RELEASE: string;
}): ReportSettings | undefined {
  if (variables.SENTRY_DSN === "") return undefined;
  return {
    dsn: variables.SENTRY_DSN,
    environment: variables.SENTRY_ENVIRONMENT,
    release: variables.RELEASE,
  };
}
