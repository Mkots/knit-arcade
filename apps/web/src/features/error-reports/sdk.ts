import { createReportOptions, reportSettingsSchema } from "@knit-arcade/error-reports";
import {
  dedupeIntegration,
  eventFiltersIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/react";

export { captureException, captureMessage } from "@sentry/react";

/** From here on, the SDK notices by itself what nobody catches. */
export function startSdk(settings: string): void {
  init({
    ...createReportOptions(reportSettingsSchema.parse(JSON.parse(settings))),
    defaultIntegrations: false,
    integrations: [
      eventFiltersIntegration(),
      globalHandlersIntegration(),
      linkedErrorsIntegration(),
      dedupeIntegration(),
    ],
  });
}
