import { createReportOptions, type ReportSettings } from "@knit-arcade/error-reports";
import {
  close,
  initWithoutDefaultIntegrations,
  linkedErrorsIntegration,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/node";

const CLOSE_TIMEOUT_MS = 500;

/** Reports errors that nobody handled, before the process ends. Returns what sends the last ones. */
export function startErrorReports(settings: ReportSettings | undefined): () => Promise<unknown> {
  if (settings === undefined) return () => Promise.resolve();
  initWithoutDefaultIntegrations({
    ...createReportOptions(settings),
    integrations: [
      linkedErrorsIntegration(),
      onUncaughtExceptionIntegration(),
      // Node.js ends the process, and so does this mode after the report.
      onUnhandledRejectionIntegration({ mode: "strict" }),
    ],
  });
  return () => close(CLOSE_TIMEOUT_MS);
}
