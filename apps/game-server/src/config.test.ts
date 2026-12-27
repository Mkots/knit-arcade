import { createTicketKeys } from "@knit-arcade/game-tickets";
import { expect, it } from "vitest";

import { readConfig } from "./config.ts";

const keys = createTicketKeys();
const environment = {
  GAME_SERVER_PORT: "3002",
  PLATFORM_ORIGINS: "https://knit-arcade.example, http://localhost:3000",
  INTERNAL_API_URL: "http://api:4001",
  GAME_SERVER_CREDENTIAL: crypto.randomUUID(),
  TICKET_PUBLIC_KEYS: JSON.stringify({ first: keys.publicKey }),
};

it("reads the settings", () => {
  const config = readConfig(environment);
  expect(config).toMatchObject({
    port: 3002,
    platformOrigins: ["https://knit-arcade.example", "http://localhost:3000"],
    internalApiUrl: "http://api:4001",
    logLevel: "info",
    reports: undefined,
  });
  expect([...config.ticketKeys.keys()]).toEqual(["first"]);
});

it.each([
  ["GAME_SERVER_PORT", "70000"],
  ["GAME_SERVER_PORT", "port"],
  ["PLATFORM_ORIGINS", "https://knit-arcade.example/play"],
  ["PLATFORM_ORIGINS", "*"],
  ["INTERNAL_API_URL", "api"],
  ["INTERNAL_API_URL", "http://api:4001/internal"],
  ["GAME_SERVER_CREDENTIAL", "too-short"],
  ["TICKET_PUBLIC_KEYS", "not-json"],
  ["TICKET_PUBLIC_KEYS", `{"first":"${keys.publicKey.slice(1)}"}`],
  ["LOG_LEVEL", "loud"],
])("refuses %s as %s and does not repeat the value", (name, value) => {
  const read = (): unknown => readConfig({ ...environment, [name]: value });
  expect(read).toThrow(name);
  expect(read).not.toThrow(value);
});

it("names every setting that is missing", () => {
  for (const name of Object.keys(environment)) expect(() => readConfig({})).toThrow(name);
});
