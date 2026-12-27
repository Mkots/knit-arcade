import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import { startErrorReports } from "./error-reports.ts";

/** A new value each time, so nothing in this file looks like a credential. */
const PASSWORD = randomUUID();
type Reports = ReturnType<typeof startErrorReports>;

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- the reports end before their receiver
    await cleanup();
  }
});

/** Stands for the error tracking, and keeps everything that it receives. */
async function startTracker(): Promise<{ dsn: string; received: string[] }> {
  const received: string[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push(JSON.stringify(request.headers) + Buffer.concat(chunks).toString());
      response.end("{}");
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  cleanups.push(() => new Promise((resolve) => server.close(resolve)));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the server listens on a port
  const { port } = server.address() as AddressInfo;
  return { dsn: `http://publickey@127.0.0.1:${port}/2`, received };
}

function start(dsn: string | undefined): Reports {
  const reports = startErrorReports(
    dsn === undefined ? undefined : { dsn, environment: "production", release: "4f2a91c" },
  );
  cleanups.push(reports.close);
  return reports;
}

function createBrokenApp({ report }: Reports) {
  const app = createApp({
    platform: { gatewayKeys: [], authenticate: (_context, next) => next(), routes: [] },
    logger: pino({ level: "silent" }),
    webOrigin: "http://localhost:3000",
    probes: { database: () => Promise.resolve() },
    reportError: report,
  });
  app.post("/broken", async (context) => {
    const { player } = await context.req.json<{ player: string }>();
    throw new Error(`No wallet for ${player} with token=${context.req.header("authorization")}`, {
      cause: new Error(`connect postgres://knit_api:${PASSWORD}@10.87.10.2:5432 failed`),
    });
  });
  return app;
}

const request = {
  method: "POST",
  headers: {
    authorization: "Bearer bearer-secret",
    cookie: "session=cookie-secret",
    "x-forwarded-for": "203.0.113.7",
  },
  body: JSON.stringify({ player: "ada@example.com", note: "body-secret" }),
};

describe("error reports", () => {
  // [test:production-infrastructure/fr-016#1]
  it("say what failed, where, and in which release", async () => {
    const { dsn, received } = await startTracker();
    const reports = start(dsn);
    const response = await createBrokenApp(reports).request("/broken", request);
    await reports.close();
    expect(response.status).toBe(500);
    expect(received).toHaveLength(1);
    const [report = ""] = received;
    expect(report).toContain("No wallet for");
    expect(report).toContain('"environment":"production"');
    expect(report).toContain('"release":"4f2a91c"');
    expect(report).toContain("error-reports.test.ts");
    expect(report).toContain(response.headers.get("x-request-id"));
  });

  // [test:production-infrastructure/fr-017#1]
  it("have no cookies, tokens, bodies, credentials or addresses of players", async () => {
    const { dsn, received } = await startTracker();
    const reports = start(dsn);
    await createBrokenApp(reports).request("/broken?invitation=query-secret", request);
    await reports.close();
    expect(received).toHaveLength(1);
    const [report = ""] = received;
    // The cause is there, so its absence does not explain the result.
    expect(report).toContain("connect postgres://");
    expect(report).not.toMatch(/(?:bearer|cookie|body|query)-secret/);
    expect(report).not.toContain(PASSWORD);
    expect(report).not.toContain("ada@example.com");
    expect(report).not.toContain("203.0.113.7");
    expect(report).not.toContain('"request":');
    expect(report).not.toContain("auto");
  });

  // [test:production-infrastructure/fr-018#1]
  it.each([
    ["is unavailable", "http://publickey@127.0.0.1:1/2"],
    ["is not configured", undefined],
  ])("are optional: the API answers as usual while the error tracking %s", async (_, dsn) => {
    const reports = start(dsn);
    const app = createBrokenApp(reports);
    const startedAt = performance.now();
    const broken = await app.request("/broken", request);
    const alive = await app.request("/health/live");
    expect(performance.now() - startedAt).toBeLessThan(1000);
    expect(broken.status).toBe(500);
    expect(alive.status).toBe(200);
    await expect(reports.close()).resolves.not.toThrow();
  });

  it("do not make the API wait for an error tracking that never answers", async () => {
    const server = createServer(() => {});
    await new Promise<void>((resolve) => void server.listen(0, "127.0.0.1", resolve));
    cleanups.push(async () => {
      server.closeAllConnections();
      server.close();
    });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the server listens on a port
    const { port } = server.address() as AddressInfo;
    const app = createBrokenApp(start(`http://publickey@127.0.0.1:${port}/2`));
    const startedAt = performance.now();
    expect((await app.request("/broken", request)).status).toBe(500);
    expect((await app.request("/health/live")).status).toBe(200);
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });
});
