import { createReportOptions, type ReportSettings } from "@knit-arcade/error-reports";
import {
  captureConsoleIntegration,
  initWithoutDefaultIntegrations,
  linkedErrorsIntegration,
  onUncaughtExceptionIntegration,
  onUnhandledRejectionIntegration,
} from "@sentry/node";

/** Reports errors of the rendering. Without settings, nothing is reported. */
export function startServerReports(settings: ReportSettings | undefined): void {
  if (settings === undefined) return;
  initWithoutDefaultIntegrations({
    ...createReportOptions(settings),
    integrations: [
      // React and TanStack Start handle errors of the rendering themselves, and write them to the console.
      captureConsoleIntegration({ levels: ["error"] }),
      linkedErrorsIntegration(),
      onUncaughtExceptionIntegration(),
      onUnhandledRejectionIntegration({ mode: "strict" }),
    ],
  });
}
