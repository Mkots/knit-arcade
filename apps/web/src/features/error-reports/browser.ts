import {
  createReportOptions,
  type ReportSettings,
  reportSettingsSchema,
} from "@knit-arcade/error-reports";
import {
  dedupeIntegration,
  eventFiltersIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/react";

const NAME = "error-reports";

/** Hands the settings to the browser with the page, so that they are there before the application starts. */
export function describeSettings(
  settings: ReportSettings | undefined,
): { name: string; content: string }[] {
  return settings === undefined ? [] : [{ name: NAME, content: JSON.stringify(settings) }];
}

/** Reports errors in the browser. Without settings in the page, nothing is reported. */
export function startBrowserReports(page: Document): void {
  const content = page.querySelector<HTMLMetaElement>(`meta[name="${NAME}"]`)?.content;
  if (content === undefined) return;
  init({
    ...createReportOptions(reportSettingsSchema.parse(JSON.parse(content))),
    defaultIntegrations: false,
    integrations: [
      eventFiltersIntegration(),
      globalHandlersIntegration(),
      linkedErrorsIntegration(),
      dedupeIntegration(),
    ],
  });
}
