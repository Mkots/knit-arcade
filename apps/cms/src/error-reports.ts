import { createReportOptions, type ReportSettings } from "@knit-arcade/error-reports";
import {
  captureException,
  initWithoutDefaultIntegrations,
  linkedErrorsIntegration,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/node";
import { APIError } from "payload";

/** Without settings, nothing is ever reported. */
export function startErrorReports(settings: ReportSettings | undefined): void {
  if (settings === undefined) return;
  initWithoutDefaultIntegrations({
    ...createReportOptions(settings),
    integrations: [
      linkedErrorsIntegration(),
      onUncaughtExceptionIntegration(),
      // Node.js ends the process, and so does this mode after the report.
      onUnhandledRejectionIntegration({ mode: "strict" }),
    ],
  });
}

/** Reports a failure of the CMS that a person or the next round can only repeat. A refusal is none. */
export function reportFailure(error: unknown): void {
  const isRefusal = error instanceof APIError && error.status < 500;
  if (!isRefusal) captureException(error);
}
