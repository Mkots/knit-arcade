import { PERMISSIONS, permissionSchema } from "@knit-arcade/contracts";
import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionConfig,
} from "payload";
import { z } from "zod";

import { writeAuditEntry } from "../audit/collection.ts";
import { changeOneByOne, refuseForeignPermissions } from "./owners.ts";
import { actorOf, noForm, requires } from "./permissions.ts";

const managesRoles = requires("roles.manage");

const storedSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  protected: z.boolean().nullish(),
  permissions: z
    .array(permissionSchema)
    .nullish()
    .transform((permissions) => permissions ?? []),
});

/** Named sets of permissions. The five roles of the start come from the first migration. */
export function createRoles(clock: () => Date): CollectionConfig {
  return {
    slug: "roles",
    admin: {
      useAsTitle: "name",
      group: "Administration",
      defaultColumns: ["name", "permissions"],
    },
    versions: false,
    lockDocuments: false,
    disableBulkEdit: true,
    // A copy of Owner would be a second role that nobody can change.
    disableDuplicate: true,
    access: {
      // Whoever gives roles has to see them.
      read: requires("roles.manage", "administrators.manage"),
      create: managesRoles,
      update: managesRoles,
      delete: managesRoles,
    },
    hooks: {
      beforeOperation: [changeOneByOne],
      beforeChange: [checkRole],
      afterChange: [auditChange(clock)],
      beforeDelete: [checkDeletion(clock)],
    },
    fields: [
      { name: "name", type: "text", required: true, unique: true, minLength: 1, maxLength: 40 },
      { name: "permissions", type: "select", hasMany: true, options: [...PERMISSIONS] },
      {
        name: "protected",
        type: "checkbox",
        defaultValue: false,
        access: { create: noForm, update: noForm },
        admin: { readOnly: true, description: "Always has every permission" },
      },
    ],
  };
}

const checkRole: CollectionBeforeChangeHook = ({ data, operation, originalDoc, req }) => {
  const before = operation === "create" ? undefined : storedSchema.parse(originalDoc);
  if (before?.protected === true) throw refuseOwner();
  const known = before?.permissions ?? [];
  // This runs before Payload checks the fields.
  const given = storedSchema.pick({ permissions: true }).safeParse(data);
  if (!given.success) throw new APIError("This permission does not exist", 400, null, true);
  const after = given.data.permissions;
  refuseForeignPermissions(
    actorOf(req),
    after.filter((permission) => !known.includes(permission)),
  );
};

function auditChange(clock: () => Date): CollectionAfterChangeHook {
  return async ({ doc, operation, req }) => {
    const { id, name, permissions } = storedSchema.parse(doc);
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: operation === "create" ? "role.create" : "role.change",
        targetType: "role",
        targetId: id,
        result: "done",
        details: { name, permissions },
      },
    );
  };
}

function checkDeletion(clock: () => Date): CollectionBeforeDeleteHook {
  return async ({ id, req }) => {
    const { payload } = req;
    const stored = await payload.findByID({
      overrideAccess: true,
      collection: "roles",
      id,
      depth: 0,
      req,
    });
    const { name, protected: isProtected } = storedSchema.parse(stored);
    if (isProtected === true) throw refuseOwner();
    const { totalDocs } = await payload.count({
      overrideAccess: true,
      collection: "administrators",
      where: { roles: { equals: id } },
      req,
    });
    if (totalDocs > 0)
      throw new APIError(`${totalDocs} administrators have this role`, 409, null, true);
    await writeAuditEntry(
      { payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: "role.delete",
        targetType: "role",
        targetId: String(id),
        result: "done",
        details: { name },
      },
    );
  };
}

function refuseOwner(): APIError {
  return new APIError("This role always stays as it is", 403, null, true);
}
