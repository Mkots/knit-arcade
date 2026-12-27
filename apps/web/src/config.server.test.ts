import { describe, expect, it } from "vitest";

import { readWebConfig } from "./config.server.ts";

const environment = {
  API_URL: "https://api.arcade.example",
  API_INTERNAL_URL: "http://api:4000",
  GATEWAY_KEY: "a".repeat(32),
  WEB_ORIGIN: "https://arcade.example",
  GAME_MANIFESTS_FILE: "games.json",
  TRUSTED_GAME_ORIGINS: "https://one.example, https://two.example",
  GAME_SERVER_URL: "wss://play.arcade.example",
};

describe("readWebConfig", () => {
  it("reads valid settings", () => {
    expect(readWebConfig(environment)).toEqual({
      apiUrl: "https://api.arcade.example",
      apiInternalUrl: "http://api:4000",
      gatewayKey: "a".repeat(32),
      webOrigin: "https://arcade.example",
      gameManifestsFile: "games.json",
      trustedGameOrigins: ["https://one.example", "https://two.example"],
      gameServerUrl: "wss://play.arcade.example",
      testPages: false,
      reports: undefined,
    });
  });

  it("offers the pages for tests, but never in production", () => {
    const testing = { ...environment, WEB_TEST_PAGES: "true" };
    expect(readWebConfig(testing).testPages).toBe(true);
    const inProduction = { ...testing, SENTRY_ENVIRONMENT: "production" };
    expect(() => readWebConfig(inProduction)).toThrow("WEB_TEST_PAGES");
    expect(readWebConfig({ ...inProduction, WEB_TEST_PAGES: "false" }).testPages).toBe(false);
  });

  it("names every invalid setting, and shows no value", () => {
    const invalid = {
      API_URL: "secret-host",
      API_INTERNAL_URL: "http://api:4000/v1",
      GATEWAY_KEY: "too-short-to-be-a-key",
      WEB_ORIGIN: "https://arcade.example/",
      TRUSTED_GAME_ORIGINS: "https://one.example/path",
      GAME_SERVER_URL: "https://play.example",
    };
    const read = (): unknown => readWebConfig(invalid);
    for (const name of [...Object.keys(invalid), "GAME_MANIFESTS_FILE"]) {
      expect(read).toThrow(name);
    }
    for (const value of Object.values(invalid)) {
      expect(read).not.toThrow(value);
    }
  });
});
