import { z } from "zod";

/** The types of pages that share a budget. Every page belongs to exactly one, see `page-type.ts` of the web application. */
export const PAGE_TYPES = ["lobby", "game", "player", "tournament", "editorial", "play"] as const;
export const DEVICES = ["phone", "desktop"] as const;
export const VITALS_METRICS = ["lcp", "inp", "cls"] as const;

export type VitalsMetric = (typeof VITALS_METRICS)[number];

interface Scale {
  /** The largest value that can be sent. */
  readonly maximum: number;
  /** The upper limits of the ranges, each included in its range. The last range is above all of them. */
  readonly limits: readonly number[];
  /** One of the limits, so it is exact whether a value meets it. */
  readonly target: number;
}

/**
 * How each measure is counted: `lcp` and `inp` in milliseconds, `cls` without a unit. Old counts cannot be converted, so another
 * limit needs another version of the contract.
 */
export const VITALS_SCALES: Readonly<Record<VitalsMetric, Scale>> = {
  lcp: {
    maximum: 600_000,
    limits: [500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10_000],
    target: 2500,
  },
  inp: {
    maximum: 600_000,
    limits: [50, 100, 150, 200, 300, 400, 500, 750, 1000],
    target: 200,
  },
  cls: { maximum: 100, limits: [0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.5, 1], target: 0.1 },
};

/** The position of the range that contains a value. */
export function findRange(metric: VitalsMetric, value: number): number {
  const { limits } = VITALS_SCALES[metric];
  const range = limits.findIndex((limit) => value <= limit);
  return range === -1 ? limits.length : range;
}

/** What a page sends about one visit. */
export const vitalsMessageSchema = z.object({
  pageType: z.enum(PAGE_TYPES),
  device: z.enum(DEVICES),
  metrics: z
    .array(
      z
        .object({ name: z.enum(VITALS_METRICS), value: z.number().min(0) })
        .refine(
          ({ name, value }) => value <= VITALS_SCALES[name].maximum,
          "The value is too large",
        ),
    )
    .min(1)
    .refine(
      (metrics) => new Set(metrics.map(({ name }) => name)).size === metrics.length,
      "A measure stands twice",
    ),
});

/** What the operator reads about the last complete days. */
export const vitalsReportSchema = z.object({
  firstDay: z.iso.date(),
  lastDay: z.iso.date(),
  lines: z.array(
    z.object({
      pageType: z.enum(PAGE_TYPES),
      device: z.enum(DEVICES),
      metric: z.enum(VITALS_METRICS),
      count: z.int().min(0),
      /** The range with the 75th percentile: above the first number and up to the second one. Null without enough data. */
      range: z.object({ above: z.number(), upTo: z.number().nullable() }).nullable(),
      verdict: z.enum(["met", "missed", "not enough data"]),
    }),
  ),
});

export type VitalsMessage = z.infer<typeof vitalsMessageSchema>;
export type VitalsReport = z.infer<typeof vitalsReportSchema>;
