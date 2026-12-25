import { describe, expect, it } from "vitest";

import { redact } from "./redact.ts";

/** A new value each time, so nothing in this file looks like a credential. */
const SECRET = `${crypto.randomUUID()} ${crypto.randomUUID()}`;
const [PASSWORD = ""] = SECRET.split(" ");

describe("redact", () => {
  it.each([
    [`connect postgres://knit:${PASSWORD}@db:5432/arcade`, PASSWORD],
    ["GET https://api.example/players?name=ada#top failed", "ada"],
    ["authorization: Bearer abc.def.ghi", "abc"],
    ["Cookie: session=abc; theme=dark", "dark"],
    [JSON.stringify({ password: SECRET, id: 7 }), SECRET.slice(-8)],
    ["ACCESS_TOKEN=abc123, retry", "abc123"],
    ["No player ada@example.com", "ada"],
    ["refused by 203.0.113.7:443", "203.0.113.7"],
    ["refused by 2001:db8::7", "2001:db8"],
    ["refused by 2001:db8:0:0:0:0:0:7", "2001:db8"],
    ["key 9f86d081884c7d659a2feaa0c55ad015 is unknown", "9f86d081"],
  ])("removes the sensitive part of %s", (text, secret) => {
    const redacted = redact(text);
    expect(redacted).not.toContain(secret);
    expect(redacted).toContain("[redacted]");
  });

  it.each([
    "Cannot read properties of undefined (reading 'balance')",
    "relation game.scores does not exist",
    "std::vector is empty",
    "The game meteor-rush answered with 503 after 5000 ms",
    "Unexpected token < in JSON at position 4",
  ])("keeps %s", (text) => {
    expect(redact(text)).toBe(text);
  });
});
