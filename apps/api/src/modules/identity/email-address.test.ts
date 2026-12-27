import { expect, it } from "vitest";

import { checkEmail } from "./email-address.ts";

it.each([
  "purl@example.com",
  "a.b+c_d'e@sub-domain.example.co",
  "1@2.de",
  "x@xn--e1afmkfd.xn--p1ai",
])("accepts %s", (email) => {
  expect(checkEmail(` ${email.toUpperCase()}\n`)).toEqual({
    status: "valid",
    email: email.toUpperCase(),
    emailKey: email,
  });
});

it.each([
  ["   ", "required"],
  ["purl", "invalid"],
  ["purl@example", "invalid"],
  ["purl@@example.com", "invalid"],
  ["purl@example.com, knit@example.com", "invalid"],
  ["purl@example.com\r\nBcc: all@example.com", "invalid"],
  ["Purl <purl@example.com>", "invalid"],
  [".purl@example.com", "invalid"],
  ["purl.@example.com", "invalid"],
  ["purl@-example.com", "invalid"],
  ["purl@example..com", "invalid"],
  ["purl@10.0.0.1", "invalid"],
  ["pürl@example.com", "invalid"],
  ["purl@exämple.com", "invalid"],
  [`${"p".repeat(65)}@example.com`, "invalid"],
  [`purl@${"a.".repeat(130)}com`, "too_long"],
])("refuses %j as %s", (email, rule) => {
  expect(checkEmail(email)).toMatchObject({ status: "refused", rule });
});
