import { describe, expect, it } from "vitest";

import {
  gameManifestSchema,
  grantCapabilities,
  negotiateVersion,
  platformMessageSchema,
  readRequestId,
} from "./index.ts";

// The platform only knows one version so far, so several can only be compared here.
// [test:engineering-foundation/fr-010-highest#1]
describe("negotiateVersion", () => {
  it.each([
    [[1, 2, 3], [1, 2, 3], [1, 2], 2],
    [[3, 1, 2], [2, 3, 1], [1, 2, 3], 3],
    [[1, 2], [1], [1, 2], 1],
  ])(
    "picks the highest version that %j, %j and %j have in common",
    (first, second, third, expected) => {
      expect(negotiateVersion(first, second, third)).toBe(expected);
    },
  );

  it("finds nothing if one side has no common version", () => {
    expect(negotiateVersion([1, 2], [1, 2], [3])).toBeUndefined();
  });
});

describe("grantCapabilities", () => {
  it.each([
    { requested: ["diagnostics"], declared: ["diagnostics"], granted: ["diagnostics"] },
    { requested: [], declared: ["diagnostics"], granted: [] },
    { requested: ["diagnostics"], declared: [], granted: [] },
    { requested: ["unknown"], declared: ["unknown"], granted: [] },
  ])("grants $granted for $requested of $declared", ({ requested, declared, granted }) => {
    expect(grantCapabilities(requested, declared)).toEqual(granted);
  });
});

describe("readRequestId", () => {
  it("finds the ID of a request with an invalid rest", () => {
    expect(readRequestId({ protocol: "knit-arcade", kind: "request", id: "a", version: "x" })).toBe(
      "a",
    );
  });

  it.each([null, "text", {}, { protocol: "other", kind: "request", id: "a" }])(
    "finds nothing in %j",
    (data) => {
      expect(readRequestId(data)).toBeUndefined();
    },
  );
});

describe("platformMessageSchema", () => {
  it("ignores unknown fields and keeps unknown error codes", () => {
    const message = {
      protocol: "knit-arcade",
      version: 1,
      kind: "response",
      id: "b",
      correlationId: "a",
      ok: false,
      error: { code: "from_the_future", message: "New" },
    };
    expect(platformMessageSchema.parse({ ...message, extra: true })).toEqual(message);
  });
});

describe("gameManifestSchema", () => {
  const manifest = {
    id: "sandbox",
    title: "Sandbox",
    entryUrl: "https://games.example/sandbox/",
    protocolVersions: [1],
    capabilities: [],
  };

  it.each(["https://games.example/", "http://localhost:4100/"])("accepts %s", (entryUrl) => {
    expect(gameManifestSchema.safeParse({ ...manifest, entryUrl }).success).toBe(true);
  });

  it.each([
    "http://games.example/",
    "https://user:password@games.example/",
    "javascript:alert(1)",
    "/relative",
  ])("refuses %s", (entryUrl) => {
    expect(gameManifestSchema.safeParse({ ...manifest, entryUrl }).success).toBe(false);
  });
});
