import { createTicketKeys } from "@knit-arcade/game-tickets";
import { describe, expect, it } from "vitest";

import { readConfig } from "./config.ts";

const { privateKey } = createTicketKeys();
const valid = {
  DATABASE_URL: "postgres://knit:knit@localhost:5432/knit_arcade",
  VALKEY_URL: "redis://localhost:6379",
  API_PORT: "3001",
  WEB_ORIGIN: "http://localhost:3000",
  TRUSTED_GAME_ORIGINS: "http://localhost:4100, https://meteor-rush.example",
  MEDIA_PUBLIC_URL: "http://localhost:9000/assets/",
  INTERNAL_PORT: "4001",
  TICKET_PRIVATE_KEY: privateKey,
  TICKET_KEY_ID: "2026-12",
  GAME_SERVER_CREDENTIAL: "c".repeat(32),
  GATEWAY_KEY: "a".repeat(32),
};

const readKeys = (GATEWAY_KEY: string) => readConfig({ ...valid, GATEWAY_KEY }).gatewayKeys;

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
      proofKeys: new Map(),
      webOrigin: valid.WEB_ORIGIN,
      trustedGameOrigins: ["http://localhost:4100", "https://meteor-rush.example"],
      mediaUrl: "http://localhost:9000/assets",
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
      TRUSTED_GAME_ORIGINS: "http://localhost:4100/game",
      MEDIA_PUBLIC_URL: "s3://assets",
      INTERNAL_HOST: "internal.example",
      INTERNAL_PORT: "-1",
      TICKET_PRIVATE_KEY: privateKey.slice(1),
      TICKET_KEY_ID: "the first one",
      GAME_SERVER_CREDENTIAL: "too-short",
      GATEWAY_KEY: "too-short-to-be-a-key",
      SMTP_URL: "http://mail.example",
      LOG_LEVEL: "loud",
      ADMIN_PROOF_PUBLIC_KEYS: '{"cms-1":"no key"}',
      SENTRY_DSN: "secret-address",
    };
    const read = (): unknown => readConfig(invalid);
    for (const name of [
      "DATABASE_URL",
      "VALKEY_URL",
      "API_PORT",
      "WEB_ORIGIN",
      "TRUSTED_GAME_ORIGINS",
      "MEDIA_PUBLIC_URL",
      "INTERNAL_HOST",
      "INTERNAL_PORT",
      "TICKET_PRIVATE_KEY",
      "TICKET_KEY_ID",
      "GAME_SERVER_CREDENTIAL",
      "GATEWAY_KEY",
      "SMTP_URL",
      "LOG_LEVEL",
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
