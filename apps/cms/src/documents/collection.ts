import { DEFINITION_KINDS } from "@knit-arcade/contracts";
import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
  type Field,
} from "payload";
import { z } from "zod";

import { actorOf, nobody, requires, signedIn } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import type { Delivery } from "../publications/deliver.ts";
import { createPreviewEndpoints, hasPreview } from "../publications/preview.ts";
import { createPublicationEndpoints } from "../publications/publish.ts";
import { createScheduleEndpoints } from "../publications/schedule.ts";
import { createDraftEndpoints } from "./draft-endpoints.ts";
import type { DocumentKind } from "./kind.ts";
import { createTakeOverEndpoint } from "./take-over.ts";
import { raiseVersion, readBaseVersion } from "./version.ts";

const KEPT_VERSIONS = 100;

/** The collection for one kind of document. Each save is a new version, and only a publication reaches players. */
export function createDocumentCollection(kind: DocumentKind, delivery: Delivery): CollectionConfig {
  const { edit, withdrawable } = DEFINITION_KINDS[kind.kind];
  return {
    slug: kind.slug,
    labels: { ...kind.labels },
    // Payload publishes with a state of its own, which would say nothing about the platform. So a document has no such state.
    versions: { maxPerDoc: KEPT_VERSIONS, drafts: false },
    // A lock would stop the second person before the save, but not after the lock was taken over. The version decides.
    lockDocuments: false,
    disableDuplicate: kind.onlyId !== undefined,
    defaultPopulate: { version: true },
    admin: {
      group: "Content",
      ...(kind.title === undefined ? {} : { useAsTitle: kind.title }),
      components: { beforeListTable: ["/documents/take-over-button.tsx#TakeOverButton"] },
      custom: { kind: kind.kind, withdrawable, hasPreview: hasPreview(kind) },
    },
    access: {
      read: signedIn,
      readVersions: signedIn,
      create: requires(edit),
      update: requires(edit),
      // Content is withdrawn, and a draft that nobody needs disturbs nobody.
      delete: nobody,
    },
    hooks: {
      beforeOperation: [chooseIdentifier(kind), readBaseVersion],
      beforeChange: [raiseVersion(kind)],
      afterChange: [auditSave(kind, delivery)],
    },
    endpoints: [
      ...createDraftEndpoints(kind),
      ...createPublicationEndpoints(kind, delivery),
      ...createScheduleEndpoints(kind, delivery),
      ...createPreviewEndpoints(kind, delivery),
      createTakeOverEndpoint(kind, delivery),
    ],
    fields: [
      ...kind.fields.flatMap(showReasons),
      {
        name: "version",
        type: "number",
        admin: {
          position: "sidebar",
          components: { Field: "/documents/conflict.tsx#VersionField" },
        },
      },
      {
        name: "savedBy",
        type: "relationship",
        relationTo: "administrators",
        admin: { readOnly: true, position: "sidebar" },
      },
      {
        name: "publication",
        type: "ui",
        admin: {
          position: "sidebar",
          components: { Field: "/publications/state.tsx#PublicationState" },
        },
      },
    ],
  };
}

/** Puts the reasons of a refusal below the field that they are about. */
function showReasons(field: Field): Field[] {
  if (!("name" in field) || field.type === "ui") return [field];
  const { name } = field;
  return [
    field,
    {
      name: `${name}Reasons`,
      type: "ui",
      admin: {
        disabled: { column: true, bulkEdit: true },
        components: {
          Field: { path: "/publications/field-reasons.tsx#FieldReasons", clientProps: { name } },
        },
      },
    },
  ];
}

/** An identifier never changes and is not chosen by a person. Only a document that is taken over keeps the one it has. */
function chooseIdentifier({ onlyId }: DocumentKind): CollectionBeforeOperationHook {
  return async ({ args, collection, operation, req }) => {
    if (operation !== "create" || req.context["takesOver"] === true) return args;
    const data = { ...z.record(z.string(), z.unknown()).parse(args.data ?? {}) };
    delete data["id"];
    if (onlyId === undefined) return { ...args, data };

    const { totalDocs } = await req.payload.count({
      overrideAccess: true,
      collection: collection.slug,
      req,
    });
    if (totalDocs > 0)
      throw new APIError("There is exactly one, which exists already", 409, null, true);
    return { ...args, data: { ...data, id: onlyId } };
  };
}

function auditSave(kind: DocumentKind, { clock }: Delivery): CollectionAfterChangeHook {
  return async ({ doc, req }) => {
    const { id, version } = z.object({ id: z.uuid(), version: z.number() }).parse(doc);
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: "document.save",
        targetType: kind.kind,
        targetId: id,
        result: "done",
        details: { version },
      },
    );
  };
}
