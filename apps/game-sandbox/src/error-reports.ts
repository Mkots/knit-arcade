import { createReportOptions, reportSettingsSchema } from "@knit-arcade/error-reports";
import {
  dedupeIntegration,
  eventFiltersIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/browser";

/** A deployment puts this file next to the page. */
const SETTINGS = "/error-reports.json";

/** Reports errors of the game to a project of its own. The game works without it. */
export async function startErrorReports(): Promise<void> {
  try {
    const response = await fetch(SETTINGS);
    if (!response.headers.get("content-type")?.startsWith("application/json")) return;
    init({
      ...createReportOptions(reportSettingsSchema.parse(await response.json())),
      defaultIntegrations: false,
      integrations: [
        eventFiltersIntegration(),
        globalHandlersIntegration(),
        linkedErrorsIntegration(),
        dedupeIntegration(),
      ],
    });
  } catch (error) {
    console.warn("Errors are not reported", error);
  }
}
