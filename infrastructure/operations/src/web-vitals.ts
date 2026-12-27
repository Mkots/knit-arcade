import { VITALS_SCALES, type VitalsReport, vitalsReportSchema } from "@knit-arcade/contracts";

const HEAD = ["Page", "Device", "Measure", "Values", "75th percentile", "Target", "Verdict"];

type Line = VitalsReport["lines"][number];

/** Turns the answer of the job into a table with a line for each type of page, class of device and measure. */
export function describeVisits(output: string): string[] {
  const { firstDay, lastDay, lines } = vitalsReportSchema.parse(JSON.parse(output));
  const rows = [HEAD, ...lines.map(describeLine)];
  const widths = HEAD.map((_, column) => Math.max(...rows.map((row) => row[column]?.length ?? 0)));
  return [
    `Real visits from ${firstDay} to ${lastDay}`,
    ...rows.map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join("  ")
        .trimEnd(),
    ),
  ];
}

function describeLine({ pageType, device, metric, count, range, verdict }: Line): string[] {
  const unit = metric === "cls" ? "" : " ms";
  const target = `${VITALS_SCALES[metric].target}${unit}`;
  return [
    pageType,
    device,
    metric.toUpperCase(),
    String(count),
    describeRange(range, unit),
    target,
    verdict,
  ];
}

function describeRange(range: Line["range"], unit: string): string {
  if (range === null) return "-";
  const { above, upTo } = range;
  return upTo === null ? `above ${above}${unit}` : `${above} to ${upTo}${unit}`;
}
