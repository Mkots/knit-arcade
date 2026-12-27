import { once } from "node:events";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";

import { errorEnvelopeSchema } from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { forward, type GatewaySettings, readClientAddress } from "./forward.server.ts";

const ORIGIN = "https://knit-arcade.win";
const TOKEN = "3q2-7wAAexampleexampleexampleexampleexample";
const COOKIE = `theme=dark; __Host-knit_session=${TOKEN}`;

interface Received {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: string;
}

/** Plays the Platform API: it keeps what it gets, and answers what the test wants. */
let api: Server;
let settings: GatewaySettings;
let received: Received[];
let answer: { status: number; headers: Record<string, string>; body: string } | "nothing";

beforeAll(async () => {
  api = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const { method, url, headers } = request;
      received.push({ method, url, headers, body: Buffer.concat(chunks).toString() });
      if (answer === "nothing") return;
      response.writeHead(answer.status, answer.headers).end(answer.body);
    });
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  const address = api.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  settings = {
    apiInternalUrl: `http://127.0.0.1:${address.port}`,
    gatewayKey: "k".repeat(32),
    webOrigin: ORIGIN,
  };
});

beforeEach(() => {
  received = [];
  answer = { status: 200, headers: { "content-type": "application/json" }, body: "{}" };
});

afterAll(async () => {
  api.closeAllConnections();
  api.close();
  await once(api, "close");
});

function send(path: string, init: RequestInit = {}, address = "203.0.113.7"): Promise<Response> {
  return forward(new Request(`${ORIGIN}${path}`, init), address, settings);
}

const readCode = async (response: Response) =>
  errorEnvelopeSchema.parse(await response.json()).error.code;

// [test:player-identity/fr-008#1]
describe("A request of a page", () => {
  it("reaches the platform with the identity of the player, and with nothing that it made up", async () => {
    const response = await send("/api/v1/wallet/transactions?after=a%2Fb", {
      method: "POST",
      headers: {
        origin: ORIGIN,
        cookie: COOKIE,
        accept: "application/json",
        "content-type": "application/json",
        "idempotency-key": "0199d2b0-8888-7000-8000-000000000008",
        authorization: "Bearer stolen",
        "x-gateway-key": "guessed",
        "x-client-address": "198.51.100.1",
        "x-forwarded-for": "198.51.100.1",
        "x-preview-token": "guessed",
      },
      body: '{"amount":1}',
    });
    expect(response.status).toBe(200);
    expect(received).toHaveLength(1);
    const [{ method, url, headers, body } = expect.fail()] = received;
    expect({ method, url, body }).toEqual({
      method: "POST",
      url: "/v1/wallet/transactions?after=a%2Fb",
      body: '{"amount":1}',
    });
    expect(headers).toMatchObject({
      authorization: `Bearer ${TOKEN}`,
      "x-gateway-key": settings.gatewayKey,
      "x-client-address": "203.0.113.7",
      accept: "application/json",
      "content-type": "application/json",
      "idempotency-key": "0199d2b0-8888-7000-8000-000000000008",
    });
    for (const name of ["cookie", "origin", "x-forwarded-for", "x-preview-token"]) {
      expect(headers).not.toHaveProperty(name);
    }
  });

  it("is one of a guest without the cookie, and with one that is no proof", async () => {
    const values = ["", "short", `${TOKEN}x`, `${TOKEN.slice(1)}!`];
    const cookies = values.map((value) => `__Host-knit_session=${value}`);
    await send("/api/v1/account");
    await Promise.all(
      [...cookies, `knit_session=${TOKEN}`].map((cookie) =>
        send("/api/v1/account", { headers: { cookie } }),
      ),
    );
    expect(received).toHaveLength(6);
    for (const { headers } of received) expect(headers).not.toHaveProperty("authorization");
  });

  it.each([
    "/api/internal/v1/admin",
    "/api/health/ready",
    "/api/v1",
    "/api/v1/",
    "/api/v10/account",
    "/api/v1/../internal/v1/admin",
    "/api/v1/%2e%2e/internal/v1/admin",
    "/api/v1/account/%2E%2E/%2E%2E/internal",
    "/api/v1/..%2finternal/v1/admin",
    "/api/v1/..%5cinternal",
    "/api/v1//internal",
    "/api/v1/account/",
    "/api/v1/account%",
    "/api/v1/account;x",
  ])("finds nothing at %s", async (path) => {
    const response = await send(path);
    expect(response.status).toBe(404);
    expect(await readCode(response)).toBe("not_found");
    expect(received).toEqual([]);
  });

  it("is refused with another method or a body of more than 128 KB", async () => {
    const options = await send("/api/v1/account", { method: "OPTIONS" });
    expect(options.status).toBe(405);
    expect(await readCode(options)).toBe("invalid_request");

    const post = (size: number, isStreamed: boolean) => {
      const body = "s".repeat(size);
      return send("/api/v1/account", {
        method: "POST",
        headers: { origin: ORIGIN },
        body: isStreamed ? new Blob([body]).stream() : body,
        ...(isStreamed && { duplex: "half" }),
      });
    };
    const refused = await Promise.all([true, false].map((way) => post(128 * 1024 + 1, way)));
    expect(refused.map(({ status }) => status)).toEqual([413, 413]);
    expect(await Promise.all(refused.map(readCode))).toEqual([
      "invalid_request",
      "invalid_request",
    ]);
    expect(received).toEqual([]);
    expect((await post(128 * 1024, true)).status).toBe(200);
    expect(received[0]?.body).toHaveLength(128 * 1024);
  });
});

