import {
  DEVICES,
  PAGE_TYPES,
  VITALS_METRICS,
  VITALS_SCALES,
  type VitalsMetric,
  type VitalsReport,
} from "@knit-arcade/contracts";

const DAY_MS = 24 * 60 * 60_000;
const DAYS = 28;
const ENOUGH = 200;

type Line = VitalsReport["lines"][number];

/** What the 28 complete days before today say about real visits. `query` returns the rows of a statement as CSV. */
// [impl:platform-quality/fr-016#1]
export async function reportVisits(
  query: (sql: string) => Promise<string>,
  now: Date,
): Promise<VitalsReport> {
  const toDay = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * DAY_MS).toISOString().slice(0, 10);
  const [firstDay, lastDay] = [toDay(DAYS), toDay(1)];
  const rows = await query(
    `select page_type, device, metric, bucket, sum(count) from platform.web_vital_count
     where day between '${firstDay}' and '${lastDay}' group by 1, 2, 3, 4`,
  );
  const counts = new Map(
    rows
      .split("\n")
      .filter(Boolean)
      .map((row) => {
        const end = row.lastIndexOf(",");
        return [row.slice(0, end), Number(row.slice(end + 1))];
      }),
  );
  const lines = PAGE_TYPES.flatMap((pageType) =>
    DEVICES.flatMap((device) =>
      VITALS_METRICS.map((metric) => {
        // One more than the limits, for the values above all of them.
        const ranges = Array.from(
          { length: VITALS_SCALES[metric].limits.length + 1 },
          (_, bucket) => counts.get(`${pageType},${device},${metric},${bucket}`) ?? 0,
        );
        const { count, range, verdict } = judge(metric, ranges);
        return { pageType, device, metric, count, range, verdict };
      }),
    ),
  );
  return { firstDay, lastDay, lines };
}

function judge(
  metric: VitalsMetric,
  ranges: readonly number[],
): Pick<Line, "count" | "range" | "verdict"> {
  const { limits, target } = VITALS_SCALES[metric];
  const count = ranges.reduce((sum, inRange) => sum + inRange, 0);
  if (count < ENOUGH) return { count, range: null, verdict: "not enough data" };
  let sum = 0;
  const position = ranges.findIndex((inRange) => {
    sum += inRange;
    // Three quarters, without a fraction.
    return sum * 4 >= count * 3;
  });
  const upTo = limits[position] ?? null;
  return {
    count,
    range: { above: limits[position - 1] ?? 0, upTo },
    // The target is the limit of a range, so the range decides exactly.
    verdict: upTo !== null && upTo <= target ? "met" : "missed",
  };
}
