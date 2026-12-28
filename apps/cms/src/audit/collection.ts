import type { JsonValue } from "@knit-arcade/contracts";
import type { CollectionConfig, Payload, PayloadRequest } from "payload";

import { accessTokenOf, nobody, requires } from "../administrators/permissions.ts";
import { CMS_AUDIT_ACTIONS } from "./actions.ts";

export type CmsAuditAction = (typeof CMS_AUDIT_ACTIONS)[number];

export interface CmsAuditEntry {
  readonly at: Date;
  /** `null` for the operator of the server, and for a sign-in with an address that nobody has. */
  readonly administrator: { readonly id: string; readonly name: string } | null;
  readonly action: CmsAuditAction;
  readonly targetType: string;
  readonly targetId: string | null;
  /** Never about a player, because an entry cannot be erased with the account. */
  readonly reason?: string;
  /** `done`, or a code. */
  readonly result: string;
  /** Never a password, a link, a proof, or anything that names a player. */
  readonly details?: Readonly<Record<string, JsonValue>>;
  /** The token behind the action. Without it, the one of the request. */
  readonly accessToken?: { readonly id: string; readonly name: string } | undefined;
}

/** What administrators did in the CMS. What they did in the platform is in the audit of the platform. */
export const auditEntries: CollectionConfig = {
  slug: "audit-entries",
  admin: { group: "Administration", defaultColumns: ["at", "name", "action", "targetId"] },
  versions: false,
  lockDocuments: false,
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
    { name: "name", type: "text" },
    { name: "action", type: "select", options: [...CMS_AUDIT_ACTIONS], required: true },
    { name: "targetType", type: "text", required: true },
    { name: "targetId", type: "text", index: true },
    { name: "reason", type: "text" },
    { name: "result", type: "text", required: true },
    { name: "details", type: "json", required: true },
  ],
};

/** Writes an entry, in the transaction of the request if there is one, so both are saved or none. */
// [impl:cms-cli/fr-005#1]
export async function writeAuditEntry(
  { payload, req }: { readonly payload: Payload; readonly req?: PayloadRequest },
  { at, administrator, details = {}, accessToken, ...entry }: CmsAuditEntry,
): Promise<void> {
  const token = accessToken ?? accessTokenOf(req?.user);
  await payload.create({
    overrideAccess: true,
    collection: "audit-entries",
    data: {
      ...entry,
      details:
        token === undefined
          ? details
          : { ...details, accessToken: { id: token.id, name: token.name } },
      at: at.toISOString(),
      administrator: administrator?.id ?? null,
      name: administrator?.name ?? null,
    },
    depth: 0,
    ...(req === undefined ? {} : { req }),
  });
}
