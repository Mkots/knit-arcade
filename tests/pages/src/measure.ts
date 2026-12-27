import lighthouse, { desktopConfig } from "lighthouse";
import { z } from "zod";

import { BROWSER_PORT } from "./addresses.ts";
import type { Device } from "./budgets.ts";
import type { PageRun } from "./verdict.ts";

const audit = z.object({ numericValue: z.number() });
const category = z.object({ score: z.number() }).transform(({ score }) => Math.round(score * 100));

/** The part of the report that has a budget. A page that did not load has no numbers, and fails here. */
const reportSchema = z.object({
  finalDisplayedUrl: z.string(),
  audits: z.object({
    "largest-contentful-paint": audit,
    "total-blocking-time": audit,
    "cumulative-layout-shift": audit,
    "total-byte-weight": audit,
  }),
  categories: z.object({
    performance: category,
    accessibility: category,
    "best-practices": category,
    seo: category,
  }),
});

interface Visit {
  readonly url: string;
  readonly device: Device;
  /** Only for the pages of a signed-in player. */
  readonly cookie?: string;
}

/** Visits a page once, with an empty cache and the simulated network and processor of the device. */
export async function visitPage({ url, device, cookie }: Visit): Promise<PageRun> {
  const result = await lighthouse(
    url,
    {
      port: BROWSER_PORT,
      logLevel: "error",
      ...(cookie !== undefined && { extraHeaders: { Cookie: cookie } }),
    },
    // Without a configuration, Lighthouse visits as a phone.
    device === "desktop" ? desktopConfig : undefined,
  );
  if (result === undefined) throw new Error(`Lighthouse has no report about ${url}`);
  const { finalDisplayedUrl, audits, categories } = reportSchema.parse(result.lhr);
  if (new URL(finalDisplayedUrl).pathname !== new URL(url).pathname) {
    throw new Error(`${url} led to ${finalDisplayedUrl}, so it was not measured`);
  }
  return {
    paint: Math.round(audits["largest-contentful-paint"].numericValue),
    blocking: Math.round(audits["total-blocking-time"].numericValue),
    shift: audits["cumulative-layout-shift"].numericValue,
    transfer: audits["total-byte-weight"].numericValue,
    performance: categories.performance,
    accessibility: categories.accessibility,
    bestPractices: categories["best-practices"],
    searchEngines: categories.seo,
  };
}
