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

import { accessTokenOf, actorOf } from "../administrators/permissions.ts";
import { type CmsAuditEntry, writeAuditEntry } from "../audit/collection.ts";
import { executeIn } from "../database.ts";
import type { DocumentKind } from "../documents/kind.ts";
import { lockDocument } from "../documents/version.ts";
import { sharePictures } from "../pictures/usage.ts";
import type { Actor } from "../platform/proof.ts";
import { inTransaction } from "../transaction.ts";
import { deliver, type Delivery } from "./deliver.ts";

export type Operation = "publish" | "withdraw";

/** What an administrator chose, and saw in the form. */
interface Choice {
  readonly id: string;
  readonly version: number;
  readonly operation: Operation;
  /** The time of a schedule. Without it, the publication goes out at once. */
  readonly dueAt?: Date;
}

/** One document of a kind, and the person who does something with it. */
export interface Target {
  readonly actor: Actor;
  readonly id: string;
  readonly at: Date;
}

const choiceSchema = z.object({ version: definitionVersionSchema });
const sentSchema = z.array(z.object({ operation: z.string(), document: z.json() }));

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
      const { id, body } = await readRequest(req, kind, delivery, {
        schema: choiceSchema,
        refusal: "publication.refuse",
      });
      const { publication } = await inTransaction(req, async () =>
        enqueue(req, kind, { id, version: body.version, operation }, delivery),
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

/** The identifier and the content of a request, if the person may publish this kind. */
export async function readRequest<Body>(
  req: PayloadRequest,
  kind: DocumentKind,
  { clock }: Pick<Delivery, "clock">,
  {
    schema,
    refusal,
  }: {
    readonly schema: z.ZodType<Body>;
    /** What the audit says if the right is missing. */
    readonly refusal: "publication.refuse" | "schedule.refuse";
  },
): Promise<{ readonly id: string; readonly body: Body; readonly actor: Actor }> {
  const actor = actorOf(req);
  const id = z.uuid().safeParse(req.routeParams?.["id"]);
  const body = schema.safeParse(await req.json?.());
  if (!id.success || !body.success) throw new APIError("Wrong request", 400, null, true);
  if (!actor.permissions.includes(DEFINITION_KINDS[kind.kind].publish)) {
    const target = { actor, id: id.data, at: clock() };
    await auditPublication(req, kind, target, { action: refusal, result: "forbidden" });
    throw new Forbidden(req.t);
  }
  return { id: id.data, body: body.data, actor };
}

/** Fixes what is sent and puts it into the queue. The lock keeps saves and other publications of the document out. */
export async function enqueue(
  req: PayloadRequest,
  kind: DocumentKind,
  { id, version, operation, dueAt }: Choice,
  { clock }: Delivery,
): Promise<{
  readonly publication: string;
  readonly version: number;
  readonly isRefused: boolean;
}> {
  const latest = await lockDocument(req, kind, id);
  if (latest.version !== version)
    throw new APIError(`Version ${latest.version} is the latest one by now`, 409, null, true);
  await sharePictures(req);

  const { document, reasons } =
    operation === "withdraw" ? { document: null, reasons: [] } : await readDraft(req, kind, id);
  const isComplete = reasons.length === 0;
  const now = clock();
  if (!isComplete)
    await auditPublication(
      req,
      kind,
      { actor: actorOf(req), id, at: now },
      {
        action: dueAt === undefined ? "publication.refuse" : "schedule.refuse",
        result: "definition_refused",
      },
    );
  else if (dueAt === undefined) await discardWaiting(req, kind, id, now);

  const sentVersion =
    isComplete && (await isTaken(req, kind, { id, version, operation }, document))
      ? await raise(req, kind, id, version)
      : version;
  const sent = { id, version: sentVersion, operation, ...(dueAt === undefined ? {} : { dueAt }) };
  const publication = await store(req, kind, sent, { document, reasons, now });
  if (isComplete && dueAt === undefined) await auditRequest(req, kind, sent, now);
  return { publication, version: sentVersion, isRefused: !isComplete };
}

/** With a reason against it, the publication is only a part of the history. */
async function store(
  req: PayloadRequest,
  kind: DocumentKind,
  { id, version, operation, dueAt }: Choice,
  {
    document,
    reasons,
    now,
  }: {
    readonly document: JsonValue;
    readonly reasons: readonly Reason[];
    readonly now: Date;
  },
): Promise<string> {
  const isComplete = reasons.length === 0;
  const due = (dueAt ?? now).toISOString();
  const created = await req.payload.create({
    overrideAccess: true,
    collection: "publications",
    data: {
      kind: kind.kind,
      documentId: id,
      operation,
      version,
      document: isComplete ? document : null,
      state: isComplete ? firstState(dueAt) : "refused",
      dueAt: due,
      nextAttemptAt: due,
      isScheduled: dueAt !== undefined,
      administrator: actorOf(req).id,
      accessToken: accessTokenOf(req.user)?.id ?? null,
      ...(isComplete ? {} : { reasons, answeredAt: now.toISOString() }),
    },
    depth: 0,
    req,
  });
  return z.uuid().parse(created.id);
}

/** The platform records every publication, but knows no tokens. A schedule has an entry of its own. */
async function auditRequest(
  req: PayloadRequest,
  kind: DocumentKind,
  { id, version, operation }: Choice,
  at: Date,
): Promise<void> {
  if (accessTokenOf(req.user) === undefined) return;
  await auditPublication(
    req,
    kind,
    { actor: actorOf(req), id, at },
    { action: "publication.request", result: "done", details: { version, operation } },
  );
}

function firstState(dueAt: Date | undefined): "waiting" | "scheduled" {
  return dueAt === undefined ? "waiting" : "scheduled";
}

/** The document that a publication would send now. */
export async function readDraft(
  req: PayloadRequest,
  kind: DocumentKind,
  id: string,
): Promise<{
  readonly version: number;
  readonly document: JsonValue;
  readonly reasons: readonly Reason[];
}> {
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
    return { ...choiceSchema.parse(row), ...kind.toDocument(row) };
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
 * This number stands for another content, in the platform or in a schedule: a withdrawal, or the text of a picture before it was changed.
 * The platform would refuse the number, so the publication needs a version of its own. A withdrawal always does.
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
      where kind = ${kind} and document_id = ${id} and version = ${version}
        and (attempts > 0 or state = 'scheduled')`,
  );
  return sentSchema
    .parse(rows)
    .some((sent) => sent.operation !== operation || !isDeepStrictEqual(sent.document, document));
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

export async function auditPublication(
  req: PayloadRequest,
  kind: DocumentKind,
  { actor, id, at }: Target,
  entry: Pick<CmsAuditEntry, "action" | "result" | "details">,
): Promise<void> {
  await writeAuditEntry(
    { payload: req.payload, req },
    { at, administrator: actor, targetType: kind.kind, targetId: id, ...entry },
  );
}
