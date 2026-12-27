import type { VitalsMessage } from "@knit-arcade/contracts";
import { type CLSMetric, type INPMetric, type LCPMetric, onCLS, onINP, onLCP } from "web-vitals";

import { readPageSettings } from "../../page-settings.ts";
import { offeredLanguages, splitAddress } from "../language/languages.ts";
import { findPageType } from "./page-type.ts";

type Measure = VitalsMessage["metrics"][number];

const NAMES = { LCP: "lcp", INP: "inp", CLS: "cls" } as const satisfies Record<
  string,
  Measure["name"]
>;

/** Sends each measure of this document at most once, when the page is hidden. */
// [impl:platform-quality/fr-014#1]
export function collectVisit(pathname: string, device: VitalsMessage["device"]): void {
  const { path } = splitAddress(pathname, offeredLanguages(readPageSettings().testPages));
  const pageType = findPageType(path);
  if (pageType === undefined) return;

  const values = new Map<Measure["name"], number>();
  const sent = new Set<Measure["name"]>();
  const keep = ({ name, value, navigationType }: LCPMetric | INPMetric | CLSMetric): void => {
    // The browser showed the same document again from its memory, which is no new visit.
    if (navigationType !== "back-forward-cache") values.set(NAMES[name], value);
  };
  onLCP(keep);
  onINP(keep);
  onCLS(keep);

  // On the window and not while capturing, because the library reports its last values in listeners that come before.
  addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    const metrics = [...values]
      .filter(([name]) => !sent.has(name))
      .map(([name, value]) => ({ name, value }));
    if (metrics.length === 0) return;
    for (const { name } of metrics) sent.add(name);
    send({ pageType, device, metrics });
  });
}

/** Nobody waits for the answer, and a lost message is lost. */
function send(message: VitalsMessage): void {
  try {
    navigator.sendBeacon(
      "/api/v1/web-vitals",
      new Blob([JSON.stringify(message)], { type: "application/json" }),
    );
  } catch {
    // A browser may refuse it. The page goes on without it.
  }
}
