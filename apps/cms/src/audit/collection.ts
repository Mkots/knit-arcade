import type { JsonValue } from "@knit-arcade/contracts";
import type { CollectionConfig, Payload, PayloadRequest } from "payload";

import { nobody, requires } from "../administrators/permissions.ts";

const ACTIONS = [
  "document.save",
  "picture.upload",
  "picture.delete",
  "publication.refuse",
] as const;

interface AuditEntry {
  readonly at: Date;
  readonly administrator: { readonly id: string; readonly name: string };
  readonly action: (typeof ACTIONS)[number];
  readonly targetType: string;
  readonly targetId: string;
  /** `done`, or a code. */
  readonly result: string;
  readonly details?: Readonly<Record<string, JsonValue>>;
}

/** What administrators did in the CMS. What they did in the platform is in the audit of the platform. */
export const auditEntries: CollectionConfig = {
  slug: "audit-entries",
  admin: { group: "Administration", defaultColumns: ["at", "name", "action", "targetId"] },
  versions: false,
  timestamps: false,
  access: {
    read: requires("audit.read"),
    create: nobody,
    update: nobody,
    delete: nobody,
  },
  fields: [
    { name: "at", type: "date", required: true, index: true },
    { name: "administrator", type: "relationship", relationTo: "administrators" },
    // The name at that time.
    { name: "name", type: "text", required: true },
    { name: "action", type: "select", options: [...ACTIONS], required: true },
    { name: "targetType", type: "text", required: true },
    { name: "targetId", type: "text", required: true, index: true },
    { name: "result", type: "text", required: true },
    { name: "details", type: "json", required: true },
  ],
};

/** Writes an entry, in the transaction of the request if there is one, so both are saved or none. */
export async function writeAuditEntry(
  { payload, req }: { readonly payload: Payload; readonly req?: PayloadRequest },
  { at, administrator, details = {}, ...entry }: AuditEntry,
): Promise<void> {
  await payload.create({
    overrideAccess: true,
    collection: "audit-entries",
    data: {
      ...entry,
      details,
      at: at.toISOString(),
      administrator: administrator.id,
      name: administrator.name,
    },
    depth: 0,
    ...(req === undefined ? {} : { req }),
  });
}
