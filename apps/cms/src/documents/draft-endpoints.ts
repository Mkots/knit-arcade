import {
  changedDraftSchema,
  DEFINITION_KINDS,
  type draftSchema,
  type JsonValue,
  LOCALES,
  newDraftSchema,
  type Reason,
} from "@knit-arcade/contracts";
import { APIError, type Endpoint, Forbidden, type PayloadRequest, ValidationError } from "payload";
import { z } from "zod";

import { ADMINISTRATORS } from "../administrators/administrators.ts";
import { actorOf } from "../administrators/permissions.ts";
import { inTransaction } from "../transaction.ts";
import type { DocumentKind } from "./kind.ts";
import { readRow } from "./read-row.ts";

const rowSchema = z.object({
  id: z.uuid(),
  version: z.number(),
  updatedAt: z.iso.datetime(),
  savedBy: z.uuid().nullish(),
});
const recordSchema = z.record(z.string(), z.json());
const invalidFieldsSchema = z.object({
  errors: z.array(z.object({ path: z.string(), message: z.string() })),
});

/**
 * Drafts in the form in which the platform receives the document, except that a picture is named by its upload. They are
 * saved like the form of the panel, so its access control, versions and audit apply.
 */
// [impl:cms-cli/fr-006#1]
export function createDraftEndpoints(kind: DocumentKind): Endpoint[] {
  const { slug } = kind;
  const target = { overrideAccess: false, collection: slug, locale: LOCALES[0], depth: 0 } as const;
  return [
    {
      path: "/:id/draft",
      method: "get",
      handler: async (req) => Response.json(await readDraft(req, kind, readId(req))),
    },
    {
      path: "/draft",
      method: "post",
      handler: async (req) => {
        const { document } = await readBody(req, kind, newDraftSchema);
        const data = await readValues(req, kind, document);
        const created = await save(req, kind, async () =>
          req.payload.create({ ...target, data, req, user: req.user }),
        );
        return Response.json(created, { status: 201 });
      },
    },
    {
      path: "/:id/draft",
      method: "post",
      handler: async (req) => {
        const { document, version } = await readBody(req, kind, changedDraftSchema);
        const id = readId(req);
        const data = { ...(await readValues(req, kind, document)), version };
        return Response.json(
          await save(req, kind, async () =>
            req.payload.update({ ...target, id, data, req, user: req.user }),
          ),
        );
      },
    },
  ];
}

function readId(req: PayloadRequest): string {
  const id = z.uuid().safeParse(req.routeParams?.["id"]);
  if (!id.success) throw new APIError("This document does not exist", 404, null, true);
  return id.data;
}

/** The content of a request, if the person may edit this kind. */
async function readBody<Body>(
  req: PayloadRequest,
  { kind }: DocumentKind,
  schema: z.ZodType<Body>,
): Promise<Body> {
  if (!actorOf(req).permissions.includes(DEFINITION_KINDS[kind].edit)) throw new Forbidden(req.t);
  const content: unknown = await req.json?.().catch(() => undefined);
  const body = schema.safeParse(content);
  if (body.success) return body.data;
  throw new APIError(
    "The request needs a document and, for a change, the version it is based on. It has nothing else",
    400,
    null,
    true,
  );
}

/** The values of the form for a document, or an answer that names everything that does not fit. */
async function readValues(
  req: PayloadRequest,
  kind: DocumentKind,
  document: Record<string, JsonValue>,
): Promise<Record<string, JsonValue>> {
  const { error } = kind.draft.safeParse(document);
  if (error !== undefined) throw refuseDocument(error.issues.flatMap(describeIssue));
  const unusable = findUnusableTexts(document);
  if (unusable.length > 0) throw refuseDocument(unusable);
  const missing = await findMissingPictures(req, document);
  if (missing.length > 0) throw refuseDocument(missing);
  return kind.fromDocument(document);
}

function refuseDocument(reasons: readonly Reason[]): APIError {
  const [{ field, message } = { field: "", message: "" }] = reasons;
  return new APIError(
    `The document does not fit. ${field === "" ? message : `${field}: ${message}`}`,
    400,
    { reasons },
    true,
  );
}

