import { createServer, type Server } from "node:http";

import { SANDBOX, TRACKER } from "@knit-arcade/browser/addresses";
import { removeRegistry, resetRegistry } from "@knit-arcade/browser/registry";
import { expect, test } from "@playwright/test";

interface Report {
  /** The path has the number of the project. */
  readonly path: string | undefined;
  readonly body: string;
}

/** Stands for the error tracking, and keeps every report. */
let tracker: Server;
let reports: Report[];

test.beforeEach(async () => {
  reports = [];
  tracker = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const path = request.url?.replace(/\?.*$/, "");
      reports.push({ path, body: Buffer.concat(chunks).toString() });
      response.setHeader("access-control-allow-origin", "*").end("{}");
    });
  });
  await new Promise<void>((resolve) => {
    tracker.listen(Number(new URL(TRACKER).port), resolve);
  });
});

test.afterEach(async () => {
  tracker.closeAllConnections();
  await new Promise((resolve) => {
    tracker.close(resolve);
  });
});

const throwLater = (message: string): void => {
  setTimeout(() => {
    throw new Error(message);
  });
};

async function expectReport(path: string, message: string): Promise<string> {
  const find = () => reports.find(({ body }) => body.includes(message));
  await expect.poll(find).toMatchObject({ path });
  return find()?.body ?? "";
}

// [test:production-infrastructure/fr-016-browser#1]
test.describe("An unexpected error is reported to the project of its application", () => {
  test("from the browser, with the release and without the visitor", async ({ page, context }) => {
    await context.addCookies([
      { name: "session", value: "cookie-secret", url: "http://localhost" },
    ]);
    await page.goto("/?invitation=query-secret");
    await page.evaluate(throwLater, "Broken yarn of ada@example.com");
    const report = await expectReport("/api/1/envelope/", "Broken yarn");
    expect(report).toContain('"environment":"test"');
    expect(report).toContain('"release":"4f2a91c"');
    expect(report).not.toMatch(/(?:cookie|query)-secret|ada@example\.com/);
    expect(report).not.toContain('"auto"');
  });

  test("from the server, when it renders a page", async ({ page }) => {
    await removeRegistry();
    try {
      await page.goto("/play/sandbox");
      const report = await expectReport("/api/1/envelope/", "ENOENT");
      expect(report).toContain('"platform":"node"');
      expect(report).toContain('"release":"4f2a91c"');
    } finally {
      await resetRegistry();
    }
  });

  test("from the game sandbox", async ({ page }) => {
    // A deployment puts this file next to the page.
    const settings = {
      dsn: `${TRACKER.replace("//", "//sandbox@")}/3`,
      environment: "test",
      release: "81c0d7e",
    };
    await page.route(`${SANDBOX}/error-reports.json`, (route) => route.fulfill({ json: settings }));
    const isConfigured = page.waitForResponse(`${SANDBOX}/error-reports.json`);
    await page.goto(SANDBOX);
    await (await isConfigured).finished();
    await expect
      .poll(async () => {
        await page.evaluate(throwLater, "Dropped stitch");
        return reports.some(({ body }) => body.includes("Dropped stitch"));
      })
      .toBe(true);
    const report = await expectReport("/api/3/envelope/", "Dropped stitch");
    expect(report).toContain('"release":"81c0d7e"');
  });
});
