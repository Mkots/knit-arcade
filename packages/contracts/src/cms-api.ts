import { z } from "zod";

import { permissionSchema } from "./permissions.ts";
import { reasonSchema } from "./publications.ts";

/** What a token can be allowed. Everything else in the CMS is out of its reach. */
export const TOKEN_PERMISSIONS = [
  "content.edit",
  "content.publish",
  "catalog.edit",
  "catalog.publish",
  "rewards.edit",
  "rewards.publish",
  "tournaments.edit",
  "tournaments.publish",
] as const;

/** Lets everybody, also a scanner for secrets, recognize the value of a token. */
export const TOKEN_PREFIX = "knitcms_";
export const TOKEN_DAYS = { default: 30, max: 90 } as const;

const tokenPermissionsSchema = z.array(z.enum(TOKEN_PERMISSIONS));

/** The body of `POST /api/access-tokens/issue`. */
export const tokenRequestSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^\P{C}+$/u),
  days: z.int().min(1).max(TOKEN_DAYS.max).default(TOKEN_DAYS.default),
  permissions: tokenPermissionsSchema.min(1).transform((chosen) => [...new Set(chosen)]),
});

export const issuedTokenSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  permissions: tokenPermissionsSchema,
  expiresAt: z.iso.datetime(),
  /** Nobody can read it again after this answer. */
  token: z.string().startsWith(TOKEN_PREFIX),
});

export const revokedTokenSchema = z.object({
  id: z.uuid(),
  revokedAt: z.iso.datetime(),
  /** Publications that this token has scheduled and that stay. */
  scheduled: z.int(),
});

/** Whose token a request has, and what it may do at this moment. */
export const currentTokenSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  administrator: z.object({ id: z.uuid(), name: z.string() }),
  permissions: z.array(permissionSchema),
  expiresAt: z.iso.datetime(),
});

export const documentKindSchema = z.object({
  /** The name of the collection, which is a part of the addresses. */
  name: z.string(),
  kind: z.string(),
  label: z.string(),
  /** The field that names a document. */
  title: z.string().nullable(),
  /** The identifier of the only document, for a kind that has exactly one. */
  single: z.uuid().nullable(),
  withdrawable: z.boolean(),
  previewable: z.boolean(),
  mayEdit: z.boolean(),
  mayPublish: z.boolean(),
});
export const documentKindsSchema = z.object({ kinds: z.array(documentKindSchema) });
export const describedKindSchema = documentKindSchema.extend({
  /** A JSON Schema of the document. */
  schema: z.record(z.string(), z.json()),
});

/** The body of `POST /api/<kind>/draft`, and with `version` of `POST /api/<kind>/<id>/draft`. */
export const newDraftSchema = z.strictObject({ document: z.record(z.string(), z.json()) });
export const changedDraftSchema = newDraftSchema.extend({ version: z.int().min(1) });

export const draftSchema = z.object({
  id: z.uuid(),
  version: z.int(),
  savedAt: z.iso.datetime(),
  /** The name of the administrator. */
  savedBy: z.string().nullable(),
  document: z.record(z.string(), z.json()),
});

/** Who was faster, in the answer to a save on top of an older version. */
export const latestVersionSchema = z.object({
  version: z.int(),
  savedAt: z.iso.datetime(),
  savedBy: z.string().nullable(),
});

/** What the CMS answers if it refuses something. */
export const cmsErrorSchema = z.object({
  errors: z
    .array(
      z.object({
        message: z.string(),
        data: z
          .looseObject({
            reasons: z.array(reasonSchema).optional(),
            latest: latestVersionSchema.optional(),
          })
          .nullish(),
      }),
    )
    .min(1),
});
