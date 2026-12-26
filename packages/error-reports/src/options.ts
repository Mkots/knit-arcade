import type { ErrorEvent, Exception, Options, StackFrame } from "@sentry/core";

import { redact } from "./redact.ts";
import type { ReportSettings } from "./settings.ts";

type ReportOptions = Pick<
  Options,
  "beforeSend" | "dataCollection" | "maxBreadcrumbs" | "sendClientReports"
> &
  ReportSettings;

/** The options that every SDK of Sentry gets here: errors only, and nothing about the visitor. */
export function createReportOptions(settings: ReportSettings): ReportOptions {
  return {
    ...settings,
    maxBreadcrumbs: 0,
    sendClientReports: false,
    // The error tracking would add the address of the sender otherwise.
    dataCollection: { userInfo: false },
    beforeSend: removeSensitiveData,
  };
}

/**
 * Builds the report again from what it may contain. A list of what to remove would miss what a new version of the SDK
 * adds, such as requests, users, variables or previous events.
 */
// [impl:production-infrastructure/fr-017#1]
function removeSensitiveData(event: ErrorEvent): ErrorEvent {
  const requestId = event.tags?.["requestId"];
  return {
    type: undefined,
    ...pick(event, ["event_id", "timestamp", "platform", "level", "release", "environment"]),
    // Leads from a file of the build to its source map.
    ...pick(event, ["debug_meta"]),
    ...(requestId !== undefined && { tags: { requestId } }),
    ...(event.message !== undefined && { message: redact(event.message) }),
    exception: { values: (event.exception?.values ?? []).map(cleanException) },
  };
}

function cleanException({ type, value = "", mechanism, stacktrace }: Exception): Exception {
  return {
    ...(type !== undefined && { type }),
    value: redact(value),
    ...(mechanism !== undefined && {
      mechanism: { type: mechanism.type, ...pick(mechanism, ["handled"]) },
    }),
    // Without the values of variables, and without lines of code.
    stacktrace: { frames: (stacktrace?.frames ?? []).map(cleanFrame) },
  };
}

function cleanFrame({ filename = "", ...frame }: StackFrame): StackFrame {
  return {
    filename: filename.replace(/[?#].*$/, ""),
    ...pick(frame, ["function", "lineno", "colno", "in_app"]),
  };
}

function pick<Source extends object, Key extends keyof Source>(
  source: Source,
  keys: readonly Key[],
): Partial<Pick<Source, Key>> {
  const result: Partial<Pick<Source, Key>> = {};
  for (const key of keys) if (source[key] !== undefined) result[key] = source[key];
  return result;
}
