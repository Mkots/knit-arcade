import { type VitalsMetric, vitalsReportSchema } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { reportVisits } from "@knit-arcade/jobs";
import { describeVisits } from "@knit-arcade/operations/web-vitals";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const NOW = new Date("2027-03-15T00:00:01.000Z");
const YESTERDAY = "2027-03-14";
const FIRST_DAY = "2027-02-15";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let database: Database;

beforeAll(async () => {
  postgres = await startPostgres("web-vitals-report");
  await migrate(postgres.getConnectionUri());
  database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
});
afterAll(async () => {
  await database.destroy();
  await postgres.stop();
});
beforeEach(() => database.deleteFrom("platform.web_vital_count").execute());

/** Asks with the program that the job has. */
async function query(statement: string): Promise<string> {
  const { exitCode, output } = await postgres.exec([
    "psql",
    postgres.getConnectionUri().replace(/@[^/]+/, "@localhost"),
    "--no-psqlrc",
    "--csv",
    "--tuples-only",
    `--command=${statement}`,
  ]);
  if (exitCode !== 0) throw new Error(output);
  return output;
}

/** Stores counts for the lobby on phones, by the position of their range. */
const store = (metric: VitalsMetric, counts: Readonly<Record<number, number>>, day = YESTERDAY) =>
  database
    .insertInto("platform.web_vital_count")
    .values(
      Object.entries(counts).map(([bucket, count]) => ({
        day,
        page_type: "lobby",
        device: "phone",
        metric,
        bucket: Number(bucket),
        count,
      })),
    )
    .execute();

async function readLine(metric: VitalsMetric) {
  const { lines } = await reportVisits(query, NOW);
  const line = lines.find(
    (candidate) =>
      candidate.pageType === "lobby" && candidate.device === "phone" && candidate.metric === metric,
  );
  return line && { count: line.count, range: line.range, verdict: line.verdict };
}

describe("The report about real visits", () => {
  // [test:platform-quality/fr-016#1]
  it("names the range of the 75th percentile, and is exact about the target", async () => {
    // 150 of 200 are exactly three quarters, and lie on both sides of the days that count.
    await store("lcp", { 1: 100, 4: 25 }, FIRST_DAY);
    await store("lcp", { 4: 25, 10: 50 });
    await store("inp", { 0: 149, 4: 51 });
    await store("cls", { 8: 1000 });
    expect(await readLine("lcp")).toEqual({
      count: 200,
      range: { above: 2000, upTo: 2500 },
      verdict: "met",
    });
    expect(await readLine("inp")).toEqual({
      count: 200,
      range: { above: 200, upTo: 300 },
      verdict: "missed",
    });
    expect(await readLine("cls")).toEqual({
      count: 1000,
      range: { above: 1, upTo: null },
      verdict: "missed",
    });
  });

  it("only counts the 28 complete days before today", async () => {
    await store("lcp", { 0: 1000 }, "2027-03-15");
    await store("lcp", { 0: 1000 }, "2027-02-14");
    await store("lcp", { 9: 200 }, FIRST_DAY);
    expect(await readLine("lcp")).toEqual({
      count: 200,
      range: { above: 7500, upTo: 10_000 },
      verdict: "missed",
    });
  });

  // [test:platform-quality/fr-016-few#1]
  it("gives no verdict about 199 values", async () => {
    await store("lcp", { 0: 199 });
    expect(await readLine("lcp")).toEqual({ count: 199, range: null, verdict: "not enough data" });
    await store("lcp", { 0: 1 }, FIRST_DAY);
    expect(await readLine("lcp")).toMatchObject({ count: 200, verdict: "met" });
  });

  it("has a line for each type of page, class of device and measure", async () => {
    await store("lcp", { 4: 200 });
    await store("cls", { 8: 200 });
    const report = await reportVisits(query, NOW);
    expect(vitalsReportSchema.parse(report)).toEqual(report);
    const [title, head, ...lines] = describeVisits(JSON.stringify(report));
    expect(title).toBe("Real visits from 2027-02-15 to 2027-03-14");
    expect(head).toMatch(/^Page +Device +Measure +Values +75th percentile +Target +Verdict$/);
    expect(lines).toHaveLength(6 * 2 * 3);
    expect(lines.slice(0, 4).map((line) => line.split(/ {2,}/))).toEqual([
      ["lobby", "phone", "LCP", "200", "2000 to 2500 ms", "2500 ms", "met"],
      ["lobby", "phone", "INP", "0", "-", "200 ms", "not enough data"],
      ["lobby", "phone", "CLS", "200", "above 1", "0.1", "missed"],
      ["lobby", "desktop", "LCP", "0", "-", "2500 ms", "not enough data"],
    ]);
  });
});
