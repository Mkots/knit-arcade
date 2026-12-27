import { createHash, createPrivateKey, type KeyObject, sign } from "node:crypto";

import { type Permission, PROOF_SECONDS, type ProofClaims } from "@knit-arcade/contracts";

/** The private key of the CMS, and the name under which the platform knows its public one. */
export interface ProofKey {
  readonly keyId: string;
  readonly privateKey: KeyObject;
}

/** The person that a request is made for, with their permissions at this moment. */
export interface Actor {
  readonly id: string;
  readonly name: string;
  readonly permissions: readonly Permission[];
}

export interface SignedRequest {
  readonly method: string;
  /** The path with its query, as it is sent. */
  readonly path: string;
  readonly body?: string;
  readonly idempotencyKey?: string;
}

/** What precedes the 32 bytes of an Ed25519 key in PKCS #8. */
const PKCS8_PREFIX = "302e020100300506032b657004220420";

export function importProofKey(keyId: string, hexadecimal: string): ProofKey {
  const key = Buffer.from(PKCS8_PREFIX + hexadecimal, "hex");
  return { keyId, privateKey: createPrivateKey({ key, format: "der", type: "pkcs8" }) };
}

/** A proof for exactly this request. It is never logged and never sent to a browser. */
export function signProof(request: SignedRequest, actor: Actor, key: ProofKey, now: Date): string {
  const { method, path, body = "", idempotencyKey = "" } = request;
  const issuedAt = Math.floor(now.getTime() / 1000);
  const claims: ProofClaims = {
    iss: "cms",
    aud: "platform-api",
    sub: actor.id,
    name: actor.name,
    permissions: [...actor.permissions],
    request: createHash("sha256")
      .update(`${method}\n${path}\n${idempotencyKey}\n${body}\n`)
      .digest("base64url"),
    iat: issuedAt,
    exp: issuedAt + PROOF_SECONDS,
  };
  const text = `${encode({ alg: "EdDSA", kid: key.keyId })}.${encode(claims)}`;
  return `${text}.${sign(null, Buffer.from(text), key.privateKey).toString("base64url")}`;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
