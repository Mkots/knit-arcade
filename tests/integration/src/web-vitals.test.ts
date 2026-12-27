import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";

import { createApp } from "@knit-arcade/api/app";
import { createLogger } from "@knit-arcade/api/logger";
import { createWebVitals, deleteOldCounts } from "@knit-arcade/api/web-vitals";
import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { createClock } from "@knit-arcade/properties";
import { ownServices } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const GATEWAY_KEY = randomUUID();
const TODAY = "2027-06-15";
const VISIT = {
  pageType: "lobby",
  device: "phone",
  metrics: [
    { name: "lcp", value: 1830 },
    { name: "cls", value: 0.02 },
  ],
};

const clock = createClock(new Date(`${TODAY}T23:59:59.000Z`));
let services: Awaited<ReturnType<typeof ownServices>>;
let database: Database;
let logs: string[];
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  services = await ownServices("web-vitals");
  database = createDatabase({ url: services.databaseUrl, onError: () => {} });
});
afterAll(async () => {
  await database.destroy();
  await services[Symbol.asyncDispose]();
});

function start(store: Database) {
  logs = [];
  const write = (chunk: Buffer, _encoding: string, done: () => void) => {
    logs.push(chunk.toString());
    done();
  };
  const logger = createLogger("debug", new Writable({ write }));
  return createApp({
    logger,
    webOrigin: "https://knit-arcade.example",
    probes: { database: () => Promise.resolve() },
    reportError: (error) => void logs.push(`reported ${String(error)}`),
    platform: {
      gatewayKeys: [GATEWAY_KEY],
      authenticate: () => Promise.reject(new Error("Somebody asked for the player")),
      anonymousRoutes: [createWebVitals({ database: store, clock, logger }).routes],
      routes: [],
    },
  });
}

beforeEach(async () => {
  await database.deleteFrom("platform.web_vital_count").execute();
  app = start(database);
});

const send = async (body: unknown, headers: Record<string, string> = {}) =>
  app.request("/v1/web-vitals", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-gateway-key": GATEWAY_KEY,
      "x-client-address": "192.0.2.1",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const readCode = async (response: Response) =>
  errorEnvelopeSchema.parse(await response.json()).error.code;

const deleteAfter = (days: number) =>
  deleteOldCounts(database, new Date(clock().getTime() + days * 24 * 3_600_000));

/** Every row as text, so that a further column would show up. */
async function readRows(): Promise<string[]> {
  const { rows } = await sql<{ content: string }>`
    select t::text as content from platform.web_vital_count t order by 1`.execute(database);
  return rows.map(({ content }) => content);
}

describe("A measured visit", () => {
  // [test:platform-quality/fr-015#1]
  it("is stored as counts without anything about the visitor, and is gone after 90 days", async () => {
    const visitor = {
      authorization: `Bearer ${"s".repeat(43)}`,
      cookie: "knit=cookie-secret",
      "user-agent": "Browser of Ada",
      referer: "https://knit-arcade.example/players/WarmOtter0042",
    };
    const talkative = { ...VISIT, nickname: "WarmOtter0042", url: "/players/WarmOtter0042" };
    const answer = await send(talkative, visitor);
    expect([answer.status, await answer.text()]).toEqual([204, ""]);
    expect((await send(VISIT)).status).toBe(204);
    expect(await readRows()).toEqual([
      `(${TODAY},lobby,phone,cls,1,2)`,
      `(${TODAY},lobby,phone,lcp,3,2)`,
    ]);
    expect(logs.join("")).not.toMatch(/WarmOtter|Ada|cookie-secret|ssss|192\.0\.2|1830|0\.02/);

    expect(await deleteAfter(90)).toBe(0);
    expect(await readRows()).toHaveLength(2);
    expect(await deleteAfter(91)).toBe(2);
    expect(await deleteAfter(91)).toBe(0);
    expect(await readRows()).toEqual([]);
  });

  it("counts in the range whose upper limit it does not exceed", async () => {
    const values = [
      ["lcp", 0, 0],
      ["lcp", 2500, 4],
      ["lcp", 2500.1, 5],
      ["lcp", 600_000, 10],
      ["inp", 200, 3],
      ["inp", 208, 4],
      ["cls", 0.1, 3],
      ["cls", 0.1001, 4],
      ["cls", 100, 8],
    ] as const;
    for (const [name, value] of values) {
      // oxlint-disable-next-line no-await-in-loop -- one visit after the other
      const { status } = await send({ ...VISIT, metrics: [{ name, value }] });
      expect(status).toBe(204);
    }
    expect(await readRows()).toEqual(
      values.map(([name, , range]) => `(${TODAY},lobby,phone,${name},${range},1)`).toSorted(),
    );
  });

  it("is counted completely if many arrive at the same time", async () => {
    const answers = await Promise.all(
      Array.from({ length: 50 }, (_, index) =>
        send({ ...VISIT, metrics: index % 2 ? VISIT.metrics : VISIT.metrics.toReversed() }),
      ),
    );
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([204]));
    expect(await readRows()).toEqual([
      `(${TODAY},lobby,phone,cls,1,50)`,
      `(${TODAY},lobby,phone,lcp,3,50)`,
    ]);
  });
});

