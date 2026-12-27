import { describe, expect, it } from "vitest";

import { readWebConfig } from "./config.server.ts";

const environment = {
  API_URL: "https://api.arcade.example",
  GAME_MANIFESTS_FILE: "games.json",
  TRUSTED_GAME_ORIGINS: "https://one.example, https://two.example",
};

describe("readWebConfig", () => {
  it("reads valid settings", () => {
    expect(readWebConfig(environment)).toEqual({
      apiUrl: "https://api.arcade.example",
      gameManifestsFile: "games.json",
      trustedGameOrigins: ["https://one.example", "https://two.example"],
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
    const invalid = { API_URL: "secret-host", TRUSTED_GAME_ORIGINS: "https://one.example/path" };
    const read = (): unknown => readWebConfig(invalid);
    for (const name of ["API_URL", "GAME_MANIFESTS_FILE", "TRUSTED_GAME_ORIGINS"]) {
      expect(read).toThrow(name);
    }
    for (const value of Object.values(invalid)) {
      expect(read).not.toThrow(value);
    }
  });
});
