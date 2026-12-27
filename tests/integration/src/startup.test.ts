import { spawnSync } from "node:child_process";

import { expect, it } from "vitest";

import { API_ENTRY } from "./api-process.ts";

// [test:engineering-foundation/fr-003-start#1]
it("does not start the API with invalid settings, and names all of them without their values", () => {
  const env = { DATABASE_URL: "mysql://secret-host", API_PORT: "70000", LOG_LEVEL: "loud" };
  const { status, stdout, stderr } = spawnSync(process.execPath, [API_ENTRY], {
    env,
    encoding: "utf8",
    timeout: 20_000,
  });
  const output = stdout + stderr;
  expect(status).toBe(1);
  for (const name of [
    "DATABASE_URL",
    "VALKEY_URL",
    "API_PORT",
    "WEB_ORIGIN",
    "LOG_LEVEL",
    "TICKET_PRIVATE_KEY",
    "GATEWAY_KEY",
  ]) {
    expect(output).toContain(name);
  }
  for (const value of Object.values(env)) expect(output).not.toContain(value);
});
