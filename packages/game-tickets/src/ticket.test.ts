import { createHmac, sign } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createTicketKeys, ticketPrivateKeySchema, ticketPublicKeysSchema } from "./keys.ts";
import { signTicket, type TicketSubject, verifyTicket } from "./ticket.ts";

const issuedAt = new Date("2026-12-27T12:00:00.000Z");
const later = (milliseconds: number): Date => new Date(issuedAt.getTime() + milliseconds);

const keys = createTicketKeys();
const privateKey = ticketPrivateKeySchema.parse(keys.privateKey);
const publicKeys = ticketPublicKeysSchema.parse(JSON.stringify({ first: keys.publicKey }));

const subject: TicketSubject = {
  sid: "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10",
  gid: "meteor-rush",
  mod: "meteor-rush",
  major: 1,
  purpose: "start",
};
const ticket = signTicket(subject, { privateKey, keyId: "first", now: issuedAt });
const check = (value: string, now = issuedAt) => verifyTicket(value, { publicKeys, now });

const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");
const readPart = (index: number): unknown =>
  JSON.parse(Buffer.from(ticket.split(".")[index] ?? "", "base64url").toString());

const header = { alg: "EdDSA", typ: "knit-ticket", kid: "first" };
const claims = {
  v: 1,
  aud: "game-server",
  sid: subject.sid,
  gid: "meteor-rush",
  mod: "meteor-rush",
  major: 1,
  mode: "paid",
  purpose: "start",
  iat: 1_798_372_800,
  exp: 1_798_372_860,
  jti: "0199d2b0-7c2f-7b11-9c02-5d1e8f7a6b20",
};

/** A ticket with the right signature, whatever it says. */
function issue(changedClaims: object, changedHeader: object = {}): string {
  const text = `${encode({ ...header, ...changedHeader })}.${encode({ ...claims, ...changedClaims })}`;
  return `${text}.${sign(null, Buffer.from(text), privateKey).toString("base64url")}`;
}

// [test:game-sessions/fr-007-expired#1]
it("refuses a ticket 60 seconds after it was issued", () => {
  expect(check(ticket, later(59_999)).status).toBe("valid");
  expect(check(ticket, later(60_000))).toEqual({ status: "expired" });
  expect(check(ticket, later(3_600_000))).toEqual({ status: "expired" });
});

describe("A ticket", () => {
  it("has exactly the form and the claims of the contract", () => {
    expect(readPart(0)).toEqual(header);
    expect(readPart(1)).toEqual({ ...claims, jti: expect.any(String) });
    expect(ticket.length).toBeLessThanOrEqual(1024);
    expect(check(ticket)).toEqual({ status: "valid", claims: readPart(1) });
  });

  it("does not contain what the caller knows besides the session", () => {
    const more = { ...subject, accountId: "secret-account", nickname: "Nova", balance: 950 };
    const text = signTicket(more, { privateKey, keyId: "first", now: issuedAt });
    const { claims: read } = accept(check(text));
    expect(Object.keys(read).toSorted()).toEqual(Object.keys(claims).toSorted());
  });

  it("names the continue that it is for, and is different each time", () => {
    const options = { privateKey, keyId: "first", now: issuedAt };
    const purpose = { ...subject, purpose: "continue", continue: 2 } as const;
    const first = accept(check(signTicket(purpose, options))).claims;
    const second = accept(check(signTicket(purpose, options))).claims;
    expect(first).toMatchObject({ purpose: "continue", continue: 2 });
    expect(first.jti).not.toBe(second.jti);
  });

  it("is refused after a change of any character", () => {
    const characters = ticket.split("");
    const accepted = characters.filter((character, index) => {
      const other = character === "A" ? "B" : "A";
      return check(characters.with(index, other).join("")).status === "valid";
    });
    expect(accepted).toEqual([]);
  });

  it.each([
    ["nothing", ""],
    ["one part", "abc"],
    ["a part too many", `${ticket}.`],
    ["no signature", `${ticket.split(".").slice(0, 2).join(".")}.`],
    ["padding", `${ticket}==`],
    ["a line break", `${ticket}\n`],
    ["more than 1024 characters", issue({ gid: "g".repeat(1000) })],
  ])("is refused with %s", (_, value) => {
    expect(check(value)).toEqual({ status: "invalid" });
  });

  it.each([
    ["another version", { v: 2 }],
    ["another audience", { aud: "platform-api" }],
    ["another mode", { mode: "demo" }],
    ["an unknown purpose", { purpose: "settle" }],
    ["no number of the continue", { purpose: "continue" }],
    ["a third continue", { purpose: "continue", continue: 3 }],
    ["a continue for a start", { continue: 1 }],
    ["a longer life", { exp: claims.exp + 1 }],
    ["an account", { accountId: subject.sid }],
  ])("is refused with %s, although the signature is right", (_, change) => {
    expect(check(issue({}))).toMatchObject({ status: "valid" });
    expect(check(issue(change))).toEqual({ status: "invalid" });
  });

  it("may come from a clock that is 5 seconds ahead, but not more", () => {
    expect(check(ticket, later(-5000)).status).toBe("valid");
    expect(check(ticket, later(-5001))).toEqual({ status: "invalid" });
  });

  it("is refused if its header chooses another algorithm", () => {
    const text = `${encode({ ...header, alg: "HS256" })}.${encode(claims)}`;
    const signature = createHmac("sha256", Buffer.from(keys.publicKey, "hex")).update(text);
    expect(check(`${text}.${signature.digest("base64url")}`)).toEqual({ status: "invalid" });
    expect(check(`${encode({ ...header, alg: "none" })}.${encode(claims)}.`).status).toBe(
      "invalid",
    );
    expect(check(issue({}, { alg: "none" }))).toEqual({ status: "invalid" });
  });
});

describe("The key", () => {
  const other = createTicketKeys();

  it("cannot be another one with the same name", () => {
    const forged = signTicket(subject, {
      privateKey: ticketPrivateKeySchema.parse(other.privateKey),
      keyId: "first",
      now: issuedAt,
    });
    expect(check(forged)).toEqual({ status: "invalid" });
  });

  it("can be changed while tickets of the one before are used", () => {
    const next = signTicket(subject, {
      privateKey: ticketPrivateKeySchema.parse(other.privateKey),
      keyId: "second",
      now: issuedAt,
    });
    expect(check(next)).toEqual({ status: "invalid" });
    const both = ticketPublicKeysSchema.parse(
      JSON.stringify({ first: keys.publicKey, second: other.publicKey }),
    );
    for (const value of [ticket, next]) {
      expect(verifyTicket(value, { publicKeys: both, now: issuedAt }).status).toBe("valid");
    }
  });

  it.each(["", "abc", "g".repeat(64), keys.privateKey.slice(1), `${keys.privateKey}\n`])(
    "is refused as a setting if it has the wrong form",
    (value) => {
      expect(ticketPrivateKeySchema.safeParse(value).success).toBe(false);
    },
  );

  it.each([
    "",
    "[]",
    "{}",
    `{"first":"abc"}`,
    JSON.stringify({ "a b": keys.publicKey }),
    keys.publicKey,
  ])("is refused as a list of public keys if it has the wrong form", (value) => {
    expect(ticketPublicKeysSchema.safeParse(value).success).toBe(false);
  });
});

function accept(result: ReturnType<typeof check>) {
  if (result.status !== "valid") throw new Error(`The ticket is ${result.status}`);
  return result;
}
