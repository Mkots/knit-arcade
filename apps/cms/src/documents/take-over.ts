import { DEFINITION_KINDS, type JsonValue } from "@knit-arcade/contracts";
import { APIError, type Endpoint, Forbidden, type PayloadRequest } from "payload";

import { actorOf } from "../administrators/permissions.ts";
import type { Actor } from "../platform/proof.ts";
import type { Delivery } from "../publications/deliver.ts";
import { inTransaction } from "../transaction.ts";
import type { DocumentKind } from "./kind.ts";

interface Definition {
  readonly id: string;
  readonly version: number;
  readonly document: JsonValue;
  readonly acceptedAt: string;
}

/** Creates a draft for each document that is in force and missing here. An existing one is never touched. */
// [impl:content-management/fr-012#1]
export function createTakeOverEndpoint(kind: DocumentKind, delivery: Delivery): Endpoint {
  return {
    path: "/take-over",
    method: "post",
    handler: async (req) => {
      const actor = actorOf(req);
      if (!actor.permissions.includes(DEFINITION_KINDS[kind.kind].edit)) throw new Forbidden(req.t);

      let takenOver = 0;
      for await (const definition of readAll(kind, delivery, actor)) {
        // A withdrawn document has no content that a draft could start with.
        if (definition.document === null || (await exists(req, kind, definition.id))) continue;
        await takeOver(req, kind, definition);
        takenOver += 1;
      }
      return Response.json({ takenOver });
    },
  };
}

async function* readAll(
  kind: DocumentKind,
  { platform }: Pick<Delivery, "platform">,
  actor: Actor,
  after: string | null = null,
): AsyncGenerator<Definition> {
  const page = await platform.readInForce(kind.kind, { after }, actor);
  if (page === undefined) throw new APIError("The platform does not answer", 503, null, true);
  yield* page.entries;
  if (page.next !== null) yield* readAll(kind, { platform }, actor, page.next);
}

async function exists(req: PayloadRequest, { slug }: DocumentKind, id: string): Promise<boolean> {
  const { totalDocs } = await req.payload.count({
    overrideAccess: true,
    collection: slug,
    where: { id: { equals: id } },
  });
  return totalDocs > 0;
}

/** Without the accepted publication, the CMS would not know which version is in force and which pictures it shows. */
async function takeOver(req: PayloadRequest, kind: DocumentKind, definition: Definition) {
  const { id, version, document, acceptedAt } = definition;
  await inTransaction(req, async () => {
    req.context["takesOver"] = true;
    try {
      await req.payload.create({
        overrideAccess: true,
        collection: kind.slug,
        data: { ...kind.fromDocument(document), id, version },
        depth: 0,
        req,
      });
    } finally {
      delete req.context["takesOver"];
    }
    await req.payload.create({
      overrideAccess: true,
      collection: "publications",
      data: {
        kind: kind.kind,
        documentId: id,
        version,
        operation: "publish",
        document,
        state: "accepted",
        dueAt: acceptedAt,
        nextAttemptAt: acceptedAt,
        answeredAt: acceptedAt,
        attempts: 1,
        administrator: req.user?.id,
      },
      depth: 0,
      req,
    });
  });
}