function describeIssue(issue: z.core.$ZodIssue): Reason[] {
  if (issue.code === "unrecognized_keys")
    return issue.keys.map((key) => ({
      field: [...issue.path, key].join("."),
      code: "unknown_field",
      message: "This field does not exist",
    }));
  return [{ field: issue.path.join("."), code: "invalid_value", message: issue.message }];
}

/** PostgreSQL cannot store the character NUL, and would replace half of a surrogate pair without a word. */
function findUnusableTexts(value: JsonValue, path: readonly string[] = []): Reason[] {
  if (typeof value === "string")
    return value.isWellFormed() && !value.includes("\0")
      ? []
      : [
          {
            field: path.join("."),
            code: "invalid_value",
            message: "This text has a character that cannot be stored",
          },
        ];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) =>
    findUnusableTexts(inner, [...path, name]),
  );
}

/** The database would only notice a wrong identifier outside of a text, and without a word about its place. */
async function findMissingPictures(
  req: PayloadRequest,
  document: Record<string, JsonValue>,
): Promise<Reason[]> {
  const pictures = findPictures(document);
  if (pictures.length === 0) return [];
  const { docs } = await req.payload.find({
    overrideAccess: false,
    collection: "pictures",
    where: { id: { in: [...new Set(pictures.map(({ id }) => id))] } },
    select: {},
    depth: 0,
    pagination: false,
    req,
    user: req.user,
  });
  const known = new Set(docs.map(({ id }) => String(id)));
  return pictures
    .filter(({ id }) => !known.has(id))
    .map(({ field }) => ({
      field,
      code: "invalid_value",
      message: "This picture does not exist",
    }));
}

interface NamedPicture {
  readonly field: string;
  readonly id: string;
}

const referenceSchema = z.strictObject({ id: z.uuid().toLowerCase() });

/** Nothing but a picture consists of only an identifier. */
function findPictures(value: JsonValue, path: readonly string[] = []): NamedPicture[] {
  if (typeof value !== "object" || value === null) return [];
  const reference = referenceSchema.safeParse(value);
  if (reference.success) return [{ field: path.join("."), id: reference.data.id }];
  return Object.entries(value).flatMap(([name, inner]) => findPictures(inner, [...path, name]));
}

/** Saves and reads in one transaction, so that the answer is about this version. */
async function save(
  req: PayloadRequest,
  kind: DocumentKind,
  write: () => Promise<unknown>,
): Promise<z.infer<typeof draftSchema>> {
  try {
    return await inTransaction(req, async () => {
      const { id } = rowSchema.pick({ id: true }).parse(await write());
      return readDraft(req, kind, id);
    });
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    const { errors } = invalidFieldsSchema.parse(error.data);
    throw refuseDocument(
      errors.map(({ path, message }) => ({
        field: nameInDocument(path),
        code: "invalid_value",
        message,
      })),
    );
  }
}

/** The form has a group for each entry of a list, and another name for `id`. */
const nameInDocument = (path: string): string =>
  path
    .split(".")
    .filter((name) => name !== "entry")
    .map((name) => (name === "identifier" ? "id" : name))
    .join(".");

async function readDraft(
  req: PayloadRequest,
  kind: DocumentKind,
  id: string,
): Promise<z.infer<typeof draftSchema>> {
  const row = await readRow(req, kind, id, { depth: 0, overrideAccess: false });
  const { version, updatedAt, savedBy } = rowSchema.parse(row);
  return {
    id,
    version,
    savedAt: updatedAt,
    savedBy: savedBy ? await readName(req, savedBy) : null,
    // What is missing for a publication is no reason to hide a draft.
    document: recordSchema.parse(kind.toDocument(row).document),
  };
}

async function readName(req: PayloadRequest, id: string): Promise<string | null> {
  const person = await req.payload.findByID({
    overrideAccess: true,
    collection: ADMINISTRATORS,
    id,
    select: { name: true },
    depth: 0,
    disableErrors: true,
    req,
  });
  return z.object({ name: z.string() }).nullable().parse(person)?.name ?? null;
}
