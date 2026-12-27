import { expect, it } from "vitest";

import { checkReturnPath } from "./return-path.ts";

it.each(["/account", "/play/sandbox?mode=demo#rules", "/", "/players/WoollyOtter4821"])(
  "returns to %s",
  (path) => {
    expect(checkReturnPath(path)).toBe(path);
  },
);

// [test:player-identity/fr-006-return#1]
it.each([
  "//evil.example/play",
  "///evil.example/play",
  "/\\evil.example/play",
  "/\t/evil.example/play",
  "/.//evil.example/play",
  "/x/..//evil.example/play",
  "/%2e//evil.example/play",
  "https://evil.example/play",
  "http:evil.example",
  "javascript:alert(1)",
  "evil.example",
  " /account",
  "",
  undefined,
])("leads to the lobby instead of %j", (path) => {
  expect(checkReturnPath(path)).toBe("/");
});

it.each(["/sign-in", "/register?to=/account", "/reset-password/", "/confirm-email#token=x"])(
  "does not return to %s, which is for guests",
  (path) => {
    expect(checkReturnPath(path)).toBe("/");
  },
);
