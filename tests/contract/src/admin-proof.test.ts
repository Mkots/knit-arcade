import { checkProof, isProofOf, proofKeysSchema } from "@knit-arcade/api/administration";
import { importProofKey, signProof } from "@knit-arcade/cms/proof";
import {
  definitionsInForceSchema,
  errorEnvelopeSchema,
  publicationAcceptedSchema,
  publicationRequestSchema,
  reasonSchema,
} from "@knit-arcade/contracts";
import { describe, expect, it } from "vitest";

/** The public key was derived with OpenSSL, so neither side is only compared with itself. */
const PRIVATE_KEY = "01".repeat(32);
const PUBLIC_KEY = "8a88e3dd7409f195fd52db2d3cba5d72ca6709bf1d94121bf3748801b40f6f5c";

const now = new Date("2027-01-20T09:30:00.500Z");
const id = "0197f3a0-5c1e-7d42-9a53-0f2f6a1b7c10";
const actor = {
  id: "0197a000-0000-7000-8000-00000000000a",
  name: "Mara Ó",
  permissions: ["rewards.edit", "rewards.publish"],
} as const;
const key = importProofKey("cms-1", PRIVATE_KEY);
const keys = proofKeysSchema.parse(JSON.stringify({ "cms-1": PUBLIC_KEY }));
const check = (token: string, at = now) => checkProof(`Bearer ${token}`, { keys, now: at });

const read = (part = ""): unknown => JSON.parse(Buffer.from(part, "base64url").toString());

const requests = [
  { method: "GET", path: `/internal/v1/definitions/season?after=${id}` },
  {
    method: "PUT",
    path: `/internal/v1/definitions/season/${id}/versions/4`,
    body: JSON.stringify({ document: { name: { en: "Frost & “Felt”" } } }),
  },
  {
    method: "POST",
    path: "/internal/v1/admin/balance-adjustments",
    body: '{"amount":500}',
    idempotencyKey: id,
  },
];

describe("a proof of the CMS", () => {
  it.each(requests)("for $method $path is understood by the platform", (request) => {
    const checked = check(signProof(request, actor, key, now));
    if (checked.status !== "valid") throw new Error(checked.cause);
    expect(checked.claims).toMatchObject({
      sub: actor.id,
      name: actor.name,
      permissions: actor.permissions,
    });
    expect(checked.claims.exp - checked.claims.iat).toBe(60);

    const { method, path, body = "", idempotencyKey = "" } = request;
    const received = { method, path, idempotencyKey, body: Buffer.from(body) };
    expect(isProofOf(checked.claims, received)).toBe(true);
    for (const change of [
      { method: "DELETE" },
      { path: `${path}0` },
      { idempotencyKey: `${idempotencyKey}0` },
      { body: Buffer.from(`${body} `) },
    ])
      expect(isProofOf(checked.claims, { ...received, ...change })).toBe(false);
  });

  it("has the form of the contract", () => {
    const [request = { method: "", path: "" }] = requests;
    const parts = signProof(request, actor, key, now).split(".");
    expect(parts).toHaveLength(3);
    expect(read(parts[0])).toEqual({ alg: "EdDSA", kid: "cms-1" });
    expect(read(parts[1])).toEqual({
      iss: "cms",
      aud: "platform-api",
      sub: actor.id,
      name: actor.name,
      permissions: actor.permissions,
      // SHA-256 of "GET", the path, no key and no body, each followed by a line feed.
      request: "T_KJj7qs_3urljIni9szMX_ox1xDH1ILcVrzmgRvK_0",
      iat: 1_800_437_400,
      exp: 1_800_437_460,
    });
  });

  it("is worth nothing after a minute, or with another key", () => {
    const [request = { method: "", path: "" }] = requests;
    const token = signProof(request, actor, key, now);
    const after = (milliseconds: number) => new Date(now.getTime() + milliseconds);
    expect(check(token, after(59_000)).status).toBe("valid");
    expect(check(token, after(60_000)).status).toBe("invalid");
    const other = importProofKey("cms-1", "02".repeat(32));
    expect(check(signProof(request, actor, other, now)).status).toBe("invalid");
  });
});

describe("the examples of the contract", () => {
  it("fit the schemas that both sides use", () => {
    const document = { seasonId: "2027-02", name: { en: "Frost and Felt" }, theme: "winter" };
    expect(publicationRequestSchema.parse({ document })).toEqual({ document });
    expect(publicationRequestSchema.safeParse({ document, version: 4 }).success).toBe(false);
    const acceptedAt = "2027-01-20T09:30:00.000Z";
    const accepted = { status: "accepted", kind: "season", id, version: 4, acceptedAt };
    expect(publicationAcceptedSchema.parse(accepted)).toEqual(accepted);
    const inForce = { entries: [{ id, version: 4, document, acceptedAt }], next: null };
    expect(definitionsInForceSchema.parse(inForce)).toEqual(inForce);

    const reason = {
      field: "tiers.gold.threshold",
      code: "out_of_range",
      message: "The threshold of gold must be above the one of silver",
    };
    expect(reasonSchema.parse(reason)).toEqual(reason);
    const refused = {
      error: {
        code: "definition_refused",
        message: "The document breaks 1 rule",
        requestId: id,
        details: { reasons: [reason] },
      },
    };
    expect(errorEnvelopeSchema.parse(refused)).toEqual(refused);
  });
});
