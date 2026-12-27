import { describe, expect, it } from "vitest";

import { decideSave } from "./decide-save.ts";

const stored = { revision: 4, formatVersion: 3, content: '{"runs":4}' };
const deleted = { revision: 4, formatVersion: null, content: null };
const nothing = { revision: 0, formatVersion: null, content: null };
const save = { expectedRevision: 4, formatVersion: 3, content: '{"runs":5}' };

describe("decideSave", () => {
  it.each([
    ["the first save", nothing, { ...save, expectedRevision: 0 }, "saved"],
    ["the present revision", stored, save, "saved"],
    ["the same content again", stored, { ...save, content: stored.content }, "saved"],
    ["a newer format", stored, { ...save, formatVersion: 4 }, "saved"],
    ["any format after a deletion", deleted, { ...save, formatVersion: 1 }, "saved"],
    ["an older format", stored, { ...save, formatVersion: 2 }, "outdated"],
    ["an old revision", stored, { ...save, expectedRevision: 3 }, "conflict"],
    ["a revision that does not exist yet", stored, { ...save, expectedRevision: 5 }, "conflict"],
    ["a revision without any document", nothing, { ...save, expectedRevision: 1 }, "conflict"],
    [
      "an old revision with an older format",
      stored,
      { ...save, expectedRevision: 3, formatVersion: 2 },
      "conflict",
    ],
    ["a repetition", stored, { ...stored, expectedRevision: 3 }, "repeated"],
    ["a repetition after another save", stored, { ...stored, expectedRevision: 2 }, "conflict"],
    [
      "a repetition with another format",
      stored,
      { ...stored, expectedRevision: 3, formatVersion: 4 },
      "conflict",
    ],
    ["a repetition after a deletion", deleted, { ...save, expectedRevision: 3 }, "conflict"],
  ] as const)("answers %s", (_name, before, request, decision) => {
    expect(decideSave(before, request)).toBe(decision);
  });
});
