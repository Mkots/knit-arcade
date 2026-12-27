import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { pino } from "pino";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.ts";

const webOrigin = "http://localhost:3000";

function createTestApp(): ReturnType<typeof createApp> {
  return createApp({
    logger: pino({ level: "silent" }),
    webOrigin,
    probes: { database: () => Promise.resolve() },
    reportError: () => undefined,
    platform: { gatewayKeys: [], authenticate: (_context, next) => next(), routes: [] },
  });
}

// [test:engineering-foundation/fr-009#1]
describe("errors", () => {
  it("answers an unknown path with a code, a message and the ID of the request", async () => {
    const response = await createTestApp().request("/nowhere");
    expect(response.status).toBe(404);
    const { error } = errorEnvelopeSchema.parse(await response.json());
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("");
    expect(error.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("hides the details of an unexpected error", async () => {
    const app = createTestApp();
    app.get("/broken", () => {
      throw new Error("password=hunter2");
    });
    const response = await app.request("/broken");
    const body = await response.text();
    expect(response.status).toBe(500);
    expect(body).not.toContain("hunter2");
    const { error } = errorEnvelopeSchema.parse(JSON.parse(body));
    expect(error.code).toBe("internal_error");
    expect(error.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("gives each request an ID of its own, whatever the client sends", async () => {
    const app = createTestApp();
    const headers = { "x-request-id": "chosen-by-client" };
    const ids = await Promise.all(
      [1, 2].map(async () => {
        const response = await app.request("/nowhere", { headers });
        return response.headers.get("x-request-id");
      }),
    );
    expect(new Set([...ids, "chosen-by-client"]).size).toBe(3);
  });
});

describe("cross-origin access", () => {
  it.each([
    [webOrigin, webOrigin],
    ["https://evil.example", null],
  ])("answers %s with the allowed origin %s", async (origin, allowed) => {
    const response = await createTestApp().request("/health/live", { headers: { origin } });
    expect(response.headers.get("access-control-allow-origin")).toBe(allowed);
  });
});