// [test:player-identity/fr-008-origin#1]
describe("A request that changes something", () => {
  it.each([
    ["http instead of https", "http://knit-arcade.win"],
    ["a game", "https://sandbox.knit-arcade.win"],
    ["another port", "https://knit-arcade.win:8443"],
    ["a longer name", "https://knit-arcade.win.evil.example"],
    ["other letters", "https://Knit-Arcade.win"],
    ["an opaque origin", "null"],
    ["no origin", undefined],
  ])("is refused from %s before the platform hears of it", async (_name, origin) => {
    const headers = { cookie: COOKIE, ...(origin !== undefined && { origin }) };
    const responses = await Promise.all(
      ["POST", "PUT", "PATCH", "DELETE"].map((method) =>
        send("/api/v1/auth/sign-out", { method, headers }),
      ),
    );
    expect(responses.map(({ status }) => status)).toEqual([403, 403, 403, 403]);
    expect(new Set(await Promise.all(responses.map(readCode)))).toEqual(new Set(["forbidden"]));
    // The player stays signed in.
    expect(responses.some((response) => response.headers.has("set-cookie"))).toBe(false);
    expect(received).toEqual([]);
  });

  it("is passed on from the platform itself", async () => {
    await send("/api/v1/auth/sign-out", { method: "POST", headers: { origin: ORIGIN } });
    expect(received).toHaveLength(1);
  });
});

describe("The answer", () => {
  const attributes = "Path=/; Secure; HttpOnly; SameSite=Lax";

  it("has the status, the body and the headers that a page needs, and is never stored", async () => {
    answer = {
      status: 429,
      headers: {
        "content-type": "application/json",
        "retry-after": "60",
        "x-request-id": "0197a0b4",
        "idempotent-replay": "true",
        "cache-control": "public, max-age=60",
        "set-cookie": "planted=1",
        server: "internal",
      },
      body: '{"error":{}}',
    };
    const response = await send("/api/v1/account");
    expect(response.status).toBe(429);
    expect(await response.text()).toBe('{"error":{}}');
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "application/json",
      "retry-after": "60",
      "x-request-id": "0197a0b4",
      "idempotent-replay": "true",
      "cache-control": "private, no-store",
    });
  });

  it("turns the start of a session into a cookie that only the platform gets", async () => {
    answer = { status: 200, headers: { "x-session-start": TOKEN }, body: "{}" };
    const { headers } = await send("/api/v1/account");
    expect(headers.getSetCookie()).toEqual([
      `__Host-knit_session=${TOKEN}; ${attributes}; Max-Age=7776000`,
    ]);
    expect(headers.has("x-session-start")).toBe(false);
  });

  it("turns the end of a session into the removal of the cookie", async () => {
    answer = { status: 204, headers: { "x-session-end": "1" }, body: "" };
    const { headers } = await send("/api/v1/account");
    expect(headers.getSetCookie()).toEqual([`__Host-knit_session=; ${attributes}; Max-Age=0`]);
    expect(headers.has("x-session-end")).toBe(false);
  });

  it("leaves the cookie alone if the platform says nothing about the session", async () => {
    answer = { status: 200, headers: {}, body: '{"account":null}' };
    const { headers } = await send("/api/v1/account", { headers: { cookie: COOKIE } });
    expect(headers.has("set-cookie")).toBe(false);
  });

  it("is unavailable if the platform is too slow or not there", async () => {
    answer = "nothing";
    const slow = forward(new Request(`${ORIGIN}/api/v1/account`), "203.0.113.7", {
      ...settings,
      timeoutMs: 50,
    });
    const gone = forward(new Request(`${ORIGIN}/api/v1/account`), "203.0.113.7", {
      ...settings,
      apiInternalUrl: "http://127.0.0.1:1",
    });
    const responses = await Promise.all([slow, gone]);
    expect(responses.map(({ status }) => status)).toEqual([503, 503]);
    expect(await Promise.all(responses.map(readCode))).toEqual(["unavailable", "unavailable"]);
  });
});

it("believes only the last entry about the address of the visitor", () => {
  const read = (headers: HeadersInit) => readClientAddress(new Request(ORIGIN, { headers }));
  expect(read({ "x-forwarded-for": "198.51.100.1, 203.0.113.7" })).toBe("203.0.113.7");
  expect(read({})).toBe("unknown");
  const direct = Object.assign(new Request(ORIGIN), { ip: "127.0.0.1" });
  expect(readClientAddress(direct)).toBe("127.0.0.1");
});
