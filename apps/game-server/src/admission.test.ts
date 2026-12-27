import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isOriginAllowed } from "./admission.ts";
import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const allowed = ["https://knit-arcade.example"];

// [test:game-server/fr-004#1]
it("refuses a foreign origin, an old client and a page that says nothing, each with its reason", async () => {
  expect(isOriginAllowed("https://knit-arcade.example", allowed)).toBe(true);
  expect(isOriginAllowed("https://foreign.example", allowed)).toBe(false);
  expect(isOriginAllowed("https://knit-arcade.example.evil.example", allowed)).toBe(false);
  expect(isOriginAllowed(undefined, allowed)).toBe(false);

  const { openPage, worker } = startPlayStandIn();
  const old = openPage();
  old.hello({ mode: "demo", clientVersion: "0.9.0" });
  expect([old.bye(), old.closedWith()]).toEqual(["version_mismatch", 4404]);
  const unknown = openPage();
  unknown.hello({ mode: "demo", gameId: "poker" });
  expect([unknown.bye(), unknown.closedWith()]).toEqual(["unknown_game", 4404]);

  const silent = openPage();
  await pass(4999);
  expect(silent.closedWith()).toBeUndefined();
  await pass(1);
  expect([silent.bye(), silent.closedWith()]).toEqual(["hello_timeout", 4400]);
  expect(worker.received).toEqual([]);
});

describe("A connection", () => {
  it("accepts a client with another minor version", async () => {
    const page = startPlayStandIn().openPage();
    page.hello({ mode: "demo", clientVersion: "1.99.0" });
    await pass();
    expect(page.ofType("welcome")).toHaveLength(1);
  });

  it.each([
    ["no JSON", "{"],
    ["no text", undefined],
    ["an unknown type", JSON.stringify({ type: "score", score: 1000 })],
    ["a command before the first message", JSON.stringify({ type: "command", seq: 1, body: {} })],
  ])("is closed after %s", (_, text) => {
    const page = startPlayStandIn().openPage();
    page.sendText(text);
    expect([page.bye(), page.closedWith()]).toEqual(["invalid_message", 4400]);
  });

  it("is closed after a second first message", async () => {
    const page = startPlayStandIn().openPage();
    page.hello();
    await pass();
    page.hello();
    expect(page.bye()).toBe("invalid_message");
  });

  it("is closed after a message above 8 KB, which is measured in bytes", async () => {
    const page = startPlayStandIn().openPage();
    page.hello();
    await pass();
    const empty = JSON.stringify({ type: "ping", note: "" }).length;
    page.sendText(JSON.stringify({ type: "ping", note: "ä".repeat((8192 - empty) / 2) }));
    expect(page.ofType("pong")).toHaveLength(1);
    page.sendText(JSON.stringify({ type: "ping", note: "ä".repeat((8192 - empty) / 2 + 1) }));
    expect([page.bye(), page.closedWith()]).toEqual(["message_too_large", 1009]);
  });

  it("is refused while the worker of its game does not run", () => {
    const { openPage, worker } = startPlayStandIn();
    worker.fail("module_crash");
    const page = openPage();
    page.hello();
    expect([page.bye(), page.closedWith()]).toEqual(["game_unavailable", 4503]);
  });
});
