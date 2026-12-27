import { describe, expect, it } from "vitest";

import { readConfig } from "./config.ts";

const valid = {
  DATABASE_URL: "postgres://knit:knit@localhost:5432/knit_arcade",
  VALKEY_URL: "redis://localhost:6379",
  API_PORT: "3001",
  WEB_ORIGIN: "http://localhost:3000",
};

// [test:engineering-foundation/fr-003#1]
describe("readConfig", () => {
  it("reads valid settings and fills in the default", () => {
    expect(readConfig(valid)).toEqual({
      databaseUrl: valid.DATABASE_URL,
      valkeyUrl: valid.VALKEY_URL,
      port: 3001,
      internal: { host: "127.0.0.1", port: 4001 },
      proofKeys: new Map(),
      webOrigin: valid.WEB_ORIGIN,
      logLevel: "info",
      reports: undefined,
    });
  });

  it("names every invalid setting, and shows no value", () => {
    const invalid = {
      DATABASE_URL: "mysql://knit:knit@localhost",
      API_PORT: "70000",
      WEB_ORIGIN: "http://localhost:3000/path",
      LOG_LEVEL: "loud",
      INTERNAL_PORT: "internal",
      ADMIN_PROOF_PUBLIC_KEYS: '{"cms-1":"no key"}',
      SENTRY_DSN: "secret-address",
    };
    const read = (): unknown => readConfig(invalid);
    for (const name of [
      "DATABASE_URL",
      "VALKEY_URL",
      "API_PORT",
      "WEB_ORIGIN",
      "LOG_LEVEL",
      "INTERNAL_PORT",
      "ADMIN_PROOF_PUBLIC_KEYS",
      "SENTRY_DSN",
    ]) {
      expect(read).toThrow(name);
    }
    for (const value of Object.values(invalid)) {
      expect(read).not.toThrow(value);
    }
  });

  it("refuses a port that is empty", () => {
    expect(() => readConfig({ ...valid, API_PORT: "" })).toThrow("API_PORT");
  });
});
