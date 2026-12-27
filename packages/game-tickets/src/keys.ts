import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
} from "node:crypto";

import { z } from "zod";

/** What stands before the 32 bytes of an Ed25519 key in PKCS #8. */
const PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

/** The 32 bytes of an Ed25519 key as hexadecimal digits, the form of every generated credential of production. */
const keySchema = z.string().regex(/^[\da-f]{64}$/, "Must have 64 hexadecimal digits");

/** The identifier of a key, `kid` in a ticket. */
export const ticketKeyIdSchema = z
  .string()
  .regex(/^[\w-]{1,40}$/, "Must have 1 to 40 letters, digits, hyphens or underscores");

/** The setting `TICKET_PRIVATE_KEY`. */
export const ticketPrivateKeySchema = keySchema.transform((value) =>
  createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, Buffer.from(value, "hex")]),
    format: "der",
    type: "pkcs8",
  }),
);

/** The setting `TICKET_PUBLIC_KEYS`: a JSON object with at least one public key by its identifier. */
export const ticketPublicKeysSchema = z
  .string()
  .transform((value, context) => {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed;
    } catch {
      context.addIssue({ code: "custom", message: "Must be JSON" });
      return z.NEVER;
    }
  })
  .pipe(z.record(ticketKeyIdSchema, keySchema))
  .refine((keys) => Object.keys(keys).length > 0, "Must have a key")
  .transform(
    (keys): TicketPublicKeys =>
      new Map(Object.entries(keys).map(([keyId, key]) => [keyId, importPublicKey(key)])),
  );

export type TicketPublicKeys = ReadonlyMap<string, KeyObject>;

function importPublicKey(value: string): KeyObject {
  const x = Buffer.from(value, "hex").toString("base64url");
  return createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
}

/** The public half of `TICKET_PRIVATE_KEY`, in the form of `TICKET_PUBLIC_KEYS`. */
export function derivePublicKey(privateKey: string): string {
  const { x = "" } = createPublicKey(ticketPrivateKeySchema.parse(privateKey)).export({
    format: "jwk",
  });
  return toHex(x);
}

/** A new pair of keys, in the form of the settings. */
export function createTicketKeys(): { readonly privateKey: string; readonly publicKey: string } {
  const pair = generateKeyPairSync("ed25519");
  const { d = "", x = "" } = pair.privateKey.export({ format: "jwk" });
  return { privateKey: toHex(d), publicKey: toHex(x) };
}

function toHex(value: string): string {
  return Buffer.from(value, "base64url").toString("hex");
}
