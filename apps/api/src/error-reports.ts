import { createReportOptions, type ReportSettings } from "@knit-arcade/error-reports";
import {
  captureException,
  close,
  initWithoutDefaultIntegrations,
  linkedErrorsIntegration,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/node";

interface ErrorReports {
  /** Never waits and never fails, whatever happens to the error tracking. */
  readonly report: (error: unknown, requestId: string) => void;
  /** Gives the reports that are on their way a moment. */
  readonly close: () => Promise<unknown>;
}

const CLOSE_TIMEOUT_MS = 2000;

/** Without settings, nothing is reported. */
// [impl:production-infrastructure/fr-016#1]
// [impl:production-infrastructure/fr-018#1]
export function startErrorReports(settings: ReportSettings | undefined): ErrorReports {
  if (settings === undefined) return { report: () => undefined, close: () => Promise.resolve() };
  initWithoutDefaultIntegrations({
    ...createReportOptions(settings),
    integrations: [
      linkedErrorsIntegration(),
      onUncaughtExceptionIntegration(),
      // Node.js ends the process, and so does this mode after the report.
      onUnhandledRejectionIntegration({ mode: "strict" }),
    ],
  });
  return {
    report: (error, requestId) => {
      captureException(error, { tags: { requestId } });
    },
    close: () => close(CLOSE_TIMEOUT_MS),
  };
}
