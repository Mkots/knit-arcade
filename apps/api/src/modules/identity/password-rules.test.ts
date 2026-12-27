import { expect, it } from "vitest";

import { COMMON_PASSWORDS } from "./common-passwords.ts";
import { findBrokenRule } from "./password-rules.ts";

const EMAIL_KEY = "purl@example.com";

it.each([
  ["", "required"],
  ["a".repeat(9), "too_short"],
  ["a bcdefghi", undefined],
  ["ab".repeat(64), undefined],
  [`${"ab".repeat(64)}c`, "too_long"],
  ["1Q2W3E4R5T", "common"],
  ["Purl@Example.com", "equals_email"],
])("finds that %j breaks the rule %s", (password, rule) => {
  expect(findBrokenRule(password, EMAIL_KEY)).toBe(rule);
});

it("counts letters outside of ASCII as a person does", () => {
  expect(findBrokenRule("пряжа и я", EMAIL_KEY)).toBe("too_short");
  expect(findBrokenRule("пряжа и я!", EMAIL_KEY)).toBeUndefined();
  // One sheep has two units in UTF-16.
  expect(findBrokenRule("🐑".repeat(9), EMAIL_KEY)).toBe("too_short");
  expect(findBrokenRule("🐑".repeat(128), EMAIL_KEY)).toBeUndefined();
  expect(findBrokenRule("🐑".repeat(129), EMAIL_KEY)).toBe("too_long");
  // An accent may be a character of its own, and still belongs to its letter.
  expect(findBrokenRule("e\u0301".repeat(9), EMAIL_KEY)).toBe("too_short");
});

it("knows at least 1000 common passwords that the other rules would allow", () => {
  expect(COMMON_PASSWORDS.size).toBeGreaterThanOrEqual(1000);
  const others = [...COMMON_PASSWORDS].filter(
    (password) => findBrokenRule(password, EMAIL_KEY) !== "common",
  );
  expect(others).toEqual([]);
});
