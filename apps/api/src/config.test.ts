import { createTicketKeys } from "@knit-arcade/game-tickets";
import { describe, expect, it } from "vitest";

import { readConfig } from "./config.ts";

const { privateKey } = createTicketKeys();
const valid = {
  DATABASE_URL: "postgres://knit:knit@localhost:5432/knit_arcade",
  VALKEY_URL: "redis://localhost:6379",
  API_PORT: "3001",
  WEB_ORIGIN: "http://localhost:3000",
  INTERNAL_PORT: "4001",
  TICKET_PRIVATE_KEY: privateKey,
  TICKET_KEY_ID: "2026-12",
  GAME_SERVER_CREDENTIAL: "c".repeat(32),
};

// [test:engineering-foundation/fr-003#1]
describe("readConfig", () => {
  it("reads valid settings and fills in the default", () => {
    const { ticketKey, ...config } = readConfig(valid);
    expect(ticketKey.keyId).toBe("2026-12");
    const { d = "" } = ticketKey.privateKey.export({ format: "jwk" });
    expect(Buffer.from(d, "base64url").toString("hex")).toBe(privateKey);
    expect(config).toEqual({
      databaseUrl: valid.DATABASE_URL,
      valkeyUrl: valid.VALKEY_URL,
      port: 3001,
      internal: { host: "127.0.0.1", port: 4001 },
      gameServerCredential: valid.GAME_SERVER_CREDENTIAL,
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
      INTERNAL_HOST: "internal.example",
      INTERNAL_PORT: "-1",
      TICKET_PRIVATE_KEY: privateKey.slice(1),
      TICKET_KEY_ID: "the first one",
      GAME_SERVER_CREDENTIAL: "too-short",
      LOG_LEVEL: "loud",
      SENTRY_DSN: "secret-address",
    };
    const read = (): unknown => readConfig(invalid);
    for (const name of [
      "DATABASE_URL",
      "VALKEY_URL",
      "API_PORT",
      "WEB_ORIGIN",
      "INTERNAL_HOST",
      "INTERNAL_PORT",
      "TICKET_PRIVATE_KEY",
      "TICKET_KEY_ID",
      "GAME_SERVER_CREDENTIAL",
      "LOG_LEVEL",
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
