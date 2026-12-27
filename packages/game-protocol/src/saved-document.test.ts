import { describe, expect, it } from "vitest";

import { checkDocument, measureJson } from "./index.ts";

/** An object with this many levels. */
function nest(levels: number): object {
  return levels === 1 ? {} : { inner: nest(levels - 1) };
}

/** An object that has exactly this many bytes as JSON. */
function fill(bytes: number): object {
  return { a: "x".repeat(bytes - '{"a":""}'.length) };
}

describe("checkDocument", () => {
  it.each([
    ["an empty object", {}],
    ["every kind of value", { a: [1, "two", null, true, { b: [] }], c: undefined }],
    ["32 levels", nest(32)],
    ["65 536 bytes", fill(65_536)],
  ])("accepts %s", (_name, document) => {
    expect(checkDocument(document)).toBe("valid");
  });

  it.each([
    ["a list", []],
    ["a text", "text"],
    ["nothing", null],
    ["no value", undefined],
    ["33 levels", nest(33)],
    ["33 levels with a list", { list: [nest(31)] }],
    ["a date", { at: new Date(0) }],
    ["a map", { map: new Map() }],
    ["a number without a value", { score: Number.NaN }],
    ["a gap in a list", { list: [undefined] }],
    ["a big number", { big: 1n }],
    ["far too many levels", nest(5000)],
  ])("refuses %s", (_name, document) => {
    expect(checkDocument(document)).toBe("invalid");
  });

  it("refuses an object that contains itself", () => {
    const circle: Record<string, unknown> = {};
    circle["self"] = circle;
    expect(checkDocument(circle)).toBe("invalid");
  });

  it("refuses one byte too many, and counts bytes and not letters", () => {
    expect(checkDocument(fill(65_537))).toBe("too_large");
    expect(checkDocument({ a: "ü".repeat(32_765) })).toBe("too_large");
    expect(checkDocument({ a: "ü".repeat(32_764) })).toBe("valid");
  });
});

it("measures a value as it is sent", () => {
  expect(measureJson({ a: "ü" })).toBe(10);
  expect(measureJson(undefined)).toBeUndefined();
});
