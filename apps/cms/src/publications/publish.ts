import { isDeepStrictEqual } from "node:util";

import {
  DEFINITION_KINDS,
  definitionVersionSchema,
  type JsonValue,
  LOCALES,
  type Reason,
} from "@knit-arcade/contracts";
import { sql } from "@payloadcms/db-postgres";
import { APIError, type Endpoint, Forbidden, type PayloadRequest } from "payload";
import { z } from "zod";

import { actorOf } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import { executeIn } from "../database.ts";
import type { DocumentKind } from "../documents/kind.ts";
import { lockDocument } from "../documents/version.ts";
import { sharePictures } from "../pictures/usage.ts";
import type { Actor } from "../platform/proof.ts";
import { inTransaction } from "../transaction.ts";
import { deliver, type Delivery } from "./deliver.ts";

type Operation = "publish" | "withdraw";

/** What an administrator chose, and saw in the form. */
interface Choice {
  readonly id: string;
  readonly version: number;
  readonly operation: Operation;
}

const choiceSchema = z.object({ version: definitionVersionSchema });
const sentSchema = z.array(z.object({ operation: z.string(), document: z.json() })).max(1);

/** `POST /<collection>/<id>/publish` and `…/withdraw` with the version that the form shows. */
export function createPublicationEndpoints(kind: DocumentKind, delivery: Delivery): Endpoint[] {
  const rules = DEFINITION_KINDS[kind.kind];
  const operations: readonly Operation[] = rules.withdrawable
    ? ["publish", "withdraw"]
    : ["publish"];

  return operations.map((operation) => ({
    path: `/:id/${operation}`,
    method: "post",
    handler: async (req) => {
      const actor = actorOf(req);
      const id = z.uuid().safeParse(req.routeParams?.["id"]);
      const body = choiceSchema.safeParse(await req.json?.());
      if (!id.success || !body.success) throw new APIError("Wrong request", 400, null, true);
      if (!actor.permissions.includes(rules.publish)) {
        await auditRefusal(req, kind, { actor, id: id.data, at: delivery.clock() }, "forbidden");
        throw new Forbidden(req.t);
      }

      const choice = { id: id.data, version: body.data.version, operation };
      const publication = await inTransaction(req, async () =>
        enqueue(req, kind, choice, delivery),
      );
      await deliver(req.payload, delivery, publication);
      return Response.json(
        await req.payload.findByID({
          overrideAccess: true,
          collection: "publications",
          id: publication,
          depth: 0,
        }),
      );
    },
  }));
}

/** Fixes what is sent and puts it into the queue. The lock keeps saves and other publications of the document out. */
async function enqueue(
  req: PayloadRequest,
  kind: DocumentKind,
  { id, version, operation }: Choice,
  { clock }: Delivery,
): Promise<string> {
  const latest = await lockDocument(req, kind, id);
  if (latest.version !== version)
    throw new APIError(`Version ${latest.version} is the latest one by now`, 409, null, true);
  await sharePictures(req);

  const { document, reasons } =
    operation === "withdraw" ? { document: null, reasons: [] } : await readDraft(req, kind, id);
  const isComplete = reasons.length === 0;
  const now = clock();
  if (!isComplete)
    await auditRefusal(req, kind, { actor: actorOf(req), id, at: now }, "definition_refused");
  else await discardWaiting(req, kind, id, now);

  const created = await req.payload.create({
    overrideAccess: true,
    collection: "publications",
    data: {
      kind: kind.kind,
      documentId: id,
      operation,
      version:
        isComplete && (await isTaken(req, kind, { id, version, operation }, document))
          ? await raise(req, kind, id, version)
          : version,
      document: isComplete ? document : null,
      state: isComplete ? "waiting" : "refused",
      dueAt: now.toISOString(),
      nextAttemptAt: now.toISOString(),
      administrator: actorOf(req).id,
      ...(isComplete ? {} : { reasons, answeredAt: now.toISOString() }),
    },
    depth: 0,
    req,
  });
  return z.uuid().parse(created.id);
}

async function readDraft(
  req: PayloadRequest,
  kind: DocumentKind,
  id: string,
): Promise<{ readonly document: JsonValue; readonly reasons: readonly Reason[] }> {
  const { locale } = req;
  try {
    const row = await req.payload.findByID({
      overrideAccess: true,
      collection: kind.slug,
      id,
      depth: 1,
      locale: "all",
      req,
    });
    return kind.toDocument(row);
  } finally {
    // Payload changes the language of the request, which the next save would use.
    req.locale = locale ?? LOCALES[0];
  }
}

/** A version that was never sent makes room for the one that is published now. */
async function discardWaiting(req: PayloadRequest, { kind }: DocumentKind, id: string, now: Date) {
  await executeIn(
    req,
    sql`
      update cms.publications set state = 'outdated', answered_at = ${now.toISOString()}
      where kind = ${kind} and document_id = ${id} and state = 'waiting' and attempts = 0`,
  );
}

/**
 * The platform knows this number with another content: it was withdrawn, or the text of a picture was changed since.
 * It would refuse the number, so the publication needs a version of its own. A withdrawal always does.
 */
async function isTaken(
  req: PayloadRequest,
  { kind }: DocumentKind,
  { id, version, operation }: Choice,
  document: JsonValue,
): Promise<boolean> {
  if (operation === "withdraw") return true;
  const rows = await executeIn(
    req,
    sql`
      select operation, document from cms.publications
      where kind = ${kind} and document_id = ${id} and version = ${version} and attempts > 0
      order by created_at desc limit 1`,
  );
  const [sent] = sentSchema.parse(rows);
  if (sent === undefined) return false;
  return sent.operation !== operation || !isDeepStrictEqual(sent.document, document);
}

async function raise(req: PayloadRequest, { slug }: DocumentKind, id: string, version: number) {
  const saved = await req.payload.update({
    overrideAccess: true,
    collection: slug,
    id,
    data: { version },
    depth: 0,
    req,
  });
  return choiceSchema.parse(saved).version;
}

async function auditRefusal(
  req: PayloadRequest,
  kind: DocumentKind,
  { actor, id, at }: { readonly actor: Actor; readonly id: string; readonly at: Date },
  result: string,
): Promise<void> {
  await writeAuditEntry(
    { payload: req.payload, req },
    {
      at,
      administrator: actor,
      action: "publication.refuse",
      targetType: kind.kind,
      targetId: id,
      result,
    },
  );
}
