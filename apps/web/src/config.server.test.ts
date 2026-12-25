import { describe, expect, it } from "vitest";

import { readWebConfig } from "./config.server.ts";

// [test:engineering-foundation/fr-003-web#1]
describe("readWebConfig", () => {
  it("reads valid settings", () => {
    const environment = {
      API_URL: "https://api.arcade.example",
      GAME_MANIFESTS_FILE: "games.json",
      TRUSTED_GAME_ORIGINS: "https://one.example, https://two.example",
    };
    expect(readWebConfig(environment)).toEqual({
      apiUrl: "https://api.arcade.example",
      gameManifestsFile: "games.json",
      trustedGameOrigins: ["https://one.example", "https://two.example"],
    });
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