describe("A message about a visit", () => {
  // [test:platform-quality/fr-014-rate#1]
  it("is refused if it is the 61st of its sender in a minute, and is not counted", async () => {
    for (let count = 1; count <= 60; count += 1) {
      // oxlint-disable-next-line no-await-in-loop -- in their order
      expect((await send(VISIT)).status).toBe(204);
    }
    const refused = await send(VISIT);
    expect([refused.status, await readCode(refused)]).toEqual([429, "rate_limited"]);
    expect((await readRows())[0]).toBe(`(${TODAY},lobby,phone,cls,1,60)`);

    // Before anything of it is read, and without an effect on others.
    expect((await send("no JSON")).status).toBe(429);
    expect((await send(VISIT, { "x-client-address": "192.0.2.2" })).status).toBe(204);
  });

  it.each([
    ["no JSON", "{"],
    ["an unknown type of page", { ...VISIT, pageType: "/players/WarmOtter0042" }],
    ["an unknown device", { ...VISIT, device: "fridge" }],
    ["no measure", { ...VISIT, metrics: [] }],
    ["an unknown measure", { ...VISIT, metrics: [{ name: "fcp", value: 1 }] }],
    ["a measure twice", { ...VISIT, metrics: [VISIT.metrics[0], VISIT.metrics[0]] }],
    ["a negative value", { ...VISIT, metrics: [{ name: "lcp", value: -1 }] }],
    ["a value that is too large", { ...VISIT, metrics: [{ name: "cls", value: 101 }] }],
    [
      "an endless value",
      '{"pageType":"lobby","device":"phone","metrics":[{"name":"lcp","value":1e999}]}',
    ],
    ["a text as value", { ...VISIT, metrics: [{ name: "lcp", value: "1830" }] }],
    ["more than 4 KB", { ...VISIT, more: "x".repeat(4096) }],
  ])("is refused with %s", async (_, body) => {
    const answer = await send(body);
    expect(answer.status).toBe(400);
    const text = await answer.text();
    expect(text).toContain('"invalid_request"');
    expect(text).not.toContain("WarmOtter");
    expect(await readRows()).toEqual([]);
  });

  it("may have exactly 4096 bytes", async () => {
    const rest = 4096 - JSON.stringify({ ...VISIT, more: "" }).length;
    expect((await send({ ...VISIT, more: "x".repeat(rest) })).status).toBe(204);
    expect((await send({ ...VISIT, more: "x".repeat(rest + 1) })).status).toBe(400);
  });

  it("is only accepted from the web application", async () => {
    expect((await send(VISIT, { "x-gateway-key": "wrong" })).status).toBe(404);
    expect(await readRows()).toEqual([]);
  });

  it("is answered within the time limit if the database does not come to an end", async () => {
    const { promise: isLocked, resolve: noticeLock } = Promise.withResolvers<void>();
    const { promise: isAnswered, resolve: release } = Promise.withResolvers<void>();
    const blocker = database.transaction().execute(async (tx) => {
      await sql`lock table platform.web_vital_count`.execute(tx);
      noticeLock();
      await isAnswered;
    });
    await isLocked;
    const answer = await send(VISIT);
    release();
    await blocker;
    expect([answer.status, await readCode(answer)]).toEqual([503, "unavailable"]);
  });

  it("is lost without a report if the database is down", async () => {
    const lost = createDatabase({ url: "postgres://nobody@127.0.0.1:1/none", onError: () => {} });
    app = start(lost);
    const answer = await send(VISIT);
    await lost.destroy();
    expect([answer.status, await readCode(answer)]).toEqual([503, "unavailable"]);
    expect(logs.join("")).not.toContain("reported");
  });
});
