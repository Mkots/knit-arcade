import type { Access, CollectionConfig } from "payload";

import {
  activateWithPassword,
  auditAdministrator,
  checkPassword,
  createInvitationEndpoints,
  refuseDeletion,
  usePasswordLink,
} from "./invitation.ts";
import { changeOneByOne, protectRights } from "./owners.ts";
import { noForm, nobody, readActor, requires } from "./permissions.ts";
import {
  auditSignIn,
  auditSignOut,
  hideCause,
  refuseInactive,
  refuseUnsafeOperations,
  signInRules,
} from "./sign-in.ts";

export const ADMINISTRATORS = "administrators";

const managesAdministrators = requires("administrators.manage");

/** Everybody sees their own account, and only those who manage administrators the others. */
const readAccounts: Access = (args) => {
  const actor = readActor(args.req.user);
  if (actor === undefined) return false;
  return managesAdministrators(args) || { id: { equals: actor.id } };
};

interface AdministratorsOptions {
  readonly clock: () => Date;
  /** The address of the CMS, for links. */
  readonly origin: string;
}

export function createAdministrators({ clock, origin }: AdministratorsOptions): CollectionConfig {
  return {
    slug: ADMINISTRATORS,
    admin: {
      useAsTitle: "name",
      group: "Administration",
      defaultColumns: ["name", "email", "state"],
      components: { beforeListTable: ["/administrators/invite-form.tsx#InviteForm"] },
    },
    versions: false,
    // Whoever is signed in could change the records about open forms, without any permission.
    lockDocuments: false,
    disableBulkEdit: true,
    auth: signInRules,
    access: {
      admin: ({ req }) => readActor(req.user) !== undefined,
      read: readAccounts,
      // An invitation has an endpoint of its own, because it answers with a link.
      create: nobody,
      update: managesAdministrators,
      delete: managesAdministrators,
      unlock: nobody,
    },
    endpoints: [
      {
        // Payload registers the first account at this path without asking who sends the request.
        path: "/first-register",
        method: "post",
        handler: () =>
          Response.json({ errors: [{ message: "This is not possible" }] }, { status: 403 }),
      },
      ...createInvitationEndpoints(origin),
    ],
    hooks: {
      beforeOperation: [refuseUnsafeOperations, usePasswordLink, changeOneByOne],
      beforeValidate: [activateWithPassword],
      beforeChange: [protectRights],
      afterChange: [auditAdministrator(clock)],
      beforeDelete: [refuseDeletion(clock)],
      beforeLogin: [refuseInactive],
      afterLogin: [auditSignIn(clock)],
      afterLogout: [auditSignOut(clock)],
      afterError: [hideCause(clock)],
    },
    fields: [
      { name: "name", type: "text", required: true, minLength: 1, maxLength: 80 },
      {
        name: "state",
        type: "select",
        options: ["invited", "active", "deactivated"],
        required: true,
        defaultValue: "invited",
        access: { create: noForm, update: noForm },
        admin: { readOnly: true },
      },
      { name: "roles", type: "relationship", relationTo: "roles", hasMany: true },
      {
        // Never stored under this name. Payload takes the rule for a new password from it, and hides its own form.
        name: "password",
        type: "text",
        virtual: true,
        access: { create: noForm, read: noForm, update: noForm },
        admin: { hidden: true },
        validate: checkPassword,
      },
      {
        name: "actions",
        type: "ui",
        admin: {
          position: "sidebar",
          components: { Field: "/administrators/administrator-actions.tsx#AdministratorActions" },
        },
      },
    ],
  };
}
