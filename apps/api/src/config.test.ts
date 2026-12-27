import { describe, expect, it } from "vitest";

import { readConfig } from "./config.ts";

const valid = {
  DATABASE_URL: "postgres://knit:knit@localhost:5432/knit_arcade",
  VALKEY_URL: "redis://localhost:6379",
  API_PORT: "3001",
  WEB_ORIGIN: "http://localhost:3000",
  GATEWAY_KEY: "a".repeat(32),
};

const readKeys = (GATEWAY_KEY: string) => readConfig({ ...valid, GATEWAY_KEY }).gatewayKeys;

// [test:engineering-foundation/fr-003#1]
describe("readConfig", () => {
  it("reads valid settings and fills in the default", () => {
    expect(readConfig(valid)).toEqual({
      databaseUrl: valid.DATABASE_URL,
      valkeyUrl: valid.VALKEY_URL,
      port: 3001,
      webOrigin: valid.WEB_ORIGIN,
      gatewayKeys: [valid.GATEWAY_KEY],
      mail: undefined,
      logLevel: "info",
      reports: undefined,
    });
  });

  it("names every invalid setting, and shows no value", () => {
    const invalid = {
      DATABASE_URL: "mysql://knit:knit@localhost",
      API_PORT: "70000",
      WEB_ORIGIN: "http://localhost:3000/path",
      GATEWAY_KEY: "too-short-to-be-a-key",
      SMTP_URL: "http://mail.example",
      LOG_LEVEL: "loud",
      SENTRY_DSN: "secret-address",
    };
    const read = (): unknown => readConfig(invalid);
    for (const name of [
      "DATABASE_URL",
      "VALKEY_URL",
      "API_PORT",
      "WEB_ORIGIN",
      "GATEWAY_KEY",
      "SMTP_URL",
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

  it("accepts two keys of the gateway while one replaces the other, and not three", () => {
    const [first, second] = ["a".repeat(32), "b".repeat(40)];
    expect(readKeys(`${first},${second}`)).toEqual([first, second]);
    expect(() => readKeys(`${first},short`)).toThrow("GATEWAY_KEY");
    expect(() => readKeys(`${first},${second},${first}`)).toThrow("GATEWAY_KEY");
  });

  it("only takes the address of the mail server together with the sender", () => {
    const mail = {
      SMTP_URL: "smtp://localhost:1025",
      MAIL_FROM: "Knit Arcade <arcade@example.com>",
    };
    expect(readConfig({ ...valid, ...mail }).mail).toEqual({
      url: mail.SMTP_URL,
      from: mail.MAIL_FROM,
    });
    expect(() => readConfig({ ...valid, SMTP_URL: mail.SMTP_URL })).toThrow("MAIL_FROM");
    expect(() => readConfig({ ...valid, MAIL_FROM: mail.MAIL_FROM })).toThrow("MAIL_FROM");
  });
});
