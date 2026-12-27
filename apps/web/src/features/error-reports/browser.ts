import type { ReportSettings } from "@knit-arcade/error-reports";

import type * as sdkModule from "./sdk.ts";

type Sdk = typeof sdkModule;
type Report = (sdk: Sdk) => void;

const NAME = "error-reports";

/** Hands the settings to the browser with the page, so that they are there before the application starts. */
export function describeSettings(
  settings: ReportSettings | undefined,
): { name: string; content: string }[] {
  return settings === undefined ? [] : [{ name: NAME, content: JSON.stringify(settings) }];
}

/** Takes a report. Without settings in the page, nothing is reported. */
let send: (report: Report) => void = () => {};

/**
 * Reports errors in the browser. No visitor waits for the SDK: it is loaded after the page, or at the first error. What
 * happens before that is kept for it.
 */
export function startBrowserReports(page: Document): void {
  const settings = page.querySelector<HTMLMetaElement>(`meta[name="${NAME}"]`)?.content;
  if (settings === undefined) return;
  const waiting: Report[] = [];
  const listening = new AbortController();
  let isLoading = false;

  const load = async (): Promise<void> => {
    if (isLoading) return;
    isLoading = true;
    try {
      const sdk = await import("./sdk.ts");
      listening.abort();
      sdk.startSdk(settings);
      send = (report) => report(sdk);
      for (const report of waiting.splice(0)) report(sdk);
    } catch {
      // Without the SDK there is nobody to tell. The page works on, and another failure must not follow from this one.
      listening.abort();
      send = () => {};
    }
  };

  send = (report) => {
    waiting.push(report);
    void load();
  };
  const { signal } = listening;
  const noticeUncaught = (error: unknown): void =>
    send(({ captureException }) =>
      captureException(error, { mechanism: { type: "uncaught", handled: false } }),
    );
  addEventListener("error", ({ error, message }) => noticeUncaught(error ?? message), { signal });
  addEventListener("unhandledrejection", ({ reason }) => noticeUncaught(reason), { signal });
  if (page.readyState === "complete") void load();
  else addEventListener("load", () => void load(), { signal });
}

export function reportError(error: unknown): void {
  send(({ captureException }) => captureException(error));
}

export function reportWarning(message: string): void {
  send(({ captureMessage }) => captureMessage(message, "warning"));
}
