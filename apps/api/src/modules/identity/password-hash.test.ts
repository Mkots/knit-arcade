import { randomBytes } from "node:crypto";

import { expect, it, vi } from "vitest";

import { createPasswords, isOutdated } from "./password-hash.ts";

// Each hash is hard work by intention, and a busy machine needs seconds for it.
vi.setConfig({ testTimeout: 60_000 });

const passwords = createPasswords({ random: randomBytes });

it("finds the right password, and no other one", async () => {
  const stored = await passwords.hash("seven sleepy sheep");
  expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]{22}\$[\w+/]{43}$/);
  expect(await passwords.verify("seven sleepy sheep", stored)).toBe(true);
  expect(await passwords.verify("seven sleepy sheeq", stored)).toBe(false);
  expect(await passwords.verify("Seven sleepy sheep", stored)).toBe(false);
});

it("gives the same password another hash each time", async () => {
  const [first, second] = await Promise.all([
    passwords.hash("seven sleepy sheep"),
    passwords.hash("seven sleepy sheep"),
  ]);
  expect(first).not.toBe(second);
});

it("accepts the same letters from a keyboard that composes them in another way", async () => {
  const stored = await passwords.hash("caf\u00e9 caf\u00e9");
  expect(await passwords.verify("cafe\u0301 cafe\u0301", stored)).toBe(true);
});

it("answers no without a stored hash", async () => {
  expect(await passwords.verify("", undefined)).toBe(false);
  expect(await passwords.verify("seven sleepy sheep", undefined)).toBe(false);
});

it("checks hashes with other parameters, and calls them outdated", async () => {
  const stored = await passwords.hash("seven sleepy sheep");
  expect(isOutdated(stored)).toBe(false);
  expect(isOutdated(stored.replace("t=2", "t=1"))).toBe(true);
  expect(await passwords.verify("seven sleepy sheep", stored.replace("t=2", "t=1"))).toBe(false);
});

it("lets two at once, and refuses who waits for too long", async () => {
  const impatient = createPasswords({ random: randomBytes, maxWaitMs: 1 });
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => impatient.hash("seven sleepy sheep")),
  );
  const refused = results.filter(({ status }) => status === "rejected");
  expect(refused).toHaveLength(4);
  for (const result of refused) expect(result).toMatchObject({ reason: { code: "unavailable" } });
  // The places are free again.
  await expect(impatient.hash("seven sleepy sheep")).resolves.toContain("$argon2id$");
});
