import { randomUUID, sign, verify, type KeyObject } from "node:crypto";

import { z } from "zod";

import { ticketKeyIdSchema, type TicketPublicKeys } from "./keys.ts";

const LIFETIME_SECONDS = 60;
/** How far the clock of the Game Server may be behind the one of the Platform API. */
const TOLERANCE_SECONDS = 5;
const MAX_LENGTH = 1024;

const headerSchema = z.strictObject({
  alg: z.literal("EdDSA"),
  typ: z.literal("knit-ticket"),
  kid: ticketKeyIdSchema,
});

const subjectSchema = z.object({
  /** The paid session. */
  sid: z.uuid(),
  /** The game. */
  gid: z.string().min(1),
  /** The rules on the Game Server, and their main version. */
  mod: z.string().min(1),
  major: z.int().nonnegative(),
});

const claimsSchema = subjectSchema.extend({
  v: z.literal(1),
  aud: z.literal("game-server"),
  mode: z.literal("paid"),
  iat: z.int(),
  exp: z.int(),
  jti: z.uuid(),
});

const ticketClaimsSchema = z
  .discriminatedUnion("purpose", [
    claimsSchema.extend({ purpose: z.literal("start") }).strict(),
    claimsSchema.extend({ purpose: z.literal("resume") }).strict(),
    claimsSchema
      .extend({ purpose: z.literal("continue"), continue: z.union([z.literal(1), z.literal(2)]) })
      .strict(),
  ])
  .refine(({ iat, exp }) => exp === iat + LIFETIME_SECONDS);

export type TicketClaims = z.infer<typeof ticketClaimsSchema>;

/** What a ticket is for. The rest of its claims follows from the moment and the contract. */
export type TicketSubject = z.infer<typeof subjectSchema> &
  (
    | { readonly purpose: "start" | "resume" }
    | { readonly purpose: "continue"; readonly continue: 1 | 2 }
  );

interface SigningOptions {
  readonly privateKey: KeyObject;
  readonly keyId: string;
  readonly now: Date;
}

export function signTicket(
  subject: TicketSubject,
  { privateKey, keyId, now }: SigningOptions,
): string {
  const { sid, gid, mod, major } = subject;
  const iat = toSeconds(now);
  // Names each claim, so that nothing else of the caller gets into a ticket.
  const claims = ticketClaimsSchema.parse({
    v: 1,
    aud: "game-server",
    sid,
    gid,
    mod,
    major,
    mode: "paid",
    purpose: subject.purpose,
    ...(subject.purpose === "continue" && { continue: subject.continue }),
    iat,
    exp: iat + LIFETIME_SECONDS,
    jti: randomUUID(),
  });
  const header = headerSchema.parse({ alg: "EdDSA", typ: "knit-ticket", kid: keyId });
  const text = `${encode(JSON.stringify(header))}.${encode(JSON.stringify(claims))}`;
  const ticket = `${text}.${encode(sign(null, Buffer.from(text), privateKey))}`;
  if (ticket.length > MAX_LENGTH) throw new Error("The ticket is too long");
  return ticket;
}

export type TicketCheck =
  | { readonly status: "valid"; readonly claims: TicketClaims }
  /** `invalid` covers everything that no other ticket repairs: form, key, signature, audience, and the future. */
  | { readonly status: "invalid" | "expired" };

interface VerificationOptions {
  readonly publicKeys: TicketPublicKeys;
  readonly now: Date;
}

/**
 * Checks form, signature, audience and time. Whether the ticket was used before, and whether it fits to the message that
 * carried it, is up to the caller.
 */
export function verifyTicket(
  ticket: string,
  { publicKeys, now }: VerificationOptions,
): TicketCheck {
  const signed = ticket.length > MAX_LENGTH ? undefined : readSigned(ticket, publicKeys);
  const { data: claims } = ticketClaimsSchema.safeParse(signed);
  if (claims === undefined || claims.iat > now.getTime() / 1000 + TOLERANCE_SECONDS) {
    return { status: "invalid" };
  }
  if (now.getTime() >= claims.exp * 1000) return { status: "expired" };
  return { status: "valid", claims };
}

/** Returns what the ticket says, or nothing if no known key signed it. */
function readSigned(ticket: string, publicKeys: TicketPublicKeys): unknown {
  const [header = "", claims = "", signature = "", ...rest] = ticket.split(".");
  // The algorithm is the one of this contract and never chosen by the header.
  const { data } = headerSchema.safeParse(decodeJson(header));
  const publicKey = data && publicKeys.get(data.kid);
  const bytes = decode(signature);
  if (rest.length > 0 || publicKey === undefined || bytes === undefined) return undefined;
  const isSigned = verify(null, Buffer.from(`${header}.${claims}`), publicKey, bytes);
  return isSigned ? decodeJson(claims) : undefined;
}

function toSeconds(instant: Date): number {
  return Math.floor(instant.getTime() / 1000);
}

function encode(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

/** Node.js ignores characters that do not belong there, so a changed text could have the same bytes. */
function decode(value: string): Buffer | undefined {
  const bytes = Buffer.from(value, "base64url");
  return encode(bytes) === value ? bytes : undefined;
}

function decodeJson(value: string): unknown {
  try {
    return JSON.parse(decode(value)?.toString("utf8") ?? "");
  } catch {
    return undefined;
  }
}
