import { PERMISSIONS } from "@knit-arcade/contracts";
import type { CollectionConfig } from "payload";

import { nobody, requires } from "./permissions.ts";

/**
 * Named sets of permissions. The five roles of the start come from the first migration. Nobody can change a role yet,
 * because this first needs the rules about who may give which permission.
 */
export const roles: CollectionConfig = {
  slug: "roles",
  admin: { useAsTitle: "name", group: "Administration", defaultColumns: ["name", "permissions"] },
  versions: false,
  access: {
    read: requires("roles.manage"),
    create: nobody,
    update: nobody,
    delete: nobody,
  },
  fields: [
    { name: "name", type: "text", required: true, unique: true, minLength: 1, maxLength: 40 },
    { name: "permissions", type: "select", hasMany: true, options: [...PERMISSIONS] },
    {
      name: "protected",
      type: "checkbox",
      defaultValue: false,
      admin: { readOnly: true, description: "Always has every permission" },
    },
  ],
};
