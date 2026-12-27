import { createHash, createPublicKey, type KeyObject, verify } from "node:crypto";

import { PROOF_SECONDS, type ProofClaims, proofClaimsSchema } from "@knit-arcade/contracts";
import { z } from "zod";

/** The keys of the CMS by their identifier. Two are valid during a rotation. */
export type ProofKeys = ReadonlyMap<string, KeyObject>;

type ProofCheck =
  | { readonly status: "valid"; readonly claims: ProofClaims }
  /** The cause is for the log. The answer never contains it. */
  | { readonly status: "invalid"; readonly cause: string };

interface SignedRequest {
  readonly method: string;
  /** The path with its query, as it was sent. */
  readonly path: string;
  /** The header `Idempotency-Key`, or an empty text. */
  readonly idempotencyKey: string;
  readonly body: Uint8Array;
}

const CLOCK_TOLERANCE_SECONDS = 5;
const PREFIX = "Bearer ";
const headerSchema = z.strictObject({
  alg: z.literal("EdDSA"),
  kid: z.string(),
  typ: z.literal("JWT").optional(),
});

/** The setting `ADMIN_PROOF_PUBLIC_KEYS`: a JSON object with Ed25519 keys of 64 hexadecimal digits by their identifier. */
export const proofKeysSchema = z
  .string()
  .transform((value, context) => {
    const parsed = parseJson(value);
    if (parsed !== undefined) return parsed;
    context.addIssue({ code: "custom", message: "Must be JSON" });
    return z.NEVER;
  })
  .pipe(z.record(z.string().regex(/^[\w-]{1,40}$/), z.string().regex(/^[\da-f]{64}$/)))
  .transform(
    (keys): ProofKeys =>
      new Map(Object.entries(keys).map(([keyId, key]) => [keyId, importPublicKey(key)])),
  );

/** Checks who signed a proof, and when. Whether it belongs to this request is checked by `isProofOf`. */
// [impl:content-management/fr-014#1]
export function checkProof(
  authorization: string | undefined,
  { keys, now }: { readonly keys: ProofKeys; readonly now: Date },
): ProofCheck {
  if (authorization?.startsWith(PREFIX) !== true) return invalid("no proof");
  const parts = authorization.slice(PREFIX.length).split(".");
  const [header = "", payload = "", signature = ""] = parts.map(decode);
  if (parts.length !== 3 || signature === "") return invalid("wrong form");

  const parsedHeader = headerSchema.safeParse(parseJson(header.toString()));
  if (!parsedHeader.success) return invalid("wrong header");
  const key = keys.get(parsedHeader.data.kid);
  if (key === undefined) return invalid("unknown key");
  const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
  if (!verify(null, signed, key, signature)) return invalid("wrong signature");

  const claims = proofClaimsSchema.safeParse(parseJson(payload.toString()));
  if (!claims.success) return invalid("wrong claims");
  return isInTime(claims.data, now)
    ? { status: "valid", claims: claims.data }
    : invalid("not valid at this time");
}

/** A proof fits one request only, with this body and this key. */
export function isProofOf(claims: ProofClaims, request: SignedRequest): boolean {
  const hash = createHash("sha256")
    .update(`${request.method}\n${request.path}\n${request.idempotencyKey}\n`)
    .update(request.body)
    .update("\n");
  return hash.digest("base64url") === claims.request;
}

function isInTime({ iat, exp }: ProofClaims, now: Date): boolean {
  const seconds = now.getTime() / 1000;
  const lifetime = exp - iat;
  return (
    lifetime > 0 &&
    lifetime <= PROOF_SECONDS &&
    exp > seconds &&
    iat <= seconds + CLOCK_TOLERANCE_SECONDS
  );
}

function invalid(cause: string): ProofCheck {
  return { status: "invalid", cause };
}

/** Node.js skips characters that do not belong to base64url. Here, one text has exactly one form. */
function decode(value: string): Buffer | "" {
  const bytes = Buffer.from(value, "base64url");
  return bytes.toString("base64url") === value ? bytes : "";
}

function parseJson(value: string): unknown {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return undefined;
  }
}

function importPublicKey(value: string): KeyObject {
  const x = Buffer.from(value, "hex").toString("base64url");
  return createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
}
