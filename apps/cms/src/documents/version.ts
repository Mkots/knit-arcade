import { type DefinitionKindName, definitionVersionSchema } from "@knit-arcade/contracts";
import { sql } from "@payloadcms/db-postgres";
import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeOperationHook,
  type PayloadRequest,
} from "payload";
import { z } from "zod";

import { executeIn } from "../database.ts";
import type { DocumentKind } from "./kind.ts";

const latestSchema = z.tuple([
  z.object({
    version: z.coerce.number(),
    saved_at: z.coerce.date(),
    saved_by: z.string().nullable(),
    /** The highest version that the platform named, which is above ours after a restored backup. */
    named_by_platform: z.coerce.number(),
  }),
]);

const BASE_VERSION = "baseVersion";

/** Notes the version that a save is based on, before Payload fills missing fields from the stored document. */
export const readBaseVersion: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== "update") return;
  // Without an identifier, one request would save many documents.
  const base = z
    .object({ id: z.uuid(), data: z.object({ version: definitionVersionSchema }) })
    .safeParse(args);
  if (!base.success)
    throw new APIError("A save needs one document and the version it is based on", 400, null, true);
  req.context[BASE_VERSION] = base.data.data.version;
};

/** Gives each save the next version, while the lock of the row keeps every other save out. */
// [impl:content-management/fr-007#1]
export function raiseVersion(kind: DocumentKind): CollectionBeforeChangeHook {
  return async ({ data, operation, originalDoc, req }) => {
    const savedBy = req.user?.id ?? null;
    if (operation === "create") return { ...data, version: firstVersion(data, req), savedBy };

    const { id } = z.object({ id: z.uuid() }).parse(originalDoc);
    const latest = await lockDocument(req, kind, id);
    // An earlier version that is made the new draft replaces whatever is the latest one.
    if (req.context["isRestoringVersion"] !== true)
      refuseOutdated(latest, req.context[BASE_VERSION]);
    return { ...data, version: Math.max(latest.version, latest.namedByPlatform) + 1, savedBy };
  };
}

interface LatestSave {
  readonly version: number;
  readonly savedAt: Date;
  readonly savedBy: string | null;
  readonly namedByPlatform: number;
}

interface Named {
  readonly kind: DefinitionKindName;
  readonly slug: string;
}

const tableOf = ({ slug }: Pick<Named, "slug">) => sql.raw(`"cms"."${slug.replaceAll("-", "_")}"`);

/** Waits for every other change of this document, and keeps them out until the transaction ends. */
export async function lockDocument(
  req: PayloadRequest,
  kind: Named,
  id: string,
): Promise<LatestSave> {
  const table = tableOf(kind);
  const locked = await executeIn(req, sql`select id from ${table} where id = ${id} for update`);
  if (locked.length === 0) throw new APIError("This document does not exist", 404, null, true);
  // A statement of its own, because the first one sees the names and publications from before it waited.
  return readLatest(req, kind, id);
}

/** Who saved the latest version of a document that exists. */
export async function readLatest(
  req: PayloadRequest,
  { kind, slug }: Named,
  id: string,
): Promise<LatestSave> {
  const table = tableOf({ slug });
  const rows = await executeIn(
    req,
    sql`
      select document.version, document.updated_at as saved_at, person.name as saved_by,
        coalesce((select max(current_version) from cms.publications
          where kind = ${kind} and document_id = ${id}), 0) as named_by_platform
      from ${table} document left join cms.administrators person on person.id = document.saved_by_id
      where document.id = ${id}`,
  );
  const [latest] = latestSchema.parse(rows);
  return {
    version: latest.version,
    savedAt: latest.saved_at,
    savedBy: latest.saved_by,
    namedByPlatform: latest.named_by_platform,
  };
}

/** Who was faster, for a program that has to tell it. */
export const describeLatest = ({ version, savedAt, savedBy }: LatestSave) => ({
  version,
  savedAt: savedAt.toISOString(),
  savedBy,
});

/** A save on top of an older version would undo the one of somebody else without a word. */
// [impl:content-management/fr-008#1]
function refuseOutdated(latest: LatestSave, base: unknown): void {
  if (base === latest.version) return;
  const time = latest.savedAt.toISOString().slice(0, 16).replace("T", " ");
  const message = `${latest.savedBy ?? "Somebody"} saved version ${latest.version} on ${time} UTC. Your changes are not saved yet.`;
  // Payload shows an error with a path at this field of the form.
  const data = { errors: [{ path: "version", message }], latest: describeLatest(latest) };
  throw new APIError(message, 409, data, true);
}

/** A document that is taken over starts with the version in force, and every other one with 1. */
function firstVersion(data: unknown, req: PayloadRequest): number {
  if (req.context["takesOver"] !== true) return 1;
  return z.object({ version: definitionVersionSchema }).parse(data).version;
}
