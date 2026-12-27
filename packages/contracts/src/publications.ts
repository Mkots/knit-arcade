import { z } from "zod";

import { type Permission, permissionSchema } from "./permissions.ts";

interface DefinitionKindRules {
  /** The path below `/internal/v1`. */
  readonly path: "definitions" | "content";
  readonly publish: Permission;
  readonly edit: Permission;
  readonly withdrawable: boolean;
}

const catalog = { path: "definitions", publish: "catalog.publish", edit: "catalog.edit" } as const;
const rewards = { path: "definitions", publish: "rewards.publish", edit: "rewards.edit" } as const;
const content = { path: "content", publish: "content.publish", edit: "content.edit" } as const;

/** Every kind of document that can be published. */
export const DEFINITION_KINDS = {
  game: { ...catalog, withdrawable: false },
  "game-category": { ...catalog, withdrawable: false },
  "level-track": { ...rewards, withdrawable: false },
  achievement: { ...rewards, withdrawable: true },
  "quest-template": { ...rewards, withdrawable: false },
  calendar: { ...rewards, withdrawable: false },
  item: { ...rewards, withdrawable: true },
  season: { ...rewards, withdrawable: false },
  tournament: {
    path: "definitions",
    publish: "tournaments.publish",
    edit: "tournaments.edit",
    withdrawable: false,
  },
  settings: { ...content, path: "definitions", withdrawable: false },
  banner: { ...content, withdrawable: true },
  promotion: { ...content, withdrawable: true },
  page: { ...content, withdrawable: true },
} as const satisfies Readonly<Record<string, DefinitionKindRules>>;

export type DefinitionKindName = keyof typeof DEFINITION_KINDS;

export function isDefinitionKind(value: string): value is DefinitionKindName {
  return Object.hasOwn(DEFINITION_KINDS, value);
}

/** The languages of the platform. The first one is required in every text. */
export const LOCALES = ["en"] as const;

const MAX_VERSION = 2_147_483_647;
/** At most this many bytes in one request. */
export const MAX_PUBLICATION_BYTES = 256 * 1024;

export const definitionVersionSchema = z.int().min(1).max(MAX_VERSION);

/** The body of a publication. `null` withdraws. */
export const publicationRequestSchema = z.strictObject({ document: z.json() });

export const previewRequestSchema = z.strictObject({
  version: definitionVersionSchema,
  document: z.record(z.string(), z.json()),
});

export const publicationAcceptedSchema = z.object({
  status: z.literal("accepted"),
  kind: z.string(),
  id: z.uuid(),
  version: definitionVersionSchema,
  acceptedAt: z.iso.datetime(),
});

export const definitionsInForceSchema = z.object({
  entries: z.array(
    z.object({
      id: z.uuid(),
      version: definitionVersionSchema,
      document: z.json(),
      acceptedAt: z.iso.datetime(),
    }),
  ),
  next: z.uuid().nullable(),
});

export const previewCreatedSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });

export const reasonSchema = z.object({
  /** Names and positions from 0, separated by dots. Empty for the document as a whole. */
  field: z.string(),
  /** One of the shared codes, or one of the feature that owns the document. */
  code: z.string().regex(/^[a-z]+(?:_[a-z]+)*$/),
  message: z.string(),
});

/** An optional field of a document: left out or `null`, which means the same. */
export function optionalField<Schema extends z.ZodType>(schema: Schema) {
  return schema.nullable().default(null);
}

/** A text for each language. Its limits count characters without the spaces around it. */
export function localizedText({ min = 1, max }: { readonly min?: number; readonly max: number }) {
  const text = z.string().trim().min(min).max(max);
  return z.strictObject({ en: text });
}

const pathSchema = z
  .string()
  .regex(
    /^public\/cms\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|avif)$/,
    "Must be a picture of the CMS",
  );
const sideSchema = z.int().min(1).max(4096);

const storedFileSchema = z.strictObject({
  path: pathSchema,
  width: sideSchema,
  height: sideSchema,
  type: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  bytes: z.int().min(1).max(5_000_000),
});

/** A picture as a document carries it. A feature sets the limits of its text alternative. */
export function pictureSchema({ maxAlt }: { readonly maxAlt: number }) {
  return storedFileSchema.extend({
    /** The version for small screens. Without it, every screen gets the picture itself. */
    small: storedFileSchema.nullable().exactOptional(),
    /** `null` marks a decoration. */
    alt: localizedText({ max: maxAlt }).nullable(),
  });
}

/** Seconds that a proof is valid at most. */
export const PROOF_SECONDS = 60;

/** The claims of a proof. The header has exactly `alg`, `kid` and, if at all, `typ`. */
export const proofClaimsSchema = z.strictObject({
  iss: z.literal("cms"),
  aud: z.literal("platform-api"),
  sub: z.uuid(),
  name: z.string().min(1).max(80),
  permissions: z.array(permissionSchema),
  request: z.string(),
  iat: z.int(),
  exp: z.int(),
});

export type Reason = z.infer<typeof reasonSchema>;
export type ProofClaims = z.infer<typeof proofClaimsSchema>;
export type JsonValue = z.infer<ReturnType<typeof z.json>>;
