import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it } from "vitest";

import { createEmail, PASSWORD, readCode, startIdentity, startStores } from "./start-identity.ts";

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  stores = await startStores();
  platform = await startIdentity({ stores });
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await stores[Symbol.asyncDispose]();
});

// [test:player-identity/fr-008-gateway#1]
it("finds nothing below /v1 without the key of the gateway", async () => {
  const email = createEmail();
  const register = (gatewayKey?: string) =>
    platform.send("POST", "/v1/auth/register", {
      key: randomUUID(),
      body: { email, password: PASSWORD },
      ...(gatewayKey !== undefined && { gatewayKey }),
    });
  for (const gatewayKey of ["", "another-key".padEnd(32, "x")]) {
    const refused = await register(gatewayKey);
    expect(refused.status).toBe(404);
    expect(readCode(refused)).toBe("not_found");
    expect(refused.token).toBeUndefined();
    // Nothing says that there would be something to find.
    for (const [method, path] of [
      ["GET", "/v1/account"],
      ["OPTIONS", "/v1/account"],
      ["GET", "/v1/nowhere"],
      ["GET", "/v1"],
    ] as const) {
      const answer = await platform.send(method, path, { gatewayKey });
      expect(answer.status, `${method} ${path}`).toBe(404);
      expect(readCode(answer)).toBe("not_found");
    }
  }
  const accounts = await platform.database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email)
    .execute();
  expect(accounts).toEqual([]);

  expect((await register()).status).toBe(201);
  const state = await platform.send("GET", "/v1/account");
  expect(state.body).toEqual({ account: null });
  expect(state.headers.get("cache-control")).toBe("private, no-store");
});
